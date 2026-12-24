const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const { apiLimiter } = require('./middleware/rateLimiter');
const { ddosShieldMiddleware, syncFromDatabase } = require('./middleware/ddosShield');

const authRoutes = require('./routes/authRoutes');
const appsRoutes = require('./routes/appsRoutes');
const categoriesRoutes = require('./routes/categoriesRoutes');
const downloadsRoutes = require('./routes/downloadsRoutes');
const codesRoutes = require('./routes/codesRoutes');
const usersRoutes = require('./routes/usersRoutes');
const announcementsRoutes = require('./routes/announcementsRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const securityRoutes = require('./routes/securityRoutes');
const reviewsRoutes = require('./routes/reviewsRoutes');
const favoritesRoutes = require('./routes/favoritesRoutes');
const requestsRoutes = require('./routes/requestsRoutes');
const notificationsRoutes = require('./routes/notificationsRoutes');

const app = express();

app.set('trust proxy', env.TRUST_PROXY_HOPS);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.CORS_ORIGINS.includes(origin) || env.NODE_ENV === 'development') {
        return callback(null, true);
      }
      return callback(new Error('CORS blocked'));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '512kb' }));
app.use(express.urlencoded({ extended: true, limit: '512kb', parameterLimit: 100 }));
app.use(cookieParser());

// ORION Layer-7 DDoS Shield
app.use(ddosShieldMiddleware);

app.use('/uploads', express.static(path.resolve(__dirname, 'uploads')));
app.use(express.static(path.resolve(__dirname, '../frontend')));

app.use('/api', apiLimiter);
app.use('/api/security', securityRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/apps', appsRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/downloads', downloadsRoutes);
app.use('/api/codes', codesRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/announcements', announcementsRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/reviews', reviewsRoutes);
app.use('/api/favorites', favoritesRoutes);
app.use('/api/requests', requestsRoutes);
app.use('/api/notifications', notificationsRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'ORION STORE API v3.0', shield: 'active', timestamp: new Date().toISOString() });
});

app.get('/admin', (req, res) => {
  res.sendFile(path.resolve(__dirname, '../frontend/admin.html'));
});

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.resolve(__dirname, '../frontend/index.html'));
});

app.use((err, req, res, next) => {
  console.error('[API Error]', err.message);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: `حجم الصورة يتجاوز الحد المسموح (${env.MAX_UPLOAD_MB}MB)` });
  }
  const status = err.status || 500;
  res.status(status).json({ error: err.message || 'حدث خطأ غير متوقع في الخادم' });
});

const server = http.createServer(app);
server.keepAliveTimeout = 15000;
server.headersTimeout = 16000;
server.requestTimeout = 30000;
server.maxHeadersCount = 50;

server.listen(env.PORT, async () => {
  await syncFromDatabase();
  console.log('======================================================');
  console.log(`  ORION STORE v3.0 running on port ${env.PORT}`);
  console.log(`  User App:        http://localhost:${env.PORT}/`);
  console.log(`  Admin Dashboard: http://localhost:${env.PORT}/admin`);
  console.log('  ORION Shield:    Layer-7 DDoS Protection ACTIVE');
  console.log('======================================================');
});
