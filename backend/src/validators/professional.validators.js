import { z } from 'zod';
import { MEAL_CATEGORIES } from '../constants/index.js';
import { objectId } from '../middleware/validate.js';
import { paginationQuery } from '../utils/pagination.js';
import { foodItemSchema } from './fitness.validators.js';

const tags = (max = 20) => z.array(z.string().trim().min(1).max(80)).max(max);

export const professionalProfileSchema = z
  .object({
    headline: z.string().trim().max(140).optional(),
    bio: z.string().trim().max(3000).optional(),
    qualifications: tags().optional(),
    certifications: z
      .array(z.object({ name: z.string().trim().min(1).max(150), issuer: z.string().trim().max(150).optional(), year: z.coerce.number().int().min(1950).max(2100).optional() }).strict())
      .max(20)
      .optional(),
    specializations: tags().optional(),
    experienceYears: z.coerce.number().int().min(0).max(60).optional(),
    languages: tags(10).optional(),
    fee: z.coerce.number().min(0).max(1_000_000).optional(),
    currency: z.string().length(3).toUpperCase().optional(),
    city: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).optional(),
    offersOnline: z.boolean().optional(),
    offersInPerson: z.boolean().optional(),
  })
  .strict();

export const verificationSubmitSchema = z.object({ note: z.string().trim().max(2000).optional() }).strict();

export const professionalListQuery = z.object({
  ...paginationQuery,
  q: z.string().trim().max(80).optional(),
  specialization: z.string().trim().max(80).optional(),
  minExperience: z.coerce.number().int().min(0).max(60).optional(),
  city: z.string().trim().max(80).optional(),
  maxFee: z.coerce.number().min(0).optional(),
  mode: z.enum(['online', 'in_person']).optional(),
  gymId: objectId.optional(),
  sort: z.enum(['experience', 'fee', 'name']).optional(),
});

export const clientParams = z.object({ id: objectId });
export const clientResourceParams = z.object({ id: objectId, resource: z.enum(['workouts', 'measurements', 'nutrition-logs', 'goals', 'plans']) });
export const clientDataQuery = z.object({ ...paginationQuery, from: z.coerce.date().optional(), to: z.coerce.date().optional() });

/* Workout plans */
const planExercise = z
  .object({
    exercise: objectId.optional(),
    name: z.string().trim().min(1).max(120),
    day: z.coerce.number().int().min(1).max(7).default(1),
    sets: z.coerce.number().int().min(1).max(50).optional(),
    reps: z.string().trim().max(30).optional(),
    restSeconds: z.coerce.number().int().min(0).max(1800).optional(),
    instructions: z.string().trim().max(1000).optional(),
  })
  .strict();
export const workoutPlanSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).optional(),
    durationWeeks: z.coerce.number().int().min(1).max(52),
    frequencyPerWeek: z.coerce.number().int().min(1).max(7),
    exercises: z.array(planExercise).min(1, 'Add at least one exercise').max(80),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();
export const workoutPlanUpdateSchema = workoutPlanSchema.partial().extend({ status: z.enum(['active', 'completed', 'archived']).optional() }).strict();

/* Meal plans */
const meal = z
  .object({ category: z.enum(MEAL_CATEGORIES), items: z.array(foodItemSchema).min(1).max(30), instructions: z.string().trim().max(1000).optional() })
  .strict();
export const mealPlanSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).optional(),
    durationDays: z.coerce.number().int().min(1).max(365),
    meals: z.array(meal).min(1, 'Add at least one meal').max(20),
    instructions: z.string().trim().max(2000).optional(),
    dietaryNotes: z.string().trim().max(2000).optional(),
  })
  .strict();
export const mealPlanUpdateSchema = mealPlanSchema.partial().extend({ status: z.enum(['active', 'completed', 'archived']).optional() }).strict();

export const assignWorkoutPlanSchema = z
  .object({ templateId: objectId.optional(), plan: workoutPlanSchema.optional(), startDate: z.coerce.date().optional() })
  .strict()
  .refine((d) => d.templateId || d.plan, { message: 'Provide a template or a plan', path: ['templateId'] });
export const assignMealPlanSchema = z
  .object({ templateId: objectId.optional(), plan: mealPlanSchema.optional(), startDate: z.coerce.date().optional() })
  .strict()
  .refine((d) => d.templateId || d.plan, { message: 'Provide a template or a plan', path: ['templateId'] });

export const planParams = z.object({ id: objectId });
export const completePlanSchema = z
  .object({ day: z.coerce.number().int().min(1).max(7).optional(), workoutId: objectId.optional(), note: z.string().trim().max(500).optional() })
  .strict();
