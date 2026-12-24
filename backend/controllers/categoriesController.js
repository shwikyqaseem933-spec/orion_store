const { query } = require('../config/db');

async function listCategories(req, res, next) {
  try {
    const { rows } = await query(
      `SELECT c.*, COUNT(a.id)::int AS apps_count
       FROM categories c
       LEFT JOIN applications a ON a.category_id = c.id AND a.is_published = TRUE
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.created_at ASC`
    );
    return res.json({ categories: rows });
  } catch (err) {
    next(err);
  }
}

async function createCategory(req, res, next) {
  try {
    const name = String(req.body.name || '').trim();
    const rawSlug = String(req.body.slug || name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const slug = rawSlug || `cat-${Date.now()}`;
    const icon = String(req.body.icon || 'grid').trim();
    const sortOrder = parseInt(req.body.sort_order, 10) || 10;

    if (!name) {
      return res.status(400).json({ error: 'اسم التصنيف مطلوب' });
    }

    const { rows } = await query(
      `INSERT INTO categories (name, slug, icon, sort_order)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, slug, icon, sortOrder]
    );
    return res.status(201).json({ message: 'تم إنشاء التصنيف بنجاح', category: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'اسم التصنيف أو المعرّف موجود مسبقاً' });
    }
    next(err);
  }
}

async function deleteCategory(req, res, next) {
  try {
    const { id } = req.params;
    const { rowCount } = await query('DELETE FROM categories WHERE id = $1', [id]);
    if (rowCount === 0) {
      return res.status(404).json({ error: 'التصنيف غير موجود' });
    }
    return res.json({ message: 'تم حذف التصنيف بنجاح' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listCategories, createCategory, deleteCategory };
