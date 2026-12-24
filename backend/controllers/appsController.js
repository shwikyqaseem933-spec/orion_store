const { query } = require('../config/db');
const { isValidUrl } = require('../middleware/validate');

function parseScreenshots(raw) {
  if (Array.isArray(raw)) return raw.filter((u) => isValidUrl(u) || String(u).startsWith('/uploads/'));
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter((u) => isValidUrl(u) || u.startsWith('/uploads/'));
  }
  return [];
}

async function listApps(req, res, next) {
  try {
    const { search = '', category = '', featured = '', sort = 'latest', includeAll = '' } = req.query;
    const isAdminAll = req.user?.role === 'admin' && includeAll === 'true';

    const params = [req.user.id, req.user?.role === 'admin'];
    const conditions = [];

    if (!isAdminAll) conditions.push('a.is_published = TRUE');

    if (search.trim()) {
      params.push(`%${search.trim()}%`);
      conditions.push(`(a.name ILIKE $${params.length} OR a.description ILIKE $${params.length} OR a.developer_name ILIKE $${params.length})`);
    }
    if (category.trim() && category !== 'all') {
      params.push(category.trim());
      conditions.push(`(c.slug = $${params.length} OR c.id::text = $${params.length})`);
    }
    if (featured === 'true') conditions.push('a.is_featured = TRUE');

    let orderBy = 'a.created_at DESC';
    if (sort === 'downloads') orderBy = 'a.download_count DESC, a.created_at DESC';
    if (sort === 'rating') orderBy = 'avg_rating DESC, review_count DESC, a.download_count DESC';
    if (sort === 'name') orderBy = 'a.name ASC';

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT
        a.id, a.name, a.description, a.changelog, a.category_id,
        c.name AS category_name, c.slug AS category_slug,
        a.version, a.file_size_label, a.file_size_bytes,
        a.icon_url, a.screenshots, a.min_android, a.developer_name,
        CASE WHEN $2::boolean THEN a.download_url ELSE NULL END AS download_url,
        a.package_name, a.is_featured, a.requires_membership,
        a.required_permission, a.is_published, a.download_count,
        a.created_at, a.updated_at,
        COALESCE((SELECT ROUND(AVG(r.rating)::numeric, 1) FROM app_reviews r WHERE r.app_id = a.id), 0)::float AS avg_rating,
        (SELECT COUNT(*)::int FROM app_reviews r WHERE r.app_id = a.id) AS review_count,
        EXISTS(SELECT 1 FROM favorites f WHERE f.user_id = $1 AND f.app_id = a.id) AS is_favorite
      FROM applications a
      LEFT JOIN categories c ON a.category_id = c.id
      ${whereClause}
      ORDER BY ${orderBy}
    `;

    const { rows } = await query(sql, params);
    return res.json({ apps: rows });
  } catch (err) {
    next(err);
  }
}

async function getAppById(req, res, next) {
  try {
    const { id } = req.params;
    const { rows } = await query(
      `SELECT
         a.id, a.name, a.description, a.changelog, a.category_id,
         c.name AS category_name, c.slug AS category_slug,
         a.version, a.file_size_label, a.file_size_bytes,
         a.icon_url, a.screenshots, a.min_android, a.developer_name,
         CASE WHEN $3::boolean THEN a.download_url ELSE NULL END AS download_url,
         a.package_name, a.is_featured, a.requires_membership,
         a.required_permission, a.is_published, a.download_count,
         a.created_at, a.updated_at,
         COALESCE((SELECT ROUND(AVG(r.rating)::numeric, 1) FROM app_reviews r WHERE r.app_id = a.id), 0)::float AS avg_rating,
         (SELECT COUNT(*)::int FROM app_reviews r WHERE r.app_id = a.id) AS review_count,
         EXISTS(SELECT 1 FROM favorites f WHERE f.user_id = $2 AND f.app_id = a.id) AS is_favorite
       FROM applications a
       LEFT JOIN categories c ON a.category_id = c.id
       WHERE a.id = $1`,
      [id, req.user.id, req.user?.role === 'admin']
    );
    if (rows.length === 0) return res.status(404).json({ error: 'التطبيق غير موجود' });
    return res.json({ app: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function createApp(req, res, next) {
  try {
    const {
      name,
      description,
      changelog = '',
      category_id,
      version = '1.0.0',
      file_size_label = '0 MB',
      file_size_bytes = 0,
      download_url,
      package_name = '',
      min_android = 'Android 8.0+',
      developer_name = 'ORION Team',
      screenshots = '',
      is_featured = false,
      requires_membership = false,
      required_permission = '',
      is_published = true,
      icon_url: bodyIconUrl = '',
    } = req.body;

    if (!name || !String(name).trim()) return res.status(400).json({ error: 'اسم التطبيق مطلوب' });
    if (!description || !String(description).trim()) return res.status(400).json({ error: 'وصف التطبيق مطلوب' });
    if (!isValidUrl(download_url)) return res.status(400).json({ error: 'رابط التحميل المباشر غير صالح' });

    const iconUrl = req.file ? `/uploads/icons/${req.file.filename}` : bodyIconUrl.trim() || '/assets/logo.svg';
    const toBool = (v) => v === true || v === 'true' || v === '1';
    const parsedShots = parseScreenshots(screenshots);

    const { rows } = await query(
      `INSERT INTO applications
         (name, description, changelog, category_id, version, file_size_label, file_size_bytes,
          icon_url, download_url, package_name, screenshots, min_android, developer_name,
          is_featured, requires_membership, required_permission, is_published)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,$17)
       RETURNING *`,
      [
        String(name).trim(),
        String(description).trim(),
        String(changelog || '').trim(),
        category_id || null,
        String(version).trim(),
        String(file_size_label).trim(),
        parseInt(file_size_bytes, 10) || 0,
        iconUrl,
        String(download_url).trim(),
        String(package_name || '').trim(),
        JSON.stringify(parsedShots),
        String(min_android || 'Android 8.0+').trim(),
        String(developer_name || 'ORION Team').trim(),
        toBool(is_featured),
        toBool(requires_membership),
        String(required_permission || '').trim(),
        is_published === undefined ? true : toBool(is_published),
      ]
    );

    // Broadcast notification for new app
    await query(
      `INSERT INTO notifications (user_id, title, message, category)
       VALUES (NULL, $1, $2, 'update')`,
      [`تطبيق جديد: ${rows[0].name}`, `تمت إضافة ${rows[0].name} (الإصدار ${rows[0].version}) إلى متجر ORION STORE.`]
    );

    return res.status(201).json({ message: 'تم إضافة التطبيق بنجاح', app: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function updateApp(req, res, next) {
  try {
    const { id } = req.params;
    const existingRes = await query('SELECT * FROM applications WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) return res.status(404).json({ error: 'التطبيق غير موجود' });
    const existing = existingRes.rows[0];
    const toBool = (v, fallback) => (v === undefined ? fallback : v === true || v === 'true' || v === '1');

    const downloadUrl = req.body.download_url !== undefined ? String(req.body.download_url).trim() : existing.download_url;
    if (!isValidUrl(downloadUrl)) return res.status(400).json({ error: 'رابط التحميل المباشر غير صالح' });

    const iconUrl = req.file
      ? `/uploads/icons/${req.file.filename}`
      : req.body.icon_url !== undefined && String(req.body.icon_url).trim()
      ? String(req.body.icon_url).trim()
      : existing.icon_url;

    const screenshotsVal =
      req.body.screenshots !== undefined ? parseScreenshots(req.body.screenshots) : existing.screenshots || [];

    const { rows } = await query(
      `UPDATE applications
       SET name = $1, description = $2, changelog = $3, category_id = $4, version = $5,
           file_size_label = $6, file_size_bytes = $7, icon_url = $8, download_url = $9,
           package_name = $10, screenshots = $11::jsonb, min_android = $12, developer_name = $13,
           is_featured = $14, requires_membership = $15, required_permission = $16,
           is_published = $17, updated_at = NOW()
       WHERE id = $18
       RETURNING *`,
      [
        req.body.name !== undefined ? String(req.body.name).trim() : existing.name,
        req.body.description !== undefined ? String(req.body.description).trim() : existing.description,
        req.body.changelog !== undefined ? String(req.body.changelog).trim() : existing.changelog,
        req.body.category_id !== undefined ? req.body.category_id || null : existing.category_id,
        req.body.version !== undefined ? String(req.body.version).trim() : existing.version,
        req.body.file_size_label !== undefined ? String(req.body.file_size_label).trim() : existing.file_size_label,
        req.body.file_size_bytes !== undefined ? parseInt(req.body.file_size_bytes, 10) || 0 : existing.file_size_bytes,
        iconUrl,
        downloadUrl,
        req.body.package_name !== undefined ? String(req.body.package_name).trim() : existing.package_name,
        JSON.stringify(screenshotsVal),
        req.body.min_android !== undefined ? String(req.body.min_android).trim() : existing.min_android,
        req.body.developer_name !== undefined ? String(req.body.developer_name).trim() : existing.developer_name,
        toBool(req.body.is_featured, existing.is_featured),
        toBool(req.body.requires_membership, existing.requires_membership),
        req.body.required_permission !== undefined ? String(req.body.required_permission).trim() : existing.required_permission,
        toBool(req.body.is_published, existing.is_published),
        id,
      ]
    );

    if (req.body.version && req.body.version.trim() !== existing.version) {
      await query(
        `INSERT INTO notifications (user_id, title, message, category)
         VALUES (NULL, $1, $2, 'update')`,
        [`تحديث جديد: ${rows[0].name}`, `توفّر الإصدار v${rows[0].version} الآن للتحميل المباشر.`]
      );
    }

    return res.json({ message: 'تم تحديث التطبيق بنجاح', app: rows[0] });
  } catch (err) {
    next(err);
  }
}

async function deleteApp(req, res, next) {
  try {
    const { rowCount } = await query('DELETE FROM applications WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'التطبيق غير موجود' });
    return res.json({ message: 'تم حذف التطبيق بنجاح' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listApps, getAppById, createApp, updateApp, deleteApp };
