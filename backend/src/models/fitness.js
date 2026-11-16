import mongoose from 'mongoose';
import { GOAL_STATUS, GOAL_TYPES, MEAL_CATEGORIES, WORKOUT_CATEGORIES } from '../constants/index.js';
import { cleanJson } from './shared.js';

const { Schema } = mongoose;

/* ---------------- FitnessGoal ---------------- */
const fitnessGoalSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: GOAL_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000 },
    unit: { type: String, trim: true, maxlength: 20 },
    startValue: Number,
    currentValue: Number,
    targetValue: Number,
    targetDate: Date,
    status: { type: String, enum: GOAL_STATUS, default: 'active' },
    completedAt: Date,
    progress: {
      type: [new Schema({ value: Number, note: { type: String, maxlength: 300 }, at: { type: Date, default: Date.now } }, { _id: false })],
      default: [],
    },
  },
  { timestamps: true },
);
fitnessGoalSchema.index({ user: 1, status: 1, createdAt: -1 });
cleanJson(fitnessGoalSchema);

/* ---------------- Exercise (library) ---------------- */
const exerciseSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, enum: WORKOUT_CATEGORIES, required: true },
    muscleGroups: { type: [String], default: [] },
    equipment: { type: String, trim: true, maxlength: 80 },
    instructions: { type: String, trim: true, maxlength: 2000 },
    // null createdBy => shared system exercise; otherwise private to its creator.
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true },
);
exerciseSchema.index({ isSystem: 1, category: 1, name: 1 });
exerciseSchema.index({ createdBy: 1, name: 1 });
exerciseSchema.index({ name: 'text' });
cleanJson(exerciseSchema);

/* ---------------- Workout (log) ---------------- */
const setSchema = new Schema(
  {
    reps: { type: Number, min: 0, max: 1000 },
    weightKg: { type: Number, min: 0, max: 1000 },
    durationSeconds: { type: Number, min: 0, max: 86400 },
    distanceKm: { type: Number, min: 0, max: 1000 },
  },
  { _id: false },
);
const workoutExerciseSchema = new Schema(
  {
    exercise: { type: Schema.Types.ObjectId, ref: 'Exercise' },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    sets: { type: [setSchema], default: [] },
    notes: { type: String, maxlength: 500 },
  },
  { _id: false },
);
const workoutSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, enum: WORKOUT_CATEGORIES, required: true },
    date: { type: Date, required: true },
    durationMinutes: { type: Number, min: 0, max: 1440 },
    caloriesBurned: { type: Number, min: 0, max: 10000 },
    exercises: { type: [workoutExerciseSchema], default: [] },
    notes: { type: String, maxlength: 2000 },
    workoutPlan: { type: Schema.Types.ObjectId, ref: 'WorkoutPlan' },
  },
  { timestamps: true },
);
workoutSchema.index({ user: 1, date: -1 });
workoutSchema.index({ user: 1, category: 1, date: -1 });
cleanJson(workoutSchema);

/* ---------------- WorkoutPlan (template or assigned copy) ---------------- */
const planExerciseSchema = new Schema(
  {
    exercise: { type: Schema.Types.ObjectId, ref: 'Exercise' },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    day: { type: Number, min: 1, max: 7, default: 1 },
    sets: { type: Number, min: 1, max: 50 },
    reps: { type: String, trim: true, maxlength: 30 },
    restSeconds: { type: Number, min: 0, max: 1800 },
    instructions: { type: String, maxlength: 1000 },
  },
  { _id: false },
);
const workoutPlanSchema = new Schema(
  {
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, maxlength: 2000 },
    durationWeeks: { type: Number, min: 1, max: 52, required: true },
    frequencyPerWeek: { type: Number, min: 1, max: 7, required: true },
    exercises: { type: [planExerciseSchema], default: [] },
    notes: { type: String, maxlength: 2000 },
    isTemplate: { type: Boolean, default: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    sourceTemplate: { type: Schema.Types.ObjectId, ref: 'WorkoutPlan' },
    startDate: Date,
    status: { type: String, enum: ['active', 'completed', 'archived'], default: 'active' },
    completions: {
      type: [
        new Schema(
          {
            date: { type: Date, default: Date.now },
            day: Number,
            workout: { type: Schema.Types.ObjectId, ref: 'Workout' },
            note: { type: String, maxlength: 500 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  { timestamps: true },
);
workoutPlanSchema.index({ createdBy: 1, isTemplate: 1, createdAt: -1 });
workoutPlanSchema.index({ assignedTo: 1, status: 1 });
cleanJson(workoutPlanSchema);

/* ---------------- BodyMeasurement ---------------- */
const bodyMeasurementSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: Date, required: true },
    weightKg: { type: Number, min: 20, max: 400 },
    bodyFatPct: { type: Number, min: 1, max: 75 },
    waistCm: { type: Number, min: 20, max: 300 },
    chestCm: { type: Number, min: 20, max: 300 },
    hipCm: { type: Number, min: 20, max: 300 },
    armCm: { type: Number, min: 5, max: 100 },
    thighCm: { type: Number, min: 10, max: 150 },
    notes: { type: String, maxlength: 500 },
  },
  { timestamps: true },
);
bodyMeasurementSchema.index({ user: 1, date: -1 });
cleanJson(bodyMeasurementSchema);

/* ---------------- NutritionLog ---------------- */
const foodItemSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    quantity: { type: Number, min: 0, max: 100000 },
    unit: { type: String, trim: true, maxlength: 20 },
    calories: { type: Number, min: 0, max: 20000 },
    proteinG: { type: Number, min: 0, max: 2000 },
    carbsG: { type: Number, min: 0, max: 2000 },
    fatsG: { type: Number, min: 0, max: 2000 },
  },
  { _id: false },
);
const nutritionLogSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: Date, required: true },
    mealCategory: { type: String, enum: MEAL_CATEGORIES, required: true },
    items: { type: [foodItemSchema], validate: [(v) => v.length > 0, 'At least one food item is required'] },
    notes: { type: String, maxlength: 1000 },
    totals: { calories: Number, proteinG: Number, carbsG: Number, fatsG: Number },
  },
  { timestamps: true },
);
nutritionLogSchema.index({ user: 1, date: -1 });
nutritionLogSchema.pre('save', function computeTotals(next) {
  const sum = (k) => Math.round(this.items.reduce((s, i) => s + (i[k] || 0), 0) * 10) / 10;
  this.totals = { calories: sum('calories'), proteinG: sum('proteinG'), carbsG: sum('carbsG'), fatsG: sum('fatsG') };
  next();
});
cleanJson(nutritionLogSchema);

/* ---------------- MealPlan ---------------- */
const mealSchema = new Schema(
  {
    category: { type: String, enum: MEAL_CATEGORIES, required: true },
    items: { type: [foodItemSchema], default: [] },
    instructions: { type: String, maxlength: 1000 },
  },
  { _id: false },
);
const mealPlanSchema = new Schema(
  {
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, maxlength: 2000 },
    durationDays: { type: Number, min: 1, max: 365, required: true },
    meals: { type: [mealSchema], default: [] },
    instructions: { type: String, maxlength: 2000 },
    dietaryNotes: { type: String, maxlength: 2000 },
    isTemplate: { type: Boolean, default: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    sourceTemplate: { type: Schema.Types.ObjectId, ref: 'MealPlan' },
    startDate: Date,
    status: { type: String, enum: ['active', 'completed', 'archived'], default: 'active' },
  },
  { timestamps: true },
);
mealPlanSchema.index({ createdBy: 1, isTemplate: 1, createdAt: -1 });
mealPlanSchema.index({ assignedTo: 1, status: 1 });
cleanJson(mealPlanSchema);

/* ---------------- Water (one row per calendar day) ---------------- */
const waterDaySchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: Date, required: true },
    glasses: { type: Number, min: 0, max: 40, default: 0 },
  },
  { timestamps: true },
);
waterDaySchema.index({ user: 1, date: 1 }, { unique: true });
cleanJson(waterDaySchema);

/* ---------------- Member workout routine ---------------- */
const routineSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, enum: WORKOUT_CATEGORIES, required: true },
    exercises: { type: [workoutExerciseSchema], default: [] },
  },
  { timestamps: true },
);
routineSchema.index({ user: 1, createdAt: -1 });
cleanJson(routineSchema);

/* ---------------- Saved gyms and coaches ---------------- */
const bookmarkSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: ['gym', 'trainer', 'nutritionist'], required: true },
    target: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: true },
);
bookmarkSchema.index({ user: 1, kind: 1, target: 1 }, { unique: true });
cleanJson(bookmarkSchema);

/* ---------------- Favourite foods ---------------- */
const foodFavoriteSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    quantity: { type: Number, min: 0, max: 100000 },
    unit: { type: String, trim: true, maxlength: 20 },
    calories: { type: Number, min: 0, max: 20000 },
    proteinG: { type: Number, min: 0, max: 2000 },
    carbsG: { type: Number, min: 0, max: 2000 },
    fatsG: { type: Number, min: 0, max: 2000 },
  },
  { timestamps: true },
);
foodFavoriteSchema.index({ user: 1, name: 1 }, { unique: true });
cleanJson(foodFavoriteSchema);

export const FitnessGoal = mongoose.models.FitnessGoal || mongoose.model('FitnessGoal', fitnessGoalSchema);
export const Exercise = mongoose.models.Exercise || mongoose.model('Exercise', exerciseSchema);
export const Workout = mongoose.models.Workout || mongoose.model('Workout', workoutSchema);
export const WorkoutPlan = mongoose.models.WorkoutPlan || mongoose.model('WorkoutPlan', workoutPlanSchema);
export const BodyMeasurement = mongoose.models.BodyMeasurement || mongoose.model('BodyMeasurement', bodyMeasurementSchema);
export const NutritionLog = mongoose.models.NutritionLog || mongoose.model('NutritionLog', nutritionLogSchema);
export const MealPlan = mongoose.models.MealPlan || mongoose.model('MealPlan', mealPlanSchema);
export const WaterDay = mongoose.models.WaterDay || mongoose.model('WaterDay', waterDaySchema);
export const WorkoutRoutine = mongoose.models.WorkoutRoutine || mongoose.model('WorkoutRoutine', routineSchema);
export const Bookmark = mongoose.models.Bookmark || mongoose.model('Bookmark', bookmarkSchema);
export const FoodFavorite = mongoose.models.FoodFavorite || mongoose.model('FoodFavorite', foodFavoriteSchema);
