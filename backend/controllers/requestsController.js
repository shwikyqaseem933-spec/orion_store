const { query } = require('../config/db');

async function listMyRequests(req, res, next) {
  try {
    const { rows } = await query(
      'SELECT * FROM app_requests WHERE user_id = $1 ORDER BY created_at DESC LIMIT 40',
      [req.user.id]
    );
    return res.json({ requests: rows });
  } catch (err) {
    next(err);
  }
}

async function createRequest(req, res, next) {
  try {
    const type = ['app_request', 'bug_report', 'support'].includes(req.body.type) ? req.body.type : 'app_request';
    const title = String(req.body.title || '').trim().slice(0, 160);
    const details = String(req.body.details || '').trim().slice(0, 1200);

    if (!title || !details) {
      return res.status(400).json({ error: 'يرجى إدخال عنوان الطلب وتفاصيله' });
    }

    const { rows } = await query(
      `INSERT INTO app_requests (user_id, type, title, details)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [req.user.id, type, title, details]
    );
    return res.status(201).json({ message: 'تم إرسال طلبك للإدارة بنجاح', request: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function listAllRequests(req, res, next) {
  try {
    const { rows } = await query(
      `SELECT ar.*, u.username, u.email
       FROM app_requests ar
       JOIN users u ON u.id = ar.user_id
       ORDER BY CASE ar.status WHEN 'pending' THEN 1 WHEN 'in_progress' THEN 2 ELSE 3 END, ar.created_at DESC`
    );
    return res.json({ requests: rows });
  } catch (err) {
    next(err);
  }
}

async function replyRequest(req, res, next) {
  try {
    const { id } = req.params;
    const status = ['pending', 'in_progress', 'completed', 'rejected'].includes(req.body.status)
      ? req.body.status
      : 'completed';
    const adminReply = String(req.body.admin_reply || '').trim().slice(0, 1000);

    const { rows } = await query(
      `UPDATE app_requests
       SET status = $1, admin_reply = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [status, adminReply, id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'الطلب غير موجود' });

    const r = rows[0];
    await query(
      `INSERT INTO notifications (user_id, title, message, category)
       VALUES ($1, $2, $3, 'ticket')`,
      [r.user_id, `رد الإدارة على: ${r.title}`, adminReply || `تم تحديث حالة طلبك إلى: ${status}`]
    );

    return res.json({ message: 'تم حفظ الرد وإشعار المستخدم', request: r });
  } catch (err) {
    next(err);
  }
}

async function deleteRequest(req, res, next) {
  try {
    const { rowCount } = await query('DELETE FROM app_requests WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'الطلب غير موجود' });
    return res.json({ message: 'تم حذف الطلب' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listMyRequests, createRequest, listAllRequests, replyRequest, deleteRequest };
