import { z } from 'zod';
import { PAYMENT_METHODS, PAYMENT_STATUS, PLAN_TYPES } from '../constants/index.js';
import { objectId } from '../middleware/validate.js';
import { paginationQuery } from '../utils/pagination.js';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');
const tags = z.array(z.string().trim().min(1).max(60)).max(40);

const operatingHours = z
  .array(
    z
      .object({ day: z.number().int().min(0).max(6), open: time.optional(), close: time.optional(), closed: z.boolean().default(false) })
      .strict()
      .refine((h) => h.closed || (h.open && h.close), { message: 'Open and close times are required unless closed' }),
  )
  .max(7);

const gymBase = {
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(3000).optional(),
  address: z
    .object({
      line1: z.string().trim().min(3).max(200),
      line2: z.string().trim().max(200).optional(),
      city: z.string().trim().min(2).max(80),
      state: z.string().trim().min(2).max(80),
      postalCode: z.string().trim().min(3).max(12),
      country: z.string().trim().max(80).optional(),
    })
    .strict(),
  coordinates: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict().optional(),
  timezone: z.string().max(64).optional(),
  contactPhone: z.string().trim().regex(/^[+\d][\d\s-]{6,19}$/, 'Enter a valid phone number'),
  email: z.string().trim().toLowerCase().email(),
  operatingHours: operatingHours.default([]),
  facilities: tags.default([]),
  workoutCategories: tags.default([]),
};

export const createGymSchema = z.object(gymBase).strict();
export const updateGymSchema = z
  .object(Object.fromEntries(Object.entries(gymBase).map(([k, s]) => [k, s.optional()])))
  .strict();
export const resubmitSchema = z.object({ response: z.string().trim().min(5).max(2000) }).strict();

export const gymListQuery = z.object({
  ...paginationQuery,
  q: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  facilities: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (v ? (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean).slice(0, 10) : undefined)),
  planType: z.enum(Object.keys(PLAN_TYPES)).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(1).max(200).default(15),
});

const planBase = {
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  planType: z.enum(Object.keys(PLAN_TYPES)),
  durationDays: z.coerce.number().int().min(1).max(1825).optional(),
  price: z.coerce.number().min(0).max(10_000_000),
  currency: z.string().length(3).toUpperCase().optional(),
  benefits: tags.default([]),
  facilitiesIncluded: tags.default([]),
  terms: z.string().trim().max(3000).optional(),
  isActive: z.boolean().default(true),
};
export const createPlanSchema = z
  .object(planBase)
  .strict()
  .refine((p) => p.planType !== 'custom' || p.durationDays, { message: 'Custom plans need a duration in days', path: ['durationDays'] });
export const updatePlanSchema = z
  .object(Object.fromEntries(Object.entries(planBase).map(([k, s]) => [k, s instanceof z.ZodDefault ? s.removeDefault().optional() : s.optional()])))
  .strict();
export const planParams = z.object({ id: objectId, planId: objectId });

export const membershipRequestSchema = z
  .object({ planId: objectId.optional(), message: z.string().trim().max(500).optional() })
  .strict();
export const createMembershipSchema = membershipRequestSchema.extend({ gymId: objectId }).strict();

export const membershipStatusSchema = z
  .object({
    action: z.enum(['approve', 'reject', 'cancel', 'suspend', 'reactivate']),
    planId: objectId.optional(),
    startDate: z.coerce.date().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const paymentSchema = z
  .object({
    amount: z.coerce.number().min(0).max(10_000_000),
    method: z.enum(PAYMENT_METHODS),
    status: z.enum(PAYMENT_STATUS).default('paid'),
    reference: z.string().trim().max(120).optional(),
    paidAt: z.coerce.date().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export const paymentUpdateSchema = z.object({ status: z.enum(PAYMENT_STATUS), note: z.string().trim().max(500).optional() }).strict();
export const paymentParams = z.object({ id: objectId, paymentId: objectId });

export const renewSchema = z
  .object({ planId: objectId.optional(), payment: paymentSchema.optional(), note: z.string().trim().max(500).optional() })
  .strict();

export const gymMembersQuery = z.object({
  ...paginationQuery,
  status: z.string().max(20).optional(),
  q: z.string().trim().max(80).optional(),
  expiringInDays: z.coerce.number().int().min(1).max(90).optional(),
});

export const inviteProfessionalSchema = z
  .object({ email: z.string().trim().toLowerCase().email(), professionalType: z.enum(['trainer', 'nutritionist']), message: z.string().trim().max(500).optional() })
  .strict();
export const gymConnectionParams = z.object({ id: objectId, connectionId: objectId });

export const checkInSchema = z.object({ gymId: objectId, token: z.string().trim().min(10).max(300) }).strict();
export const checkOutSchema = z.object({ gymId: objectId, token: z.string().trim().min(10).max(300).optional(), attendanceId: objectId.optional() }).strict();
export const memberCheckOutSchema = z.object({ membershipId: objectId }).strict();
export const autoCheckoutSchema = z.object({ hours: z.union([z.literal(6), z.literal(12), z.literal(24)]) }).strict();
export const attendanceQuery = z.object({
  ...paginationQuery,
  gymId: objectId.optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  open: z.enum(['1', 'true']).optional(),
});
