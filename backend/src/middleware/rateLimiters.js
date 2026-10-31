import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { RateLimitHit } from '../models/index.js';

/**
 * express-rate-limit store backed by MongoDB. Serverless instances do not share memory,
 * so a shared store is needed for limits to hold across cold starts and parallel instances.
 */
class MongoStore {
  constructor(prefix) {
    this.prefix = prefix;
    this.localKeys = false;
  }
  init(options) {
    this.windowMs = options.windowMs;
  }
  key(k) {
    return `${this.prefix}:${k}`;
  }
  async increment(key, attempt = 0) {
    const now = new Date();
    const resetAt = new Date(now.getTime() + this.windowMs);
    const id = this.key(key);
    try {
      // Reset an expired window first, then increment atomically.
      await RateLimitHit.updateOne({ key: id, resetAt: { $lte: now } }, { $set: { hits: 0, resetAt } });
      const doc = await RateLimitHit.findOneAndUpdate(
        { key: id },
        { $inc: { hits: 1 }, $setOnInsert: { resetAt } },
        { upsert: true, new: true, lean: true },
      );
      return { totalHits: doc.hits, resetTime: doc.resetAt };
    } catch (err) {
      // Two concurrent upserts can race on the unique key; the retry finds the existing doc.
      if (err?.code === 11000 && attempt < 2) return this.increment(key, attempt + 1);
      throw err;
    }
  }
  async decrement(key) {
    await RateLimitHit.updateOne({ key: this.key(key) }, { $inc: { hits: -1 } });
  }
  async resetKey(key) {
    await RateLimitHit.deleteOne({ key: this.key(key) });
  }
}

const message = (msg) => ({ success: false, message: msg, errors: [] });

// Automated E2E runs sign in far more often than any person; never honoured in production.
const limitScale = !env.isProduction && process.env.RELAX_RATE_LIMITS === 'true' ? 100 : 1;

function limiter(name, { windowMs, limit, msg, keyByEmail = false }) {
  return rateLimit({
    windowMs,
    limit: limit * limitScale,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: new MongoStore(name),
    skip: () => env.isTest && !process.env.ENABLE_RATE_LIMIT_TESTS,
    keyGenerator: (req) => {
      const ip = req.ip || 'unknown';
      const email = keyByEmail && typeof req.body?.email === 'string' ? req.body.email.toLowerCase() : '';
      return `${ip}|${email}`;
    },
    message: message(msg),
  });
}

const MIN = 60_000;

export const loginLimiter = limiter('login', { windowMs: 15 * MIN, limit: 10, keyByEmail: true, msg: 'Too many login attempts. Please try again in 15 minutes.' });
export const registerLimiter = limiter('register', { windowMs: 60 * MIN, limit: 10, msg: 'Too many accounts created from this network. Please try again later.' });
export const passwordResetLimiter = limiter('pwreset', { windowMs: 60 * MIN, limit: 5, msg: 'Too many password reset requests. Please try again later.' });
export const emailVerificationLimiter = limiter('verify', { windowMs: 60 * MIN, limit: 10, msg: 'Too many verification attempts. Please try again later.' });
export const refreshLimiter = limiter('refresh', { windowMs: 15 * MIN, limit: 120, msg: 'Too many session refresh requests.' });
export const oauthLimiter = limiter('oauth', { windowMs: 15 * MIN, limit: 30, msg: 'Too many sign-in attempts. Please try again in a few minutes.' });
export const qrCheckInLimiter = limiter('checkin', { windowMs: MIN, limit: 60, msg: 'Too many check-in attempts. Slow down.' });

/** Broad per-instance limiter for all API traffic (in-memory; acts as a burst guard). */
export const apiLimiter = rateLimit({
  windowMs: MIN,
  limit: 300 * limitScale,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.isTest,
  message: message('Too many requests. Please slow down.'),
});
