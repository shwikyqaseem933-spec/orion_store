const { query, withTransaction } = require('../config/db');
const codeService = require('../services/codeService');
const deviceService = require('../services/deviceService');
const { sanitizeMembershipStatus } = require('./authController');
const { getClientIp } = require('../middleware/validate');

async function redeemCode(req, res, next) {
  try {
    const { code, deviceLabel, devicePlatform } = req.body;
    const deviceId = req.headers['x-device-id'] || req.body.deviceId || '';

    const result = await codeService.redeemCodeAtomic({
      code,
      userId: req.user.id,
      deviceId,
      deviceLabel,
      devicePlatform,
      ipAddress: getClientIp(req),
    });

    return res.json({
      message: result.rebound ? 'تم ربط جهازك بالعضوية بنجاح' : 'تم تفعيل العضوية وربط جهازك بنجاح',
      deviceSecret: result.deviceSecret,
      membershipStatus: sanitizeMembershipStatus({
        hasActiveMembership: true,
        deviceAuthorized: true,
        needsDeviceBind: false,
        membership: result.membership,
      }),
    });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message, code: err.code || 'CODE_ERROR' });
    }
    next(err);
  }
}

async function rebindCurrentDevice(req, res, next) {
  try {
    const deviceId = deviceService.sanitizeDeviceId(req.headers['x-device-id'] || req.body.deviceId || '');
    const deviceLabel = deviceService.sanitizeDeviceLabel(req.body.deviceLabel || 'Device');
    const devicePlatform = String(req.body.devicePlatform || 'web').slice(0, 60);

    if (!deviceId || deviceId.length < 12) {
      return res.status(400).json({ error: 'معرّف الجهاز غير صالح' });
    }

    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT * FROM activation_codes
         WHERE redeemed_by_user_id = $1 AND status = 'active' AND expires_at >= NOW()
         ORDER BY expires_at DESC
         LIMIT 1
         FOR UPDATE`,
        [req.user.id]
      );

      if (rows.length === 0) {
        const err = new Error('لا تملك عضوية فعّالة حالياً');
        err.status = 404;
        throw err;
      }

      const mem = rows[0];
      if (mem.bound_device_id) {
        const err = new Error('عضويتك مرتبطة بجهاز بالفعل. يجب فك الربط من الإدارة أولاً.');
        err.status = 403;
        throw err;
      }

      const deviceSecret = deviceService.generateDeviceSecret();
      const hash = deviceService.hashDeviceSecret(deviceSecret);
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
        [deviceId, hash, deviceLabel, devicePlatform, mem.id]
      );

      await client.query(
        `INSERT INTO device_bindings_log (code_id, user_id, device_id, device_label, action, ip_address)
         VALUES ($1, $2, $3, $4, 'bound', $5)`,
        [mem.id, req.user.id, deviceId, deviceLabel, getClientIp(req)]
      );

      return { membership: updated.rows[0], deviceSecret };
    });

    return res.json({
      message: 'تم ربط هذا الجهاز بعضويتك بنجاح',
      deviceSecret: result.deviceSecret,
      membershipStatus: sanitizeMembershipStatus({
        hasActiveMembership: true,
        deviceAuthorized: true,
        needsDeviceBind: false,
        membership: result.membership,
      }),
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
}

async function getMyMembership(req, res, next) {
  try {
    const deviceId = req.headers['x-device-id'] || '';
    const deviceSecret = req.headers['x-device-secret'] || '';
    const status = await codeService.evaluateUserMembership(req.user.id, deviceId, deviceSecret);
    return res.json({ membershipStatus: sanitizeMembershipStatus(status) });
  } catch (err) {
    next(err);
  }
}

// === ADMIN CODE MANAGEMENT ===
async function listCodes(req, res, next) {
  try {
    await query("UPDATE activation_codes SET status = 'expired', updated_at = NOW() WHERE status = 'active' AND expires_at < NOW()");

    const { rows } = await query(
      `SELECT ac.*, u.username AS redeemed_by_username, u.email AS redeemed_by_email
       FROM activation_codes ac
       LEFT JOIN users u ON u.id = ac.redeemed_by_user_id
       ORDER BY ac.created_at DESC`
    );
    return res.json({ codes: rows });
  } catch (err) {
    next(err);
  }
}

async function createCodes(req, res, next) {
  try {
    const quantity = Math.min(Math.max(parseInt(req.body.quantity, 10) || 1, 1), 50);
    const durationDays = Math.max(parseInt(req.body.duration_days, 10) || 30, 1);
    const label = String(req.body.label || 'عضوية VIP').trim().slice(0, 120);
    const prefix = String(req.body.prefix || 'ORN').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'ORN';
    const permissions = Array.isArray(req.body.permissions) ? req.body.permissions : ['vip_access'];
    const allowAllApps = req.body.allow_all_apps !== false;
    const allowedAppIds = Array.isArray(req.body.allowed_app_ids) ? req.body.allowed_app_ids : [];

    const created = await withTransaction(async (client) => {
      const list = [];
      for (let i = 0; i < quantity; i++) {
        const codeStr = codeService.generateActivationCodeString(prefix);
        const { rows } = await client.query(
          `INSERT INTO activation_codes
             (code, label, duration_days, permissions, allow_all_apps, allowed_app_ids, created_by)
           VALUES ($1, $2, $3, $4::jsonb, $5, $6::jsonb, $7)
           RETURNING *`,
          [
            codeStr,
            label,
            durationDays,
            JSON.stringify(permissions),
            allowAllApps,
            JSON.stringify(allowedAppIds),
            req.user.id,
          ]
        );
        list.push(rows[0]);
      }
      return list;
    });

    return res.status(201).json({
      message: quantity === 1 ? 'تم إنشاء كود التفعيل بنجاح' : `تم إنشاء ${quantity} أكواد تفعيل بنجاح`,
      codes: created,
    });
  } catch (err) {
    next(err);
  }
}

async function revokeCode(req, res, next) {
  try {
    const { id } = req.params;
    const { rows } = await query(
      `UPDATE activation_codes
       SET status = 'revoked', bound_device_secret_hash = NULL, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'الكود غير موجود' });
    return res.json({ message: 'تم إلغاء الكود والعضوية المرتبطة به', code: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function reissueCode(req, res, next) {
  try {
    const { id } = req.params;
    const newCode = codeService.generateActivationCodeString('ORN');
    const { rows } = await query(
      `UPDATE activation_codes
       SET code = $1,
           status = 'unused',
           redeemed_by_user_id = NULL,
           redeemed_at = NULL,
           expires_at = NULL,
           bound_device_id = NULL,
           bound_device_secret_hash = NULL,
           bound_device_label = NULL,
           bound_device_platform = NULL,
           bound_at = NULL,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [newCode, id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'الكود غير موجود' });
    return res.json({ message: 'تم إعادة إصدار الكود بنجاح', code: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function resetDeviceBinding(req, res, next) {
  try {
    const { id } = req.params;
    const { rows } = await query(
      `UPDATE activation_codes
       SET bound_device_id = NULL,
           bound_device_secret_hash = NULL,
           bound_device_label = NULL,
           bound_device_platform = NULL,
           bound_at = NULL,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'الكود غير موجود' });

    await query(
      `INSERT INTO device_bindings_log (code_id, user_id, device_id, device_label, action, ip_address)
       VALUES ($1, $2, 'ADMIN_RESET', 'Reset by Admin', 'admin_reset', $3)`,
      [rows[0].id, rows[0].redeemed_by_user_id, getClientIp(req)]
    );

    return res.json({ message: 'تم فك ربط الجهاز بنجاح، يمكن للمستخدم الآن ربط جهاز جديد', code: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function deleteCode(req, res, next) {
  try {
    const { id } = req.params;
    const { rowCount } = await query('DELETE FROM activation_codes WHERE id = $1', [id]);
    if (rowCount === 0) return res.status(404).json({ error: 'الكود غير موجود' });
    return res.json({ message: 'تم حذف الكود نهائياً' });
  } catch (err) {
    next(err);
  }
}


async function getMyDeviceLogs(req, res, next) {
  try {
    const { rows } = await query(
      `SELECT id, device_id, device_label, action, ip_address, created_at
       FROM device_bindings_log
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 20`,
      [req.user.id]
    );
    return res.json({ logs: rows });
  } catch (err) {
    next(err);
  }
}

async function getAdminDeviceLogs(req, res, next) {
  try {
    const { rows } = await query(
      `SELECT l.id, l.device_id, l.device_label, l.action, l.ip_address, l.created_at,
              u.username, ac.code
       FROM device_bindings_log l
       LEFT JOIN users u ON u.id = l.user_id
       LEFT JOIN activation_codes ac ON ac.id = l.code_id
       ORDER BY l.created_at DESC
       LIMIT 50`
    );
    return res.json({ logs: rows });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getMyDeviceLogs,
  getAdminDeviceLogs,
  redeemCode,
  rebindCurrentDevice,
  getMyMembership,
  listCodes,
  createCodes,
  revokeCode,
  reissueCode,
  resetDeviceBinding,
  deleteCode,
};
