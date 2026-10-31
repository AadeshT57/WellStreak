import { z } from 'zod';
import { ALL_SCOPES, CONNECTION_STATUS, CONNECTION_TYPES } from '../constants/index.js';
import { objectId } from '../middleware/validate.js';
import { paginationQuery } from '../utils/pagination.js';

const scopes = z.array(z.enum(ALL_SCOPES)).max(ALL_SCOPES.length).transform((s) => [...new Set(s)]);

export const createConnectionSchema = z
  .object({
    type: z.enum(CONNECTION_TYPES),
    professionalId: objectId.optional(),
    gymId: objectId.optional(),
    message: z.string().trim().max(1000).optional(),
    permissions: scopes.optional(),
  })
  .strict();

export const respondSchema = z.object({ action: z.enum(['accept', 'reject']) }).strict();

export const connectionListQuery = z.object({
  ...paginationQuery,
  type: z.enum(CONNECTION_TYPES).optional(),
  status: z.enum(CONNECTION_STATUS).optional(),
});

export const noteSchema = z.object({ body: z.string().trim().min(1).max(4000) }).strict();

export const grantSchema = z.object({ connectionId: objectId, scopes }).strict();
