/**
 * Zero-setup local API: starts an in-memory MongoDB replica set (transactions need a replica set),
 * seeds the demo data and runs the dev server. Data is lost when the process exits.
 *   npm run dev:memory
 * Development and end-to-end testing only — never use this for real data.
 */
import { randomBytes } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') {
  console.error('dev:memory only runs with NODE_ENV=development.');
  process.exit(1);
}

const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
const secret = () => randomBytes(48).toString('hex');

Object.assign(process.env, {
  NODE_ENV: 'development',
  MONGODB_URI: replSet.getUri('wellsphere'),
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || secret(),
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || secret(),
  QR_TOKEN_SECRET: process.env.QR_TOKEN_SECRET || secret(),
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  EMAIL_PROVIDER: process.env.EMAIL_PROVIDER || 'console',
  RELAX_RATE_LIMITS: process.env.RELAX_RATE_LIMITS || 'true',
});

const shutdown = async () => {
  await replSet.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Environment must be in place before these modules (and config/env.js) are evaluated.
await import('./seed.js');
await import('../server.js');
