const { query } = require('../config/db');
const { isValidUrl } = require('../middleware/validate');

async function listAnnouncements(req, res, next) {
  try {
    const showAll = req.user?.role === 'admin' && req.query.all === 'true';
    const sql = showAll
      ? 'SELECT * FROM announcements ORDER BY created_at DESC'
      : 'SELECT * FROM announcements WHERE is_visible = TRUE ORDER BY created_at DESC';

    const { rows } = await query(sql);
    return res.json({ announcements: rows });
  } catch (err) {
    next(err);
  }
}

async function createAnnouncement(req, res, next) {
  try {
    const title = String(req.body.title || '').trim();
    const body = String(req.body.body || '').trim();
    const type = ['announcement', 'important', 'notification'].includes(req.body.type)
      ? req.body.type
      : 'announcement';
    const linkUrl = String(req.body.link_url || '').trim();
    const linkLabel = String(req.body.link_label || 'فتح الرابط').trim();
    const isVisible = req.body.is_visible === undefined ? true : req.body.is_visible === true || req.body.is_visible === 'true';

    if (!title || !body) {
      return res.status(400).json({ error: 'العنوان ونص الإعلان مطلوبان' });
    }
    if (linkUrl && !isValidUrl(linkUrl)) {
      return res.status(400).json({ error: 'رابط الإعلان غير صالح' });
    }

    const imageUrl = req.file
      ? `/uploads/announcements/${req.file.filename}`
      : String(req.body.image_url || '').trim();

    const { rows } = await query(
      `INSERT INTO announcements (title, body, type, image_url, link_url, link_label, is_visible, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [title, body, type, imageUrl, linkUrl, linkLabel, isVisible, req.user.id]
    );
    return res.status(201).json({ message: 'تم نشر الإعلان بنجاح', announcement: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function updateAnnouncement(req, res, next) {
  try {
    const { id } = req.params;
    const existingRes = await query('SELECT * FROM announcements WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'الإعلان غير موجود' });
    }
    const existing = existingRes.rows[0];
    const linkUrl = req.body.link_url !== undefined ? String(req.body.link_url).trim() : existing.link_url;
    if (linkUrl && !isValidUrl(linkUrl)) {
      return res.status(400).json({ error: 'رابط الإعلان غير صالح' });
    }

    const imageUrl = req.file
      ? `/uploads/announcements/${req.file.filename}`
      : req.body.image_url !== undefined
      ? String(req.body.image_url).trim()
      : existing.image_url;

    const isVisible =
      req.body.is_visible === undefined
        ? existing.is_visible
        : req.body.is_visible === true || req.body.is_visible === 'true';

    const { rows } = await query(
      `UPDATE announcements
       SET title = $1, body = $2, type = $3, image_url = $4, link_url = $5,
           link_label = $6, is_visible = $7, updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [
        req.body.title !== undefined ? String(req.body.title).trim() : existing.title,
        req.body.body !== undefined ? String(req.body.body).trim() : existing.body,
        ['announcement', 'important', 'notification'].includes(req.body.type) ? req.body.type : existing.type,
        imageUrl,
        linkUrl,
        req.body.link_label !== undefined ? String(req.body.link_label).trim() : existing.link_label,
        isVisible,
        id,
      ]
    );
    return res.json({ message: 'تم تحديث الإعلان بنجاح', announcement: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function deleteAnnouncement(req, res, next) {
  try {
    const { id } = req.params;
    const { rowCount } = await query('DELETE FROM announcements WHERE id = $1', [id]);
    if (rowCount === 0) return res.status(404).json({ error: 'الإعلان غير موجود' });
    return res.json({ message: 'تم حذف الإعلان بنجاح' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listAnnouncements, createAnnouncement, updateAnnouncement, deleteAnnouncement };
