import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';
import { sendError } from '../utils/response.js';
import { logger } from '../utils/logger.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.path}`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return sendError(res, { status: err.statusCode, message: err.message, errors: err.errors, code: err.code });
  }
  if (err instanceof ZodError) {
    const errors = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return sendError(res, { status: 400, message: 'Validation failed', errors });
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return sendError(res, { status: 400, message: 'Validation failed', errors });
  }
  if (err instanceof mongoose.Error.CastError) {
    return sendError(res, { status: 400, message: `Invalid value for ${err.path}` });
  }
  if (err?.code === 11000) {
    return sendError(res, { status: 409, message: 'A record with these details already exists' });
  }
  if (err?.type === 'entity.parse.failed') {
    return sendError(res, { status: 400, message: 'Malformed JSON body' });
  }
  if (err?.type === 'entity.too.large') {
    return sendError(res, { status: 413, message: 'Request body is too large' });
  }

  logger.error('Unhandled error', { message: err?.message, stack: err?.stack, path: req.path, method: req.method });
  return sendError(res, { status: 500, message: 'Something went wrong. Please try again later.' });
}
