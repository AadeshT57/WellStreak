import mongoose from 'mongoose';
import { z } from 'zod';

/**
 * Validates request parts with Zod. Parsed values are exposed on `req.validated` so controllers
 * only ever see whitelisted fields (protects against mass assignment).
 */
export function validate({ body, query, params } = {}) {
  return (req, _res, next) => {
    req.validated = req.validated || {};
    if (params) req.validated.params = params.parse(req.params);
    if (query) req.validated.query = query.parse(req.query);
    if (body) req.validated.body = body.parse(req.body ?? {});
    next();
  };
}

export const objectId = z.string().refine((v) => mongoose.isValidObjectId(v) && /^[a-f\d]{24}$/i.test(v), 'Invalid id');

export const idParams = z.object({ id: objectId });
