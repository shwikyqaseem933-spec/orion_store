const { query } = require('../config/db');
const { getClientIp } = require('../middleware/validate');

async function listUsers(req, res, next) {
  try {
    const { rows } = await query(
      `SELECT
         u.id, u.username, u.email, u.role, u.is_banned, u.ban_reason,
         u.permissions, u.created_at, u.last_login_at,
         ac.id AS membership_code_id,
         ac.code AS membership_code,
         ac.label AS membership_label,
         ac.status AS membership_status,
         ac.expires_at AS membership_expires_at,
         ac.bound_device_id,
         ac.bound_device_label,
         ac.bound_device_platform,
         (SELECT COUNT(*)::int FROM downloads d WHERE d.user_id = u.id) AS downloads_count
       FROM users u
       LEFT JOIN LATERAL (
         SELECT * FROM activation_codes
         WHERE redeemed_by_user_id = u.id
         ORDER BY created_at DESC
         LIMIT 1
       ) ac ON TRUE
       ORDER BY u.created_at DESC`
    );
    return res.json({ users: rows });
  } catch (err) {
    next(err);
  }
}

async function toggleBan(req, res, next) {
  try {
    const { id } = req.params;
    if (id === req.user.id) {
      return res.status(400).json({ error: 'لا يمكنك حظر حسابك الإداري' });
    }
    const isBanned = Boolean(req.body.is_banned);
    const banReason = String(req.body.ban_reason || '').trim().slice(0, 250);

    const { rows } = await query(
      `UPDATE users
       SET is_banned = $1, ban_reason = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING id, username, is_banned, ban_reason`,
      [isBanned, isBanned ? banReason : null, id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'المستخدم غير موجود' });

    return res.json({
      message: isBanned ? 'تم حظر المستخدم بنجاح' : 'تم إلغاء حظر المستخدم بنجاح',
      user: rows[0],
    });
  } catch (err) {
    next(err);
  }
}

async function updatePermissions(req, res, next) {
  try {
    const { id } = req.params;
    const role = req.body.role === 'admin' ? 'admin' : 'user';
    const permissions = Array.isArray(req.body.permissions) ? req.body.permissions : [];

    if (id === req.user.id && role !== 'admin') {
      return res.status(400).json({ error: 'لا يمكنك سحب صلاحية الإدارة من حسابك الحالي' });
    }

    const { rows } = await query(
      `UPDATE users
       SET role = $1, permissions = $2::jsonb, updated_at = NOW()
       WHERE id = $3
       RETURNING id, username, role, permissions`,
      [role, JSON.stringify(permissions), id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'المستخدم غير موجود' });

    return res.json({ message: 'تم تحديث صلاحيات المستخدم بنجاح', user: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function resetUserDevice(req, res, next) {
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
       WHERE redeemed_by_user_id = $1 AND status = 'active'
       RETURNING id`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'لا توجد عضوية نشطة مرتبطة بجهاز لهذا المستخدم' });
    }

    await query(
      `INSERT INTO device_bindings_log (code_id, user_id, device_id, device_label, action, ip_address)
       VALUES ($1, $2, 'ADMIN_RESET', 'Reset from Users Panel', 'admin_reset', $3)`,
      [rows[0].id, id, getClientIp(req)]
    );

    return res.json({ message: 'تم فك ربط جهاز المستخدم بنجاح' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listUsers, toggleBan, updatePermissions, resetUserDevice };
