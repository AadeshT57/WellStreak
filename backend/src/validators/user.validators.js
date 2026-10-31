import { z } from 'zod';
import {
  ACTIVITY_LEVELS,
  DIETARY_PREFERENCES,
  EXPERIENCE_LEVELS,
  GENDERS,
  GOAL_TYPES,
  NOTIFICATION_CATEGORIES,
  WORKOUT_CATEGORIES,
} from '../constants/index.js';

const nullable = (schema) => schema.nullable().optional();

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    profile: z
      .object({
        dateOfBirth: nullable(
          z.coerce
            .date()
            .refine((d) => d < new Date() && d > new Date('1900-01-01'), 'Enter a valid date of birth'),
        ),
        gender: nullable(z.enum(GENDERS)),
        heightCm: nullable(z.coerce.number().min(50).max(272)),
        currentWeightKg: nullable(z.coerce.number().min(20).max(400)),
        targetWeightKg: nullable(z.coerce.number().min(20).max(400)),
        fitnessGoal: nullable(z.enum(GOAL_TYPES)),
        activityLevel: nullable(z.enum(ACTIVITY_LEVELS)),
        preferredWorkoutTypes: z.array(z.enum(WORKOUT_CATEGORIES)).max(10).optional(),
        dietaryPreference: nullable(z.enum(DIETARY_PREFERENCES)),
        experienceLevel: nullable(z.enum(EXPERIENCE_LEVELS)),
        city: nullable(z.string().trim().max(80)),
        state: nullable(z.string().trim().max(80)),
        timezone: z.string().max(64).optional(),
        onboardingCompleted: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const channel = z.object(Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c, z.boolean().optional()]))).strict();
export const notificationPrefsSchema = z.object({ email: channel.optional(), inApp: channel.optional() }).strict();

export const addRoleSchema = z.object({ role: z.enum(['trainer', 'nutritionist']) }).strict();

export const confirmPasswordSchema = z
  .object({ password: z.string().max(128).optional(), confirmation: z.string().max(20).optional() })
  .strict()
  .refine((d) => d.password || d.confirmation, { message: 'Password is required', path: ['password'] });
