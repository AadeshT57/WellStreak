import {
  BodyMeasurement,
  Bookmark,
  Booking,
  FitnessGoal,
  FoodFavorite,
  Gym,
  NutritionLog,
  User,
  UserProfile,
  WaterDay,
  Workout,
  WorkoutRoutine,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/pagination.js';
import { shiftDateKey } from '../utils/streak.js';
import { addDays, dateKeyInZone, dayOfWeek, zonedTimeToUtc } from '../utils/time.js';
import { compact } from './fitness.service.js';

/** One glass is 250 ml. Ten glasses is the 2.5 L target used across the app. */
export const GLASS_ML = 250;
export const WATER_TARGET = 10;

async function zoneOf(userId) {
  const profile = await UserProfile.findOne({ user: userId }).select('timezone').lean();
  return profile?.timezone || 'UTC';
}

function dayRange(key, tz) {
  const start = zonedTimeToUtc(key, '00:00', tz);
  return { start, end: addDays(start, 1) };
}

export async function getWater(userId) {
  const tz = await zoneOf(userId);
  const key = dateKeyInZone(new Date(), tz);
  const row = await WaterDay.findOne({ user: userId, date: dayRange(key, tz).start }).lean();
  const glasses = row?.glasses || 0;
  return { glasses, targetGlasses: WATER_TARGET, ml: glasses * GLASS_ML, targetMl: WATER_TARGET * GLASS_ML, date: key };
}

export async function setWater(userId, glasses) {
  const tz = await zoneOf(userId);
  const key = dateKeyInZone(new Date(), tz);
  const date = dayRange(key, tz).start;
  const row = await WaterDay.findOneAndUpdate({ user: userId, date }, { $set: { glasses } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  return { glasses: row.glasses, targetGlasses: WATER_TARGET, ml: row.glasses * GLASS_ML, targetMl: WATER_TARGET * GLASS_ML, date: key };
}

export function listRoutines(userId) {
  return WorkoutRoutine.find({ user: userId }).sort({ createdAt: -1 }).lean();
}

export function createRoutine(userId, body) {
  return WorkoutRoutine.create({ ...compact(body), user: userId });
}

export async function updateRoutine(userId, id, body) {
  const doc = await WorkoutRoutine.findOneAndUpdate({ _id: id, user: userId }, { $set: compact(body) }, { new: true, runValidators: true });
  if (!doc) throw ApiError.notFound('Routine not found');
  return doc;
}

export async function deleteRoutine(userId, id) {
  const res = await WorkoutRoutine.deleteOne({ _id: id, user: userId });
  if (!res.deletedCount) throw ApiError.notFound('Routine not found');
}

const FOOD_FIELDS = ['name', 'quantity', 'unit', 'calories', 'proteinG', 'carbsG', 'fatsG'];

function foodShape(row) {
  return Object.fromEntries(FOOD_FIELDS.filter((key) => row[key] != null && row[key] !== '').map((key) => [key, row[key]]));
}

export function listFavorites(userId) {
  return FoodFavorite.find({ user: userId }).sort({ name: 1 }).lean();
}

export async function saveFavorite(userId, body) {
  const name = body.name.trim();
  const fields = foodShape({ ...body, name });
  const doc = await FoodFavorite.findOneAndUpdate({ user: userId, name }, { $set: fields }, { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true });
  return doc;
}

export async function deleteFavorite(userId, id) {
  const res = await FoodFavorite.deleteOne({ _id: id, user: userId });
  if (!res.deletedCount) throw ApiError.notFound('Favourite not found');
}

export async function recentFoods(userId) {
  const logs = await NutritionLog.find({ user: userId }).sort({ date: -1 }).limit(40).select('items').lean();
  const seen = new Map();
  for (const log of logs) {
    for (const item of log.items || []) {
      const key = item.name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.set(key, foodShape(item));
      if (seen.size >= 12) return [...seen.values()];
    }
  }
  return [...seen.values()];
}

export async function copyYesterday(userId) {
  const tz = await zoneOf(userId);
  const today = dateKeyInZone(new Date(), tz);
  const yesterday = shiftDateKey(today, -1);
  const source = dayRange(yesterday, tz);
  const logs = await NutritionLog.find({ user: userId, date: { $gte: source.start, $lt: source.end } }).lean();
  if (!logs.length) throw ApiError.badRequest('Nothing was logged yesterday');
  const created = await NutritionLog.create(
    logs.map((log) => ({
      user: userId,
      date: addDays(log.date, 1),
      mealCategory: log.mealCategory,
      items: log.items,
      notes: log.notes,
    })),
  );
  return { copied: created.length };
}

export async function exerciseHistory(userId, name) {
  const needle = name.trim();
  if (needle.length < 2) return { last: null, best: null };
  const workouts = await Workout.find({ user: userId, 'exercises.name': { $regex: `^${escapeRegex(needle)}$`, $options: 'i' } })
    .sort({ date: -1 })
    .limit(40)
    .select('date exercises')
    .lean();
  let last = null;
  let best = null;
  for (const workout of workouts) {
    const exercise = workout.exercises.find((item) => item.name.toLowerCase() === needle.toLowerCase());
    if (!exercise) continue;
    if (!last) last = { date: workout.date, sets: exercise.sets || [] };
    for (const set of exercise.sets || []) {
      if (!set.weightKg) continue;
      const score = set.weightKg * (set.reps || 1);
      const bestScore = best ? best.weightKg * (best.reps || 1) : -1;
      if (score >= bestScore) best = { date: workout.date, weightKg: set.weightKg, reps: set.reps ?? null };
    }
  }
  return { last, best };
}

async function assertBookmarkTarget(kind, target) {
  if (kind === 'gym') {
    const gym = await Gym.exists({ _id: target });
    if (!gym) throw ApiError.notFound('Gym not found');
    return;
  }
  const user = await User.findById(target).select('roles').lean();
  if (!user?.roles?.includes(kind)) throw ApiError.notFound('Professional not found');
}

export async function listBookmarks(userId) {
  const rows = await Bookmark.find({ user: userId }).sort({ createdAt: -1 }).lean();
  const gymIds = rows.filter((row) => row.kind === 'gym').map((row) => row.target);
  const userIds = rows.filter((row) => row.kind !== 'gym').map((row) => row.target);
  const [gyms, users] = await Promise.all([
    Gym.find({ _id: { $in: gymIds } }).select('name address.city').lean(),
    User.find({ _id: { $in: userIds } }).select('name').lean(),
  ]);
  const gymById = new Map(gyms.map((gym) => [String(gym._id), gym]));
  const userById = new Map(users.map((user) => [String(user._id), user]));
  return rows
    .map((row) => {
      if (row.kind === 'gym') {
        const gym = gymById.get(String(row.target));
        if (!gym) return null;
        return { _id: row._id, kind: row.kind, target: row.target, name: gym.name, subtitle: gym.address?.city || 'Gym', to: `/app/discover/gyms/${row.target}` };
      }
      const person = userById.get(String(row.target));
      if (!person) return null;
      const segment = row.kind === 'trainer' ? 'trainers' : 'nutritionists';
      return { _id: row._id, kind: row.kind, target: row.target, name: person.name, subtitle: row.kind === 'trainer' ? 'Trainer' : 'Nutritionist', to: `/app/discover/${segment}/${row.target}` };
    })
    .filter(Boolean);
}

export async function toggleBookmark(userId, { kind, target }) {
  await assertBookmarkTarget(kind, target);
  const existing = await Bookmark.findOne({ user: userId, kind, target });
  if (existing) {
    await existing.deleteOne();
    return { saved: false };
  }
  const doc = await Bookmark.create({ user: userId, kind, target });
  return { saved: true, id: doc._id };
}

function keysOf(rows, tz) {
  return new Set(rows.filter((row) => row.date).map((row) => dateKeyInZone(row.date, tz)));
}

export async function weekBoard(userId, tz) {
  const today = dateKeyInZone(new Date(), tz);
  const startKey = shiftDateKey(today, -6);
  const { start } = dayRange(startKey, tz);
  const { end } = dayRange(today, tz);
  const range = { $gte: start, $lt: end };
  const [workouts, meals, measures, water] = await Promise.all([
    Workout.find({ user: userId, date: range }).select('date').lean(),
    NutritionLog.find({ user: userId, date: range }).select('date').lean(),
    BodyMeasurement.find({ user: userId, date: range }).select('date').lean(),
    WaterDay.find({ user: userId, date: range, glasses: { $gt: 0 } }).select('date').lean(),
  ]);
  const workoutDays = keysOf(workouts, tz);
  const mealDays = keysOf(meals, tz);
  const weighDays = keysOf(measures, tz);
  const waterDays = keysOf(water, tz);
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = shiftDateKey(today, -i);
    days.push({
      date,
      weekday: dayOfWeek(date),
      workout: workoutDays.has(date),
      meal: mealDays.has(date),
      weighIn: weighDays.has(date),
      water: waterDays.has(date),
      today: date === today,
    });
  }
  return days;
}

export async function memberNudges(userId) {
  const tz = await zoneOf(userId);
  const today = dateKeyInZone(new Date(), tz);
  const { memberStreak } = await import('./streak.service.js');
  const [streak, nextBooking, latestWeigh, goals] = await Promise.all([
    memberStreak(userId, tz),
    Booking.findOne({ member: userId, status: { $in: ['requested', 'confirmed', 'reschedule_requested'] }, startAt: { $gte: new Date(), $lte: addDays(new Date(), 1.5) } })
      .sort({ startAt: 1 })
      .populate('professional', 'name')
      .lean(),
    BodyMeasurement.findOne({ user: userId, weightKg: { $ne: null } }).sort({ date: -1 }).select('date').lean(),
    FitnessGoal.find({ user: userId, status: 'active', targetValue: { $ne: null } }).select('title progress createdAt').lean(),
  ]);

  const nudges = [];
  if (streak.atRisk) {
    nudges.push({ id: 'streak', title: 'Keep your streak today', body: `Log a workout, a meal, water or a weigh-in to keep a ${streak.current}-day streak.`, link: '/app/log' });
  }
  if (nextBooking) {
    const who = nextBooking.professional?.name || 'your coach';
    nudges.push({ id: `booking-${nextBooking._id}`, title: `Session with ${who}`, body: 'It is coming up within the next day and a half.', link: '/app/appointments' });
  }
  const weighKey = latestWeigh?.date ? dateKeyInZone(latestWeigh.date, tz) : null;
  const weighStale = !weighKey || weighKey < shiftDateKey(today, -6);
  if (dayOfWeek(today) === 0 && weighStale) {
    nudges.push({ id: 'weigh-in', title: 'Sunday weigh-in', body: 'A weekly weight keeps the plan pace honest.', link: '/app/progress?new=1' });
  }
  const weekAgo = addDays(new Date(), -7);
  for (const goal of goals) {
    const last = goal.progress?.at(-1)?.at || goal.createdAt;
    if (new Date(last) > weekAgo) continue;
    nudges.push({ id: `checkin-${goal._id}`, title: `Check in on ${goal.title}`, body: 'Update the current number so the plan can show how the week went.', link: `/app/fitness?checkin=${goal._id}` });
    if (nudges.filter((item) => item.id.startsWith('checkin-')).length >= 2) break;
  }
  return nudges;
}

export async function loggedWeekdays(userId, timeZone) {
  const zone = timeZone || (await zoneOf(userId));
  const today = dateKeyInZone(new Date(), zone);
  const { start } = dayRange(shiftDateKey(today, -6), zone);
  const workouts = await Workout.find({ user: userId, date: { $gte: start } }).select('date').lean();
  return [...keysOf(workouts, zone)].map((key) => dayOfWeek(key));
}

export function checkInDue(goals) {
  const weekAgo = addDays(new Date(), -7);
  return (goals || []).filter((goal) => {
    if (goal.targetValue == null || goal.status !== 'active') return false;
    const last = goal.progress?.at(-1)?.at || goal.createdAt;
    return new Date(last) <= weekAgo;
  });
}
