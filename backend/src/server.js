// Local development entry point only. Production runs through the repository-root api/index.js on Vercel.
import app from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { Attendance } from './models/index.js';
import { logger } from './utils/logger.js';

try {
  await connectDB();
  // The old unique index blocked a second visit on the same day. Drop it once; a missing index is fine.
  await Attendance.collection.dropIndex('membership_1_dayKey_1').catch((err) => {
    if (err?.codeName !== 'IndexNotFound' && err?.code !== 27) logger.warn('Could not drop the daily check-in index', { error: err.message });
  });
} catch (err) {
  logger.error('Could not connect to MongoDB on startup; requests will retry the connection.', { error: err.message });
}

app.listen(env.PORT, () => {
  logger.info(`WellStreak API listening on http://localhost:${env.PORT}`);
});
