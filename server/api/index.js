// Vercel serverless entry point. Vercel invokes the exported Express app as a request handler;
// there is intentionally no app.listen() here.
import app from '../src/app.js';

export default app;
