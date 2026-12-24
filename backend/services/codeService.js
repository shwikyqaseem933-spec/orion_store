const crypto = require('crypto');
const { query, withTransaction } = require('../config/db');
const deviceService = require('./deviceService');

function generateActivationCodeString(prefix = 'ORN') {
  const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${seg()}-${seg()}-${seg()}`;
}

/**
 * Atomically redeems an activation code and binds it to the requesting device.
 * Uses PostgreSQL row-level locking (FOR UPDATE) inside a transaction to
 * completely eliminate race conditions when multiple devices attempt
 * simultaneous redemption.
 */
async function redeemCodeAtomic({ code, userId, deviceId, deviceLabel, devicePlatform, ipAddress }) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  const cleanDeviceId = deviceService.sanitizeDeviceId(deviceId);
  const cleanLabel = deviceService.sanitizeDeviceLabel(deviceLabel);
  const cleanPlatform = String(devicePlatform || 'web').slice(0, 60);

  if (!normalizedCode) {
    const err = new Error('يرجى إدخال كود التفعيل');
    err.status = 400;
    throw err;
  }
  if (!cleanDeviceId || cleanDeviceId.length < 12) {
    const err = new Error('معرّف الجهاز غير صالح، يرجى إعادة تشغيل التطبيق');
    err.status = 400;
    throw err;
  }

  return withTransaction(async (client) => {
    // Lock the row to prevent concurrent activation from multiple devices
    const { rows } = await client.query(
      'SELECT * FROM activation_codes WHERE code = $1 FOR UPDATE',
      [normalizedCode]
    );

    if (rows.length === 0) {
      const err = new Error('كود التفعيل غير موجود');
      err.status = 404;
      throw err;
    }

    const record = rows[0];

    if (record.status === 'revoked') {
      const err = new Error('تم إلغاء هذا الكود من قبل الإدارة');
      err.status = 403;
      throw err;
    }

    if (record.status === 'expired' || (record.expires_at && new Date(record.expires_at) < new Date())) {
      await client.query("UPDATE activation_codes SET status = 'expired', updated_at = NOW() WHERE id = $1", [record.id]);
      const err = new Error('انتهت صلاحية هذا الكود');
      err.status = 403;
      throw err;
    }

    // Case A: Already redeemed by someone else
    if (record.redeemed_by_user_id && record.redeemed_by_user_id !== userId) {
      const err = new Error('تم استخدام هذا الكود بالفعل من قبل حساب آخر');
      err.status = 409;
      throw err;
    }

    // Case B: Redeemed by the SAME user, check if device was reset by Admin so user can re-bind
    if (record.status === 'active' && record.redeemed_by_user_id === userId) {
      if (record.bound_device_id && record.bound_device_id !== cleanDeviceId) {
        await client.query(
          `INSERT INTO device_bindings_log (code_id, user_id, device_id, device_label, action, ip_address)
           VALUES ($1, $2, $3, $4, 'rejected_mismatch', $5)`,
          [record.id, userId, cleanDeviceId, cleanLabel, ipAddress]
        );
        const err = new Error('هذه العضوية مرتبطة بجهاز آخر بالفعل. تواصل مع الإدارة لفك الربط.');
        err.status = 403;
        err.code = 'DEVICE_MISMATCH';
        throw err;
      }

      // Admin previously cleared bound_device_id, allow binding this new device now
      if (!record.bound_device_id) {
        const deviceSecret = deviceService.generateDeviceSecret();
        const deviceSecretHash = deviceService.hashDeviceSecret(deviceSecret);
        const updated = await client.query(
          `UPDATE activation_codes
           SET bound_device_id = $1,
               bound_device_secret_hash = $2,
               bound_device_label = $3,
               bound_device_platform = $4,
               bound_at = NOW(),
               last_verified_at = NOW(),
               updated_at = NOW()
           WHERE id = $5
           RETURNING *`,
          [cleanDeviceId, deviceSecretHash, cleanLabel, cleanPlatform, record.id]
        );
        await client.query(
          `INSERT INTO device_bindings_log (code_id, user_id, device_id, device_label, action, ip_address)
           VALUES ($1, $2, $3, $4, 'bound', $5)`,
          [record.id, userId, cleanDeviceId, cleanLabel, ipAddress]
        );
        return { membership: updated.rows[0], deviceSecret, rebound: true };
      }

      const err = new Error('الكود مفعّل بالفعل على هذا الجهاز');
      err.status = 409;
      throw err;
    }

    // Case C: Unused code -> First-time redemption + Cryptographic Device Binding
    const expiresAt = new Date(Date.now() + record.duration_days * 24 * 60 * 60 * 1000);
    const deviceSecret = deviceService.generateDeviceSecret();
    const deviceSecretHash = deviceService.hashDeviceSecret(deviceSecret);

    const updated = await client.query(
      `UPDATE activation_codes
       SET status = 'active',
           redeemed_by_user_id = $1,
           redeemed_at = NOW(),
           expires_at = $2,
           bound_device_id = $3,
           bound_device_secret_hash = $4,
           bound_device_label = $5,
           bound_device_platform = $6,
           bound_at = NOW(),
           last_verified_at = NOW(),
           updated_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [userId, expiresAt, cleanDeviceId, deviceSecretHash, cleanLabel, cleanPlatform, record.id]
    );

    await client.query(
      `INSERT INTO device_bindings_log (code_id, user_id, device_id, device_label, action, ip_address)
       VALUES ($1, $2, $3, $4, 'bound', $5)`,
      [record.id, userId, cleanDeviceId, cleanLabel, ipAddress]
    );

    return { membership: updated.rows[0], deviceSecret, rebound: false };
  });
}

/**
 * Retrieves the user's active membership and checks whether the current device is authorized.
 */
async function evaluateUserMembership(userId, deviceId, deviceSecret) {
  // Auto-expire elapsed codes
  await query(
    `UPDATE activation_codes
     SET status = 'expired', updated_at = NOW()
     WHERE redeemed_by_user_id = $1 AND status = 'active' AND expires_at < NOW()`,
    [userId]
  );

  const { rows } = await query(
    `SELECT * FROM activation_codes
     WHERE redeemed_by_user_id = $1 AND status = 'active' AND expires_at >= NOW()
     ORDER BY expires_at DESC
     LIMIT 1`,
    [userId]
  );

  if (rows.length === 0) {
    return { hasActiveMembership: false, deviceAuthorized: false, membership: null };
  }

  const membership = rows[0];

  // Check store setting for device binding enforcement
  const settingRes = await query("SELECT value FROM store_settings WHERE key = 'membership'");
  const enforceBinding = settingRes.rows[0]?.value?.enforceDeviceBinding !== false;

  if (!enforceBinding) {
    return { hasActiveMembership: true, deviceAuthorized: true, membership };
  }

  // If admin reset device binding, user must re-bind on next activation/bind call
  if (!membership.bound_device_id) {
    return {
      hasActiveMembership: true,
      deviceAuthorized: false,
      needsDeviceBind: true,
      membership,
    };
  }

  const idMatch = membership.bound_device_id === deviceService.sanitizeDeviceId(deviceId);
  const secretMatch = deviceService.verifyDeviceSecret(deviceSecret, membership.bound_device_secret_hash);

  return {
    hasActiveMembership: true,
    deviceAuthorized: idMatch && secretMatch,
    needsDeviceBind: false,
    membership,
  };
}

module.exports = {
  generateActivationCodeString,
  redeemCodeAtomic,
  evaluateUserMembership,
};
