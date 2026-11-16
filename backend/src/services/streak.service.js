import { BodyMeasurement, NutritionLog, UserProfile, WaterDay, Workout } from '../models/index.js';
import { computeStreak } from '../utils/streak.js';
import { dateKeyInZone } from '../utils/time.js';

/**
 * A streak day is any calendar day, in the member's timezone, with at least one workout, meal,
 * weigh-in, or glass of water. Nothing is stored: deleting a log recalculates the run.
 */
export async function memberStreak(userId, timeZone) {
  let tz = timeZone;
  if (!tz) {
    const profile = await UserProfile.findOne({ user: userId }).select('timezone').lean();
    tz = profile?.timezone || 'UTC';
  }
  const [workouts, meals, measurements, water] = await Promise.all([
    Workout.find({ user: userId }).select('date').lean(),
    NutritionLog.find({ user: userId }).select('date').lean(),
    BodyMeasurement.find({ user: userId }).select('date').lean(),
    WaterDay.find({ user: userId, glasses: { $gt: 0 } }).select('date').lean(),
  ]);
  const keys = [];
  for (const row of [...workouts, ...meals, ...measurements, ...water]) {
    if (row.date) keys.push(dateKeyInZone(row.date, tz));
  }
  return computeStreak(keys, dateKeyInZone(new Date(), tz));
}
