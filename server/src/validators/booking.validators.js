import { z } from 'zod';
import { BOOKING_MODES, BOOKING_STATUS, PROFESSIONAL_TYPES } from '../constants/index.js';
import { objectId } from '../middleware/validate.js';
import { paginationQuery } from '../utils/pagination.js';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const typeQuery = z.object({ type: z.enum(PROFESSIONAL_TYPES) });

export const availabilitySchema = z
  .object({
    type: z.enum(PROFESSIONAL_TYPES),
    timezone: z.string().max(64),
    sessionDurationMinutes: z.coerce.number().int().min(15).max(240),
    bufferMinutes: z.coerce.number().int().min(0).max(120).default(0),
    weekly: z
      .array(z.object({ dayOfWeek: z.number().int().min(0).max(6), start: time, end: time }).strict().refine((w) => w.start < w.end, { message: 'End must be after start' }))
      .max(28),
    blockedDates: z.array(z.object({ date: day, reason: z.string().trim().max(200).optional() }).strict()).max(120).default([]),
  })
  .strict();

export const slotsQuery = z.object({ professionalId: objectId, type: z.enum(PROFESSIONAL_TYPES), date: day });

export const createBookingSchema = z
  .object({
    professionalId: objectId,
    professionalType: z.enum(PROFESSIONAL_TYPES),
    startAt: z.coerce.date(),
    mode: z.enum(BOOKING_MODES),
    memberNote: z.string().trim().max(1000).optional(),
  })
  .strict();

export const bookingListQuery = z.object({
  ...paginationQuery,
  as: z.enum(['member', 'professional']).default('member'),
  status: z
    .union([z.enum(BOOKING_STATUS), z.string()])
    .optional()
    .transform((v) => (v ? v.split(',').filter((s) => BOOKING_STATUS.includes(s)) : undefined)),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  upcoming: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const updateBookingSchema = z
  .object({
    action: z.enum(['confirm', 'reject', 'complete', 'no_show', 'propose_reschedule', 'accept_reschedule', 'decline_reschedule', 'update_details']),
    startAt: z.coerce.date().optional(),
    reason: z.string().trim().max(500).optional(),
    meetingLink: z.string().trim().url().max(500).optional(),
    location: z.string().trim().max(300).optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine((d) => d.action !== 'propose_reschedule' || d.startAt, { message: 'A new time is required', path: ['startAt'] });

export const cancelBookingSchema = z.object({ reason: z.string().trim().max(500).optional() }).strict();
