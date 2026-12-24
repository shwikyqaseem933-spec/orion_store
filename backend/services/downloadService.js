const { query } = require('../config/db');
const tokenService = require('./tokenService');
const codeService = require('./codeService');

async function authorizeAndIssueDownload({ user, appId, deviceId, deviceSecret, ipAddress }) {
  const appRes = await query('SELECT * FROM applications WHERE id = $1 AND is_published = TRUE', [appId]);
  if (appRes.rows.length === 0) {
    const err = new Error('التطبيق غير موجود أو غير متاح حالياً');
    err.status = 404;
    throw err;
  }

  const app = appRes.rows[0];

  // Admins bypass membership restrictions
  if (user.role !== 'admin' && app.requires_membership) {
    const status = await codeService.evaluateUserMembership(user.id, deviceId, deviceSecret);

    if (!status.hasActiveMembership) {
      const err = new Error('هذا التطبيق يتطلب عضوية فعّالة. يرجى تفعيل كود العضوية أولاً.');
      err.status = 403;
      err.code = 'MEMBERSHIP_REQUIRED';
      throw err;
    }

    if (status.needsDeviceBind) {
      const err = new Error('تم فك ربط جهازك من الإدارة. يرجى إعادة ربط هذا الجهاز من قسم العضوية.');
      err.status = 403;
      err.code = 'DEVICE_REBIND_REQUIRED';
      throw err;
    }

    if (!status.deviceAuthorized) {
      await query(
        `INSERT INTO device_bindings_log (code_id, user_id, device_id, device_label, action, ip_address)
         VALUES ($1, $2, $3, 'Unauthorized Attempt', 'rejected_mismatch', $4)`,
        [status.membership.id, user.id, deviceId || 'unknown', ipAddress]
      );
      const err = new Error('لا يمكن التحميل من هذا الجهاز لأن العضوية مرتبطة بجهاز آخر.');
      err.status = 403;
      err.code = 'DEVICE_MISMATCH';
      throw err;
    }

    // Verify allowed apps restriction
    const allowedIds = Array.isArray(status.membership.allowed_app_ids)
      ? status.membership.allowed_app_ids
      : [];
    if (!status.membership.allow_all_apps && !allowedIds.includes(app.id)) {
      const err = new Error('عضويتك الحالية لا تشمل صلاحية تحميل هذا التطبيق.');
      err.status = 403;
      err.code = 'APP_NOT_IN_PLAN';
      throw err;
    }

    // Verify specific required permission if configured
    if (app.required_permission) {
      const memPerms = Array.isArray(status.membership.permissions) ? status.membership.permissions : [];
      const userPerms = Array.isArray(user.permissions) ? user.permissions : [];
      if (!memPerms.includes(app.required_permission) && !userPerms.includes(app.required_permission)) {
        const err = new Error('لا تملك الصلاحية المطلوبة لتحميل هذا التطبيق.');
        err.status = 403;
        err.code = 'INSUFFICIENT_PERMISSION';
        throw err;
      }
    }
  }

  // Record download and increment count
  await query(
    'INSERT INTO downloads (user_id, app_id, device_id, status, ip_address) VALUES ($1, $2, $3, $4, $5)',
    [user.id, app.id, deviceId || null, 'started', ipAddress]
  );
  await query('UPDATE applications SET download_count = download_count + 1 WHERE id = $1', [app.id]);

  // Read download settings
  const dlSettingsRes = await query("SELECT value FROM store_settings WHERE key = 'downloads'");
  const dlSettings = dlSettingsRes.rows[0]?.value || {};
  const ttl = Number(dlSettings.signedUrlTtlSeconds) || 300;

  const ticket = tokenService.signDownloadTicket(
    {
      uid: user.id,
      aid: app.id,
      url: app.download_url,
      name: app.name,
      ver: app.version,
    },
    ttl
  );

  return {
    app: {
      id: app.id,
      name: app.name,
      version: app.version,
      fileSizeLabel: app.file_size_label,
      fileSizeBytes: Number(app.file_size_bytes || 0),
    },
    ticket,
    streamUrl: `/api/downloads/stream/${encodeURIComponent(ticket)}`,
    directUrl: `/api/downloads/redirect/${encodeURIComponent(ticket)}`,
    expiresInSeconds: ttl,
  };
}

module.exports = { authorizeAndIssueDownload };
