const path = require('path');
const dotenv = require('dotenv');
const express = require('express');
const cors = require('cors');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const {
  validateSupabaseEnv,
  getSupabase,
  checkSupabaseConnection,
} = require('./src/config/supabase');
const shelterRoutes = require('./src/routes/shelterRoutes');
const hazardRoutes = require('./src/routes/hazardRoutes');
const reportRoutes = require('./src/routes/reportRoutes');
const routeRoutes = require('./src/routes/routeRoutes');
const sosRoutes = require('./src/routes/sosRoutes');
const analyticsRoutes = require('./src/routes/analyticsRoutes');
const requestLogger = require('./src/middleware/requestLogger');
const createRateLimiter = require('./src/middleware/rateLimitMiddleware');
const notFoundMiddleware = require('./src/middleware/notFoundMiddleware');
const errorMiddleware = require('./src/middleware/errorMiddleware');

/**
 * Parses FRONTEND_URL into an array of allowed CORS origins.
 */
function parseAllowedOrigins(rawOrigins) {
  if (typeof rawOrigins !== 'string' || rawOrigins.trim() === '') {
    return ['http://localhost:3000', 'http://localhost:5173'];
  }
  return rawOrigins
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/**
 * Builds and configures the Express application.
 */
function createApp() {
  const app = express();
  const allowedOrigins = parseAllowedOrigins(process.env.FRONTEND_URL);

  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser clients (e.g., Postman, curl, server-side health checks)
        if (!origin) {
          return callback(null, true);
        }
        const normalizedOrigin = origin.replace(/\/+$/, '');
        if (allowedOrigins.includes('*') || allowedOrigins.includes(normalizedOrigin)) {
          return callback(null, true);
        }
        const corsErr = new Error('Origin not allowed by CORS');
        corsErr.code = 'CORS_ORIGIN_DENIED';
        return callback(corsErr);
      },
      methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-key'],
    })
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(requestLogger);
  app.use('/api', createRateLimiter({ windowMs: 60 * 1000, max: 180 }));

  // Health endpoint (server status + non-secret Supabase connectivity check)
  app.get('/api/health', async (req, res) => {
    const dbStatus = await checkSupabaseConnection();
    return res.status(200).json({
      success: true,
      service: 'SURVIMAP Backend API',
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: dbStatus,
    });
  });

  // Core API routes
  app.use('/api/shelters', shelterRoutes);
  app.use('/api/hazards', hazardRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/routes', routeRoutes);
  app.use('/api/sos', sosRoutes);
  app.use('/api/analytics', analyticsRoutes);

  // 404 and centralized error handling
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}

/**
 * Validates environment configuration, initializes Supabase, and starts the HTTP server.
 */
async function startServer() {
  try {
    validateSupabaseEnv(process.env);
    getSupabase();
  } catch (err) {
    console.error(`[SURVIMAP STARTUP ERROR] ${err.message}`);
    process.exit(1);
  }

  const port = Number(process.env.PORT) || 5000;
  const app = createApp();

  return new Promise((resolve) => {
    const server = app.listen(port, async () => {
      console.log(`[SURVIMAP] Server running on http://localhost:${port}`);
      const dbStatus = await checkSupabaseConnection();
      if (!dbStatus.connected) {
        console.warn(`[SURVIMAP WARNING] ${dbStatus.reason || 'Supabase is currently unreachable.'}`);
      } else if (!dbStatus.schemaReady) {
        console.warn(`[SURVIMAP WARNING] ${dbStatus.reason}`);
      } else {
        console.log('[SURVIMAP] Supabase connection and schema verified.');
      }
      resolve(server);
    });
  });
}

if (require.main === module) {
  startServer();
}

const app = createApp();
app.createApp = createApp;
app.startServer = startServer;
app.parseAllowedOrigins = parseAllowedOrigins;

module.exports = app;
