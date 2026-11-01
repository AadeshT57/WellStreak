import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, beforeAll, inject } from 'vitest';
import { connectDB, disconnectDB } from '../src/config/db.js';
import '../src/models/index.js';

// Each test file gets its own database so files can run in parallel.
beforeAll(async () => {
  const base = inject('mongoUri');
  const dbName = `wellstreak_test_${randomUUID().slice(0, 8)}`;
  await connectDB(base.replace('/?', `/${dbName}?`));
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});
