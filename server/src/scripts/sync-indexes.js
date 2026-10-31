// Builds/updates all declared indexes. Run once after deploying schema changes
// (autoIndex is disabled in production to avoid index builds on cold starts).
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import '../models/index.js';

await connectDB();
for (const [name, model] of Object.entries(mongoose.models)) {
  await model.syncIndexes();
  console.log(`Indexes synced: ${name}`);
}
await disconnectDB();
