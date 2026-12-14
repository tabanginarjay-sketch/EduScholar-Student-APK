
const path = require('path');
const fs = require('fs');
const dns = require('dns');
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}
if (process.env.NODE_ENV !== 'test') {
  const envLocalPath = path.join(__dirname, '../.env.local');
  if (fs.existsSync(envLocalPath)) {
    require('dotenv').config({ path: envLocalPath });
  }
  require('dotenv').config();
}
const http = require('http');
const express = require('express');
const compression = require('compression');
const cors = require('cors');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const { initDb } = require('./config/db');
const { initSocketServer } = require('./realtime/socketServer');
const { initPgListener } = require('./realtime/pgListener');
const openapiSpec = require('./docs/openapi.json');

const app = express();
app.use(compression());
app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-eval'", "'unsafe-inline'"],
        scriptSrcElem: ["'self'", "'unsafe-eval'", "'unsafe-inline'"],
        scriptSrcAttr: ["'self'", "'unsafe-eval'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        mediaSrc: ["'self'", 'data:', 'blob:', 'https:'],
        frameSrc: ["'self'", 'https:'],
        manifestSrc: ["'self'"],
        connectSrc: [
          "'self'",
          'https://eduscholar-mobile.vercel.app',
          'https://eduscholar.up.railway.app',
          'wss://eduscholar.up.railway.app',
          'https://eduscholar-6d8o.onrender.com',
          'wss://eduscholar-6d8o.onrender.com',
          'http://localhost:5000',
          'ws://localhost:5000',
          'http://localhost:5173',
          'ws://localhost:5173',
          'http://localhost:5174',
          'ws://localhost:5174',
        ],
        workerSrc: ["'self'", 'blob:'],
        objectSrc: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
const server = http.createServer(app);
const port = process.env.PORT || 5000;
const host = '0.0.0.0';

const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim())
  : [
      'https://eduscholar-mobile.vercel.app',
      'https://eduscholar-app.vercel.app',
      'https://eduscholar.up.railway.app',
      'https://eduscholar-6d8o.onrender.com',
      'capacitor://localhost',
      'http://localhost',
      'https://localhost',
      'http://localhost:5173',
      'http://localhost:5174',
      'http://localhost:3000',
      'http://localhost:5000',
      'http://127.0.0.1:5173',
    ];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.includes(origin) ||
        /^capacitor:\/\/localhost$/i.test(origin) ||
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
        /^https:\/\/eduscholar-mobile(-[a-z0-9-]+)?\.vercel\.app$/i.test(origin)
      ) {
        return callback(null, origin);
      }
      // Deny CORS headers cleanly without triggering an unhandled 500 error so
      // route-level origin checks (e.g. WebAuthn Passkey 400 validation) execute properly.
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(
  express.json({
    limit: '15mb',
    verify: (req, _res, buf) => {
      if (buf && buf.length) {
        req.rawBody = buf.toString('utf8');
      }
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Middleware: Ensure DB initialization on all hosting platforms (Railway, Localhost, Vercel)
app.use(async (req, res, next) => {
  try {
    await initDb();
  } catch (_) {}
  next();
});

// Security Response Headers & Safe Public/Private Cache-Control Policy
const PUBLIC_CACHEABLE_API_PREFIXES = [
  '/api/scholarships',
  '/api/bursaries',
  '/api/opportunities',
  '/api/work-study/jobs',
  '/api/calendar/events',
  '/api/portal-settings',
];
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (req.path.startsWith('/api/')) {
    const isPublicCatalog =
      req.method === 'GET' &&
      !req.headers.authorization &&
      PUBLIC_CACHEABLE_API_PREFIXES.some((p) => req.path === p || req.path.startsWith(`${p}/`));
    if (isPublicCatalog) {
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    } else {
      // Strictly prevent shared proxy/CDN caching of authenticated or private student data
      res.setHeader('Cache-Control', 'private, no-store');
    }
  }
  next();
});

// API Rate Limiting & DoS Protection
const { generalLimiter } = require('./middleware/rateLimiter');
app.use('/api', generalLimiter);


app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));


const authRoutes = require('./routes/auth');
const opportunityRoutes = require('./routes/opportunities');
const scholarshipRoutes = require('./routes/scholarships');
const bursaryRoutes = require('./routes/bursaries');
const applicationRoutes = require('./routes/applications');
const documentRoutes = require('./routes/documents');
const notificationRoutes = require('./routes/notifications');
const partnerRoutes = require('./routes/partners');
const reportRoutes = require('./routes/reports');
const distributionRoutes = require('./routes/distributions');
const registryRoutes = require('./routes/registry');
const adminRoutes = require('./routes/admin');
const qcidRoutes = require('./routes/qcid');
const schoolSyncRoutes = require('./routes/schoolSync');
const fundRoutes = require('./routes/funds');
const communicationRoutes = require('./routes/communication');
const calendarRoutes = require('./routes/calendar');
const ticketRoutes = require('./routes/tickets');
const portalSettingsRoutes = require('./routes/portalSettings');
const liveChatRoutes = require('./routes/liveChat');
const workStudyRoutes = require('./routes/workStudy');
const interopRoutes = require('./routes/interop');
const assistantRoutes = require('./routes/assistant');
const walletRoutes = require('./routes/wallets');

app.use('/api/auth', authRoutes);
app.use('/api/opportunities', opportunityRoutes);
app.use('/api/scholarships', scholarshipRoutes);
app.use('/api/bursaries', bursaryRoutes);
app.use('/api/work-study', workStudyRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/partners', partnerRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/distributions', distributionRoutes);
app.use('/api/registry', registryRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/qcid', qcidRoutes);
app.use('/api/schools-sync', schoolSyncRoutes);
app.use('/api/funds', fundRoutes);
app.use('/api/communication', communicationRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/portal-settings', portalSettingsRoutes);
app.use('/api/live-chat', liveChatRoutes);
app.use('/api/interop', interopRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/wallets', walletRoutes);

app.get(['/api/health', '/health'], (req, res) => {
  res.json({
    status: 'online',
    system: 'EduScholar Quezon City Scholarship Management System',
    version: '2.0.0',
    database: 'PostgreSQL Connected',
    timestamp: new Date().toISOString(),
  });
});

const frontendDist = path.join(__dirname, '../frontend/dist');
if (fs.existsSync(frontendDist)) {
  console.log('[EduScholar Server] Serving frontend production bundle from frontend/dist');
  app.use(
    express.static(frontendDist, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        }
      },
    })
  );
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/api-docs') && !req.path.startsWith('/ws')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      return res.sendFile(path.join(frontendDist, 'index.html'));
    }
    next();
  });
} else {
  app.get('/', (req, res) => {
    res.json({
      status: 'online',
      system: 'EduScholar Quezon City Scholarship Management System API',
      version: '2.0.0',
      database: 'PostgreSQL Connected',
      endpoints: {
        docs: '/api-docs',
        auth: '/api/auth',
        scholarships: '/api/scholarships',
        applications: '/api/applications',
        partners: '/api/partners',
        reports: '/api/reports/monitoring',
        distributions: '/api/distributions',
        registry: '/api/registry',
        admin: '/api/admin/stats',
      },
    });
  });
}



const { startAutoSync, getSyncStatus, triggerSyncNow } = require('./services/autoSyncService');

app.get('/api/sync/status', (req, res) => {
  res.json(getSyncStatus());
});

app.post('/api/sync/trigger', (req, res) => {
  triggerSyncNow();
  res.json({ message: 'Sync cycle triggered in background' });
});

// Guard server.listen & persistent socket services when running as standalone Node process (e.g. Railway/Localhost) vs Vercel Serverless or automated tests
if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME && process.env.NODE_ENV !== 'test') {
  try {
    initSocketServer(server);
    server.listen(port, host, () => {
      console.log(`[EduScholar Server] HTTP listening on port ${port} (0.0.0.0:${port})`);
      console.log(`[EduScholar Realtime] WebSocket listening on ws://0.0.0.0:${port}/ws`);
      console.log(`[EduScholar Docs] Swagger OpenAPI available at http://0.0.0.0:${port}/api-docs`);
    });
  } catch (err) {
    console.warn('[EduScholar Server] Server listen skipped or failed:', err.message);
  }

  (async function initBackgroundServices() {
    try {
      await initDb();
      await initPgListener();
      console.log('[EduScholar Server] Database and realtime listener ready.');
      startAutoSync(12);
    } catch (error) {
      console.warn('[EduScholar Server] Background services warning:', error.message);
    }
  })();
}

module.exports = app;
