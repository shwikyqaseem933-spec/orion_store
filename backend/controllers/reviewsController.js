const { query } = require('../config/db');

async function listAppReviews(req, res, next) {
  try {
    const { appId } = req.params;
    const { rows } = await query(
      `SELECT r.id, r.rating, r.comment, r.created_at, r.updated_at,
              u.id AS user_id, u.username, u.role
       FROM app_reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.app_id = $1
       ORDER BY r.updated_at DESC
       LIMIT 50`,
      [appId]
    );
    return res.json({ reviews: rows });
  } catch (err) {
    next(err);
  }
}

async function upsertReview(req, res, next) {
  try {
    const { appId } = req.params;
    const rating = parseInt(req.body.rating, 10);
    const comment = String(req.body.comment || '').trim().slice(0, 500);

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'يرجى اختيار تقييم من 1 إلى 5 نجوم' });
    }

    const { rows } = await query(
      `INSERT INTO app_reviews (app_id, user_id, rating, comment)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (app_id, user_id) DO UPDATE
       SET rating = $3, comment = $4, updated_at = NOW()
       RETURNING *`,
      [appId, req.user.id, rating, comment]
    );

    return res.json({ message: 'تم حفظ تقييمك بنجاح', review: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function deleteReview(req, res, next) {
  try {
    const { id } = req.params;
    const condition = req.user.role === 'admin' ? 'WHERE id = $1' : 'WHERE id = $1 AND user_id = $2';
    const params = req.user.role === 'admin' ? [id] : [id, req.user.id];
    const { rowCount } = await query(`DELETE FROM app_reviews ${condition}`, params);
    if (rowCount === 0) return res.status(404).json({ error: 'التقييم غير موجود' });
    return res.json({ message: 'تم حذف التقييم' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listAppReviews, upsertReview, deleteReview };
