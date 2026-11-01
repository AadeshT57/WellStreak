// Local development entry point only. Production runs through the repository-root api/index.js on Vercel.
import app from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';

try {
  await connectDB();
} catch (err) {
  logger.error('Could not connect to MongoDB on startup; requests will retry the connection.', { error: err.message });
}

app.listen(env.PORT, () => {
  logger.info(`WellSphere API listening on http://localhost:${env.PORT}`);
});
