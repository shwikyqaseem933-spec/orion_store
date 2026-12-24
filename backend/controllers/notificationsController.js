const { query } = require('../config/db');

async function listMyNotifications(req, res, next) {
  try {
    const { rows } = await query(
      `SELECT id, user_id, title, message, category, is_read, created_at
       FROM notifications
       WHERE user_id = $1 OR user_id IS NULL
       ORDER BY created_at DESC
       LIMIT 35`,
      [req.user.id]
    );
    const unreadCount = rows.filter((n) => n.user_id === req.user.id && !n.is_read).length;
    return res.json({ notifications: rows, unreadCount });
  } catch (err) {
    next(err);
  }
}

async function markAllRead(req, res, next) {
  try {
    await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE', [req.user.id]);
    return res.json({ message: 'تم تحديد جميع الإشعارات كمقروءة' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listMyNotifications, markAllRead };
