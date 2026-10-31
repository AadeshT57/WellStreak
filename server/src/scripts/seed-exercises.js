// Loads the shared system exercise library. Idempotent and safe for production.
import { connectDB, disconnectDB } from '../config/db.js';
import { Exercise } from '../models/index.js';
import { upsertSystemExercises } from './exercise-library.js';

await connectDB();
const changed = await upsertSystemExercises(Exercise);
console.log(`System exercise library ready (${changed} inserted/updated).`);
await disconnectDB();
