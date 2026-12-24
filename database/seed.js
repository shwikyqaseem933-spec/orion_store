const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool } = require('../backend/config/db');
const env = require('../backend/config/env');

async function seed() {
  const client = await pool.connect();
  try {
    console.log('Applying ORION STORE v3.0 schema.sql...');
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await client.query(schemaSql);

    // Upgrade previous branding automatically if migrating from ASD/NEXORA
    await client.query(`
      UPDATE store_settings
      SET value = jsonb_set(
        jsonb_set(
          jsonb_set(value, '{storeName}', '"ORION STORE"'),
          '{tagline}', '"متجر التطبيقات الحصري — سرعة، أناقة، وحماية فائقة لجهازك"'
        ),
        '{heroTitle}', '"متجر تطبيقاتك المستقبلي بأعلى أداء وحماية"'
      ),
      updated_at = NOW()
      WHERE key = 'branding' AND value->>'storeName' IN ('ASD STORE', 'NEXORA STORE')
    `);

    const adminCheck = await client.query(
      'SELECT id FROM users WHERE username = $1 OR email = $2',
      [env.SEED_ADMIN_USERNAME, env.SEED_ADMIN_EMAIL]
    );

    if (adminCheck.rows.length === 0) {
      const hash = await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12);
      await client.query(
        `INSERT INTO users (username, email, password_hash, role, permissions)
         VALUES ($1, $2, $3, 'admin', $4::jsonb)`,
        [
          env.SEED_ADMIN_USERNAME,
          env.SEED_ADMIN_EMAIL,
          hash,
          JSON.stringify(['super_admin', 'manage_apps', 'manage_codes', 'manage_users', 'manage_announcements', 'manage_settings', 'manage_security'])
        ]
      );
      console.log(`Admin account created -> username: ${env.SEED_ADMIN_USERNAME}`);
    } else {
      console.log('Admin account already exists.');
    }

    const annCount = await client.query('SELECT COUNT(*)::int AS c FROM announcements');
    if (annCount.rows[0].c === 0) {
      await client.query(
        `INSERT INTO announcements (title, body, type, is_visible)
         VALUES ($1, $2, 'important', TRUE)`,
        [
          'مرحباً بك في ORION STORE',
          'تم إطلاق النسخة المتكاملة من ORION STORE بالهوية الزرقاء والسوداء الجديدة، مع التقييمات والمفضلة وطلبات التطبيقات وحماية DDoS وربط العضوية بجهاز واحد.',
        ]
      );
    }

    console.log('ORION STORE database initialized successfully!');
  } catch (err) {
    console.error('Seed error:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
