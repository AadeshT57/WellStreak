import mongoose from 'mongoose';
import { BodyMeasurement, Exercise, FitnessGoal, NutritionLog, UserProfile, Workout, WorkoutPlan } from '../models/index.js';
import { buildSort, escapeRegex, paginate } from '../utils/pagination.js';
import { addDays, startOfUtcDay } from '../utils/time.js';
import { ApiError } from '../utils/ApiError.js';

export { recommendForUser } from './recommendation.service.js';

const oid = (id) => new mongoose.Types.ObjectId(String(id));

/** Drops null/undefined values so optional fields are simply absent on create. */
export function compact(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined));
}

/** Splits a partial update into $set / $unset so `null` clears a field. */
function toUpdate(body) {
  const $set = {};
  const $unset = {};
  for (const [k, v] of Object.entries(body)) {
    if (v === null) $unset[k] = '';
    else if (v !== undefined) $set[k] = v;
  }
  return { $set, $unset };
}

function dateRange(field, { from, to }) {
  if (!from && !to) return {};
  const range = {};
  if (from) range.$gte = from;
  if (to) range.$lte = to;
  return { [field]: range };
}

async function findOwned(Model, userId, id, label) {
  const doc = await Model.findOne({ _id: id, user: userId });
  if (!doc) throw ApiError.notFound(`${label} not found`);
  return doc;
}

/* ============================ Goals ============================ */
export function listGoals(userId, { page, limit, status }) {
  const filter = { user: userId, ...(status ? { status } : {}) };
  return paginate(FitnessGoal, filter, { page, limit, sort: { status: 1, createdAt: -1 } });
}

export async function createGoal(userId, body) {
  const data = compact(body);
  if (data.currentValue == null && data.startValue != null) data.currentValue = data.startValue;
  const goal = await FitnessGoal.create({ ...data, user: userId, progress: data.currentValue != null ? [{ value: data.currentValue }] : [] });
  if (data.type) await UserProfile.updateOne({ user: userId }, { $set: { fitnessGoal: data.type } });
  return goal;
}

export async function updateGoal(userId, id, body) {
  const goal = await findOwned(FitnessGoal, userId, id, 'Goal');
  const { progressNote, status, ...fields } = body;
  const previousValue = goal.currentValue;
  for (const [k, v] of Object.entries(fields)) goal.set(k, v === null ? undefined : v);
  if (fields.currentValue != null && fields.currentValue !== previousValue) {
    goal.progress.push({ value: fields.currentValue, note: progressNote });
  }
  if (status && status !== goal.status) {
    goal.status = status;
    goal.completedAt = status === 'completed' ? new Date() : undefined;
  }
  await goal.save();
  return goal;
}

export async function deleteGoal(userId, id) {
  const res = await FitnessGoal.deleteOne({ _id: id, user: userId });
  if (!res.deletedCount) throw ApiError.notFound('Goal not found');
}

/** Weekly number update. A body-weight goal also records a weigh-in. */
export async function checkInGoal(userId, id, { value, note }) {
  const goal = await findOwned(FitnessGoal, userId, id, 'Goal');
  if (goal.status !== 'active') throw ApiError.badRequest('Only an active goal can be checked in');
  goal.currentValue = value;
  goal.progress.push({ value, note, at: new Date() });
  await goal.save();
  if (goal.unit === 'kg' && ['weight_loss', 'muscle_gain'].includes(goal.type)) {
    await BodyMeasurement.create({ user: userId, date: new Date(), weightKg: value });
    await syncCurrentWeight(userId);
  }
  return goal;
}

/* ============================ Exercises ============================ */
export function listExercises(userId, { page, limit, q, category }) {
  const filter = { $or: [{ isSystem: true }, { createdBy: userId }] };
  if (category) filter.category = category;
  if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
  return paginate(Exercise, filter, { page, limit, sort: { name: 1 } });
}

export function createExercise(userId, body) {
  return Exercise.create({ ...compact(body), createdBy: userId, isSystem: false });
}

export async function deleteExercise(userId, id) {
  const res = await Exercise.deleteOne({ _id: id, createdBy: userId, isSystem: false });
  if (!res.deletedCount) throw ApiError.notFound('Exercise not found');
}

/* ============================ Workouts ============================ */
export function listWorkouts(userId, query) {
  const filter = { user: userId, ...dateRange('date', query), ...(query.category ? { category: query.category } : {}) };
  return paginate(Workout, filter, { page: query.page, limit: query.limit, sort: buildSort(query.sort, ['date', 'durationMinutes'], { date: -1, _id: -1 }) });
}

export async function getWorkout(userId, id) {
  return findOwned(Workout, userId, id, 'Workout');
}

async function assertPlanBelongsToUser(userId, planId) {
  if (!planId) return;
  const ok = await WorkoutPlan.exists({ _id: planId, assignedTo: userId });
  if (!ok) throw ApiError.badRequest('Workout plan not found', [{ field: 'workoutPlan', message: 'Unknown plan' }]);
}

export async function createWorkout(userId, body) {
  await assertPlanBelongsToUser(userId, body.workoutPlan);
  return Workout.create({ ...compact(body), user: userId });
}

export async function updateWorkout(userId, id, body) {
  await assertPlanBelongsToUser(userId, body.workoutPlan);
  const { $set, $unset } = toUpdate(body);
  const doc = await Workout.findOneAndUpdate({ _id: id, user: userId }, { $set, $unset }, { new: true, runValidators: true });
  if (!doc) throw ApiError.notFound('Workout not found');
  return doc;
}

export async function deleteWorkout(userId, id) {
  const res = await Workout.deleteOne({ _id: id, user: userId });
  if (!res.deletedCount) throw ApiError.notFound('Workout not found');
}

/* ============================ Measurements ============================ */
export function listMeasurements(userId, query) {
  const filter = { user: userId, ...dateRange('date', query) };
  return paginate(BodyMeasurement, filter, { page: query.page, limit: query.limit, sort: { date: -1, _id: -1 } });
}

async function syncCurrentWeight(userId) {
  const latest = await BodyMeasurement.findOne({ user: userId, weightKg: { $ne: null } }).sort({ date: -1, _id: -1 }).lean();
  if (latest?.weightKg) await UserProfile.updateOne({ user: userId }, { $set: { currentWeightKg: latest.weightKg } });
}

export async function createMeasurement(userId, body) {
  const doc = await BodyMeasurement.create({ ...compact(body), user: userId });
  if (body.weightKg != null) await syncCurrentWeight(userId);
  return doc;
}

export async function updateMeasurement(userId, id, body) {
  const { $set, $unset } = toUpdate(body);
  const doc = await BodyMeasurement.findOneAndUpdate({ _id: id, user: userId }, { $set, $unset }, { new: true, runValidators: true });
  if (!doc) throw ApiError.notFound('Measurement not found');
  await syncCurrentWeight(userId);
  return doc;
}

export async function deleteMeasurement(userId, id) {
  const res = await BodyMeasurement.deleteOne({ _id: id, user: userId });
  if (!res.deletedCount) throw ApiError.notFound('Measurement not found');
  await syncCurrentWeight(userId);
}

/* ============================ Nutrition ============================ */
export function listNutritionLogs(userId, query) {
  const filter = { user: userId, ...dateRange('date', query), ...(query.category ? { mealCategory: query.category } : {}) };
  return paginate(NutritionLog, filter, { page: query.page, limit: query.limit, sort: { date: -1, _id: -1 } });
}

export function createNutritionLog(userId, body) {
  return NutritionLog.create({ ...compact(body), user: userId });
}

export async function updateNutritionLog(userId, id, body) {
  const doc = await findOwned(NutritionLog, userId, id, 'Meal log');
  for (const [k, v] of Object.entries(body)) doc.set(k, v === null ? undefined : v);
  await doc.save();
  return doc;
}

export async function deleteNutritionLog(userId, id) {
  const res = await NutritionLog.deleteOne({ _id: id, user: userId });
  if (!res.deletedCount) throw ApiError.notFound('Meal log not found');
}

export async function nutritionDailySummary(userId, { from, to }) {
  const end = to || new Date();
  const start = from || addDays(startOfUtcDay(end), -13);
  return NutritionLog.aggregate([
    { $match: { user: oid(userId), date: { $gte: start, $lte: end } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
        calories: { $sum: '$totals.calories' },
        proteinG: { $sum: '$totals.proteinG' },
        carbsG: { $sum: '$totals.carbsG' },
        fatsG: { $sum: '$totals.fatsG' },
        meals: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, date: '$_id', calories: 1, proteinG: 1, carbsG: 1, fatsG: 1, meals: 1 } },
  ]);
}

/* ============================ Stats & activity ============================ */
export async function workoutStats(userId, { weeks = 8 }) {
  const since = addDays(startOfUtcDay(), -(weeks * 7 - 1));
  const [weekly, byCategory] = await Promise.all([
    Workout.aggregate([
      { $match: { user: oid(userId), date: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: '%G-W%V', date: '$date' } },
          workouts: { $sum: 1 },
          minutes: { $sum: { $ifNull: ['$durationMinutes', 0] } },
          volumeKg: {
            $sum: {
              $reduce: {
                input: '$exercises',
                initialValue: 0,
                in: {
                  $add: [
                    '$$value',
                    { $sum: { $map: { input: '$$this.sets', as: 's', in: { $multiply: [{ $ifNull: ['$$s.reps', 0] }, { $ifNull: ['$$s.weightKg', 0] }] } } } },
                  ],
                },
              },
            },
          },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, week: '$_id', workouts: 1, minutes: 1, volumeKg: 1 } },
    ]),
    Workout.aggregate([
      { $match: { user: oid(userId), date: { $gte: since } } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $project: { _id: 0, category: '$_id', count: 1 } },
      { $sort: { count: -1 } },
    ]),
  ]);
  return { weekly, byCategory };
}

export async function measurementSeries(userId, { from, to }) {
  return BodyMeasurement.find({ user: userId, ...dateRange('date', { from, to }) })
    .sort({ date: 1 })
    .limit(365)
    .select('date weightKg bodyFatPct waistCm chestCm hipCm armCm thighCm')
    .lean();
}

export async function weeklySummary(userId) {
  const since = addDays(new Date(), -7);
  const [agg] = await Workout.aggregate([
    { $match: { user: oid(userId), date: { $gte: since } } },
    { $group: { _id: null, workouts: { $sum: 1 }, minutes: { $sum: { $ifNull: ['$durationMinutes', 0] } }, calories: { $sum: { $ifNull: ['$caloriesBurned', 0] } } } },
  ]);
  return { workouts: agg?.workouts || 0, minutes: agg?.minutes || 0, caloriesBurned: agg?.calories || 0 };
}
