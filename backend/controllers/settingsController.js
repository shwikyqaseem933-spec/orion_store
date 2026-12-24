const { query } = require('../config/db');

async function getPublicSettings(req, res, next) {
  try {
    const { rows } = await query("SELECT key, value FROM store_settings WHERE key IN ('branding', 'store', 'downloads')");
    const map = {};
    for (const r of rows) map[r.key] = r.value;
    return res.json({
      branding: map.branding || { storeName: 'ORION STORE', logoUrl: '/assets/logo.svg' },
      store: map.store || { maintenanceMode: false, allowRegistration: true },
      downloads: { cdnNotice: map.downloads?.cdnNotice || '' },
    });
  } catch (err) {
    next(err);
  }
}

async function getAdminSettings(req, res, next) {
  try {
    const { rows } = await query('SELECT key, value, updated_at FROM store_settings');
    const settings = {};
    for (const r of rows) settings[r.key] = r.value;
    return res.json({ settings });
  } catch (err) {
    next(err);
  }
}

async function updateBranding(req, res, next) {
  try {
    const existingRes = await query("SELECT value FROM store_settings WHERE key = 'branding'");
    const current = existingRes.rows[0]?.value || {};
    const updated = {
      ...current,
      storeName: req.body.storeName ? String(req.body.storeName).trim().slice(0, 80) : current.storeName || 'ORION STORE',
      tagline: req.body.tagline !== undefined ? String(req.body.tagline).trim().slice(0, 200) : current.tagline || '',
      heroTitle: req.body.heroTitle !== undefined ? String(req.body.heroTitle).trim().slice(0, 160) : current.heroTitle || '',
      heroSubtitle: req.body.heroSubtitle !== undefined ? String(req.body.heroSubtitle).trim().slice(0, 300) : current.heroSubtitle || '',
      logoUrl: req.file
        ? `/uploads/branding/${req.file.filename}`
        : req.body.resetLogo === 'true'
        ? '/assets/logo.svg'
        : current.logoUrl || '/assets/logo.svg',
    };

    await query(
      `INSERT INTO store_settings (key, value, updated_at)
       VALUES ('branding', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = $1::jsonb, updated_at = NOW()`,
      [JSON.stringify(updated)]
    );
    return res.json({ message: 'تم تحديث هوية المتجر بنجاح', branding: updated });
  } catch (err) {
    next(err);
  }
}

async function updateSettingsSection(req, res, next) {
  try {
    const allowed = ['store', 'downloads', 'membership', 'security'];
    const section = req.params.section;
    if (!allowed.includes(section)) return res.status(400).json({ error: 'قسم الإعدادات غير صالح' });
    const existingRes = await query('SELECT value FROM store_settings WHERE key = $1', [section]);
    const merged = { ...(existingRes.rows[0]?.value || {}), ...(req.body || {}) };

    await query(
      `INSERT INTO store_settings (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = $2::jsonb, updated_at = NOW()`,
      [section, JSON.stringify(merged)]
    );
    return res.json({ message: 'تم حفظ الإعدادات بنجاح', section, value: merged });
  } catch (err) {
    next(err);
  }
}

async function getAdminOverview(req, res, next) {
  try {
    const [usersRes, appsRes, activeMemRes, codesRes, annRes, dlRes, reqRes, revRes, topAppsRes, recentDlRes] = await Promise.all([
      query('SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_banned = TRUE)::int AS banned FROM users'),
      query('SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_featured = TRUE)::int AS featured FROM applications'),
      query("SELECT COUNT(*)::int AS total FROM activation_codes WHERE status = 'active' AND expires_at >= NOW()"),
      query(`SELECT COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE status = 'unused')::int AS unused,
                    COUNT(*) FILTER (WHERE status = 'active')::int AS active
             FROM activation_codes`),
      query('SELECT COUNT(*)::int AS total FROM announcements'),
      query('SELECT COALESCE(SUM(download_count), 0)::bigint AS total FROM applications'),
      query("SELECT COUNT(*) FILTER (WHERE status = 'pending')::int AS pending, COUNT(*)::int AS total FROM app_requests"),
      query('SELECT COUNT(*)::int AS total FROM app_reviews'),
      query('SELECT id, name, version, download_count, icon_url FROM applications ORDER BY download_count DESC LIMIT 5'),
      query(`SELECT d.id, d.created_at, u.username, a.name AS app_name, a.version
             FROM downloads d
             JOIN users u ON u.id = d.user_id
             JOIN applications a ON a.id = d.app_id
             ORDER BY d.created_at DESC
             LIMIT 10`),
    ]);

    return res.json({
      stats: {
        users: usersRes.rows[0].total,
        bannedUsers: usersRes.rows[0].banned,
        apps: appsRes.rows[0].total,
        featuredApps: appsRes.rows[0].featured,
        activeMemberships: activeMemRes.rows[0].total,
        codes: codesRes.rows[0],
        announcements: annRes.rows[0].total,
        totalDownloads: Number(dlRes.rows[0].total),
        pendingRequests: reqRes.rows[0].pending,
        totalRequests: reqRes.rows[0].total,
        totalReviews: revRes.rows[0].total,
      },
      topApps: topAppsRes.rows,
      recentDownloads: recentDlRes.rows,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getPublicSettings, getAdminSettings, updateBranding, updateSettingsSection, getAdminOverview };
