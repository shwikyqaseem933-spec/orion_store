const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

module.exports = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '4000', 10),
  APP_URL: process.env.APP_URL || 'http://localhost:4000',
  CORS_ORIGINS: (process.env.CORS_ORIGINS || 'http://localhost:4000,capacitor://localhost,http://localhost')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/orion_store',
  DB_SSL: process.env.DB_SSL === 'true',
  JWT_SECRET: process.env.JWT_SECRET || 'orion_dev_jwt_secret_change_in_production',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  DOWNLOAD_TOKEN_SECRET: process.env.DOWNLOAD_TOKEN_SECRET || 'orion_dev_download_secret_change_in_prod',
  DOWNLOAD_TOKEN_TTL_SECONDS: parseInt(process.env.DOWNLOAD_TOKEN_TTL_SECONDS || '300', 10),
  CHALLENGE_SECRET: process.env.CHALLENGE_SECRET || 'orion_dev_ddos_challenge_secret_change_me',
  SEED_ADMIN_USERNAME: process.env.SEED_ADMIN_USERNAME || 'admin',
  SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL || 'admin@orionstore.local',
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || 'ChangeMeStrong!2026',
  DDOS_BURST_MAX_PER_10S: parseInt(process.env.DDOS_BURST_MAX_PER_10S || '45', 10),
  DDOS_MAX_CONCURRENT_PER_IP: parseInt(process.env.DDOS_MAX_CONCURRENT_PER_IP || '20', 10),
  DDOS_AUTOBAN_MINUTES: parseInt(process.env.DDOS_AUTOBAN_MINUTES || '15', 10),
  TRUST_PROXY_HOPS: parseInt(process.env.TRUST_PROXY_HOPS || '1', 10),
  MAX_UPLOAD_MB: parseInt(process.env.MAX_UPLOAD_MB || '10', 10),
};
