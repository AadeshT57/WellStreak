// Vercel serverless entry point for the single WellSphere project. Vercel invokes the exported Express app as a
// request handler for every /api/* path; there is intentionally no app.listen() here.
export { default } from '../backend/src/app.js';
