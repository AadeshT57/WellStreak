import { z } from 'zod';
import { DIETARY_PREFERENCES, GOAL_STATUS, GOAL_TYPES, MEAL_CATEGORIES, WORKOUT_CATEGORIES } from '../constants/index.js';
import { objectId } from '../middleware/validate.js';
import { paginationQuery } from '../utils/pagination.js';

const date = z.coerce.date({ invalid_type_error: 'Enter a valid date' });
const num = (min, max) => z.coerce.number().min(min).max(max);
const opt = (s) => s.optional().nullable();

export const listQuery = z.object({
  ...paginationQuery,
  from: date.optional(),
  to: date.optional(),
  category: z.string().max(40).optional(),
  status: z.string().max(40).optional(),
  sort: z.string().max(40).optional(),
});

/* Goals */
export const goalSchema = z
  .object({
    type: z.enum(GOAL_TYPES),
    title: z.string().trim().min(2).max(120),
    description: opt(z.string().trim().max(1000)),
    unit: opt(z.string().trim().max(20)),
    startValue: opt(num(-100000, 100000)),
    currentValue: opt(num(-100000, 100000)),
    targetValue: opt(num(-100000, 100000)),
    targetDate: opt(date),
  })
  .strict();
export const recommendationQuery = z.object({
  goalId: objectId.optional(),
  workoutType: z.enum(WORKOUT_CATEGORIES).optional(),
  diet: z.enum(DIETARY_PREFERENCES).optional(),
});

export const goalUpdateSchema = goalSchema
  .partial()
  .extend({
    status: z.enum(GOAL_STATUS).optional(),
    progressNote: z.string().trim().max(300).optional(),
  })
  .strict();

/* Exercises */
export const exerciseSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    category: z.enum(WORKOUT_CATEGORIES),
    muscleGroups: z.array(z.string().trim().max(40)).max(10).default([]),
    equipment: opt(z.string().trim().max(80)),
    instructions: opt(z.string().trim().max(2000)),
  })
  .strict();
export const exerciseQuery = z.object({
  ...paginationQuery,
  limit: z.coerce.number().int().min(1).max(200).default(100),
  q: z.string().trim().max(60).optional(),
  category: z.enum(WORKOUT_CATEGORIES).optional(),
});

/* Workouts */
const setSchema = z
  .object({
    reps: opt(num(0, 1000)),
    weightKg: opt(num(0, 1000)),
    durationSeconds: opt(num(0, 86400)),
    distanceKm: opt(num(0, 1000)),
  })
  .strict();
const workoutExerciseSchema = z
  .object({
    exercise: opt(objectId),
    name: z.string().trim().min(1).max(120),
    sets: z.array(setSchema).max(50).default([]),
    notes: opt(z.string().trim().max(500)),
  })
  .strict();
export const workoutSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    category: z.enum(WORKOUT_CATEGORIES),
    date,
    durationMinutes: opt(num(0, 1440)),
    caloriesBurned: opt(num(0, 10000)),
    exercises: z.array(workoutExerciseSchema).max(40).default([]),
    notes: opt(z.string().trim().max(2000)),
    workoutPlan: opt(objectId),
  })
  .strict();
export const workoutUpdateSchema = workoutSchema.partial().strict();

/* Measurements */
export const measurementSchema = z
  .object({
    date,
    weightKg: opt(num(20, 400)),
    bodyFatPct: opt(num(1, 75)),
    waistCm: opt(num(20, 300)),
    chestCm: opt(num(20, 300)),
    hipCm: opt(num(20, 300)),
    armCm: opt(num(5, 100)),
    thighCm: opt(num(10, 150)),
    notes: opt(z.string().trim().max(500)),
  })
  .strict()
  .refine((m) => ['weightKg', 'bodyFatPct', 'waistCm', 'chestCm', 'hipCm', 'armCm', 'thighCm'].some((k) => m[k] != null), {
    message: 'Record at least one measurement',
    path: ['weightKg'],
  });
export const measurementUpdateSchema = z
  .object({
    date: date.optional(),
    weightKg: opt(num(20, 400)),
    bodyFatPct: opt(num(1, 75)),
    waistCm: opt(num(20, 300)),
    chestCm: opt(num(20, 300)),
    hipCm: opt(num(20, 300)),
    armCm: opt(num(5, 100)),
    thighCm: opt(num(10, 150)),
    notes: opt(z.string().trim().max(500)),
  })
  .strict();

/* Nutrition */
export const foodItemSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    quantity: opt(num(0, 100000)),
    unit: opt(z.string().trim().max(20)),
    calories: opt(num(0, 20000)),
    proteinG: opt(num(0, 2000)),
    carbsG: opt(num(0, 2000)),
    fatsG: opt(num(0, 2000)),
  })
  .strict();
export const nutritionLogSchema = z
  .object({
    date,
    mealCategory: z.enum(MEAL_CATEGORIES),
    items: z.array(foodItemSchema).min(1, 'Add at least one food item').max(50),
    notes: opt(z.string().trim().max(1000)),
  })
  .strict();
export const nutritionLogUpdateSchema = nutritionLogSchema.partial().strict();

export const statsQuery = z.object({ weeks: z.coerce.number().int().min(1).max(52).default(8) });
export const activityQuery = z.object({ before: date.optional(), limit: z.coerce.number().int().min(1).max(50).default(20) });

export const waterSchema = z.object({ glasses: z.coerce.number().int().min(0).max(40) }).strict();
export const historyQuery = z.object({ name: z.string().trim().min(2).max(120) });
export const checkInSchema = z.object({ value: num(-100000, 100000), note: z.string().trim().max(300).optional() }).strict();
export const routineSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    category: z.enum(WORKOUT_CATEGORIES),
    exercises: z.array(workoutExerciseSchema).max(40).default([]),
  })
  .strict();
export const routineUpdateSchema = routineSchema.partial().strict();
export const bookmarkSchema = z.object({ kind: z.enum(['gym', 'trainer', 'nutritionist']), target: objectId }).strict();
export const favoriteSchema = foodItemSchema;
