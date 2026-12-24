const { query } = require('../config/db');

async function listFavorites(req, res, next) {
  try {
    const { rows } = await query(
      `SELECT a.id, a.name, a.description, a.version, a.file_size_label, a.icon_url,
              a.requires_membership, a.is_featured, a.download_count, c.name AS category_name,
              COALESCE((SELECT ROUND(AVG(r.rating)::numeric, 1) FROM app_reviews r WHERE r.app_id = a.id), 0)::float AS avg_rating,
              TRUE AS is_favorite
       FROM favorites f
       JOIN applications a ON a.id = f.app_id AND a.is_published = TRUE
       LEFT JOIN categories c ON c.id = a.category_id
       WHERE f.user_id = $1
       ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    return res.json({ favorites: rows });
  } catch (err) {
    next(err);
  }
}

async function toggleFavorite(req, res, next) {
  try {
    const { appId } = req.params;
    const exists = await query('SELECT 1 FROM favorites WHERE user_id = $1 AND app_id = $2', [req.user.id, appId]);
    if (exists.rows.length > 0) {
      await query('DELETE FROM favorites WHERE user_id = $1 AND app_id = $2', [req.user.id, appId]);
      return res.json({ is_favorite: false, message: 'تمت الإزالة من المفضلة' });
    }
    await query('INSERT INTO favorites (user_id, app_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.user.id, appId]);
    return res.json({ is_favorite: true, message: 'تمت الإضافة إلى المفضلة ★' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listFavorites, toggleFavorite };
