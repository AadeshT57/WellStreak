import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env, isAllowedClientOrigin } from './config/env.js';
import { connectDB } from './config/db.js';
import { CLIENT_HEADER } from './middleware/csrf.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiters.js';
import routes from './routes/index.js';
import { sendSuccess } from './utils/response.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  // Vercel (and most hosts) sit behind one proxy hop; needed for correct client IPs in rate limiting.
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, cb) {
        // Non-browser clients (curl, server-to-server, Vercel cron) send no Origin header.
        if (!origin || isAllowedClientOrigin(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', CLIENT_HEADER],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());

  app.get('/api/v1/health', async (_req, res) => {
    let database = 'disconnected';
    try {
      await connectDB();
      await mongoose.connection.db.admin().ping();
      database = 'connected';
    } catch {
      database = 'unreachable';
    }
    const ok = database === 'connected';
    res.status(ok ? 200 : 503).json({
      success: ok,
      message: ok ? 'WellStreak API is healthy' : 'Database is unreachable',
      data: { status: ok ? 'ok' : 'degraded', database, environment: env.NODE_ENV, time: new Date().toISOString() },
    });
  });

  // Lazily connect (and reuse the cached connection) on every invocation; handles cold starts.
  app.use('/api', async (_req, _res, next) => {
    await connectDB();
    next();
  });
  app.use('/api', apiLimiter);
  app.use('/api/v1', routes);

  app.get('/', (_req, res) => sendSuccess(res, { message: 'WellStreak API', data: { docs: '/api/v1/health' } }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

const app = createApp();
export default app;
