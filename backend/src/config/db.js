import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

mongoose.set('strictQuery', true);

// Cached on globalThis so warm serverless invocations reuse the same connection pool.
const cache = globalThis.__wellsphereMongo || (globalThis.__wellsphereMongo = { conn: null, promise: null });

export async function connectDB(uri = env.MONGODB_URI) {
  if (cache.conn && mongoose.connection.readyState === 1) return cache.conn;
  if (!uri) throw new Error('MONGODB_URI is not configured');

  if (!cache.promise) {
    cache.promise = mongoose
      .connect(uri, {
        maxPoolSize: env.isProduction ? 10 : 5,
        serverSelectionTimeoutMS: 10_000,
        socketTimeoutMS: 45_000,
        autoIndex: !env.isProduction,
      })
      .then((m) => {
        logger.info('MongoDB connected');
        return m;
      })
      .catch((err) => {
        cache.promise = null;
        throw err;
      });
  }
  cache.conn = await cache.promise;
  return cache.conn;
}

export async function disconnectDB() {
  await mongoose.disconnect();
  cache.conn = null;
  cache.promise = null;
}

/** Runs `fn(session)` inside a transaction, retrying on transient errors (write conflicts). */
export async function withTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
