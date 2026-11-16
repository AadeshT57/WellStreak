import mongoose from 'mongoose';
import {
  BodyMeasurement,
  Attendance,
  Booking,
  FitnessGoal,
  GymMembership,
  MealPlan,
  Notification,
  NutritionLog,
  UserProfile,
  Workout,
  WorkoutPlan,
} from '../models/index.js';
import { dateKeyInZone, dayOfWeek, zonedTimeToUtc, addDays } from '../utils/time.js';
import { checkInDue, getWater, memberNudges, weekBoard } from './daily.service.js';
import { recommendForUser, weeklySummary } from './fitness.service.js';
import { autoCloseVisits, expireMemberships } from './membership.service.js';
import { memberStreak } from './streak.service.js';

const oid = (id) => new mongoose.Types.ObjectId(String(id));

/** Merges recent events from several collections into one reverse-chronological timeline. */
export async function activityTimeline(userId, { before = new Date(), limit = 20 } = {}) {
  const lt = { $lt: before };
  const [workouts, measurements, meals, goalsCreated, goalsDone, memberships, bookings] = await Promise.all([
    Workout.find({ user: userId, date: lt }).sort({ date: -1 }).limit(limit).select('title category date durationMinutes').lean(),
    BodyMeasurement.find({ user: userId, date: lt }).sort({ date: -1 }).limit(limit).select('date weightKg bodyFatPct waistCm').lean(),
    NutritionLog.find({ user: userId, date: lt }).sort({ date: -1 }).limit(limit).select('date mealCategory totals items.name').lean(),
    FitnessGoal.find({ user: userId, createdAt: lt }).sort({ createdAt: -1 }).limit(limit).select('title createdAt').lean(),
    FitnessGoal.find({ user: userId, completedAt: lt }).sort({ completedAt: -1 }).limit(limit).select('title completedAt').lean(),
    GymMembership.aggregate([
      { $match: { member: oid(userId) } },
      { $unwind: '$history' },
      { $match: { 'history.at': lt } },
      { $sort: { 'history.at': -1 } },
      { $limit: limit },
      { $lookup: { from: 'gyms', localField: 'gym', foreignField: '_id', as: 'gym', pipeline: [{ $project: { name: 1 } }] } },
      { $project: { history: 1, gymName: { $first: '$gym.name' } } },
    ]),
    Booking.find({ member: userId, status: { $in: ['confirmed', 'completed'] }, startAt: lt })
      .sort({ startAt: -1 })
      .limit(limit)
      .populate('professional', 'name')
      .select('professionalType startAt status professional mode')
      .lean(),
  ]);

  const events = [
    ...workouts.map((w) => ({ id: `w-${w._id}`, kind: 'workout', at: w.date, title: w.title, detail: [w.category, w.durationMinutes && `${w.durationMinutes} min`].filter(Boolean).join(' · ') })),
    ...measurements.map((m) => ({
      id: `m-${m._id}`,
      kind: m.weightKg ? 'weight' : 'measurement',
      at: m.date,
      title: m.weightKg ? `Weight logged: ${m.weightKg} kg` : 'Body measurements updated',
      detail: [m.bodyFatPct && `${m.bodyFatPct}% body fat`, m.waistCm && `waist ${m.waistCm} cm`].filter(Boolean).join(' · '),
    })),
    ...meals.map((n) => ({
      id: `n-${n._id}`,
      kind: 'meal',
      at: n.date,
      title: `${n.mealCategory.replace(/_/g, ' ')} logged`,
      detail: [n.totals?.calories ? `${n.totals.calories} kcal` : null, n.items?.map((i) => i.name).slice(0, 3).join(', ')].filter(Boolean).join(' · '),
    })),
    ...goalsCreated.map((g) => ({ id: `gc-${g._id}`, kind: 'goal', at: g.createdAt, title: `New goal: ${g.title}` })),
    ...goalsDone.map((g) => ({ id: `gd-${g._id}`, kind: 'goal', at: g.completedAt, title: `Goal completed: ${g.title}` })),
    ...memberships.map((m, i) => ({
      id: `gm-${m._id}-${i}`,
      kind: 'membership',
      at: m.history.at,
      title: `${m.gymName || 'Gym'}: membership ${m.history.action.replace(/_/g, ' ')}`,
      detail: m.history.note,
    })),
    ...bookings.map((b) => ({
      id: `b-${b._id}`,
      kind: b.professionalType === 'trainer' ? 'trainer_session' : 'nutrition_consultation',
      at: b.startAt,
      title: `${b.professionalType === 'trainer' ? 'Training session' : 'Nutrition consultation'} with ${b.professional?.name || 'professional'}`,
      detail: `${b.status} · ${b.mode.replace('_', '-')}`,
    })),
  ];

  events.sort((a, b) => new Date(b.at) - new Date(a.at));
  const items = events.slice(0, limit);
  return { items, nextBefore: items.length === limit ? items[items.length - 1].at : null };
}

export async function memberDashboard(userId) {
  await expireMemberships({ member: userId });
  await autoCloseVisits({ member: userId });
  const profile = await UserProfile.findOne({ user: userId }).lean();
  const tz = profile?.timezone || 'UTC';
  const todayKey = dateKeyInZone(new Date(), tz);
  const todayStart = zonedTimeToUtc(todayKey, '00:00', tz);
  const todayEnd = addDays(todayStart, 1);

  const [latestWeight, goals, weekly, recent, upcoming, todayMeals, memberships, unread, workoutPlans, mealPlans, counts, streak] = await Promise.all([
    BodyMeasurement.findOne({ user: userId, weightKg: { $ne: null } }).sort({ date: -1 }).select('weightKg date').lean(),
    FitnessGoal.find({ user: userId, status: 'active' }).sort({ targetDate: 1 }).limit(5).lean(),
    weeklySummary(userId),
    activityTimeline(userId, { limit: 6 }),
    Booking.find({ member: userId, status: { $in: ['requested', 'confirmed', 'reschedule_requested'] }, startAt: { $gte: new Date() } })
      .sort({ startAt: 1 })
      .limit(5)
      .populate('professional', 'name')
      .lean(),
    NutritionLog.aggregate([
      { $match: { user: oid(userId), date: { $gte: todayStart, $lt: todayEnd } } },
      { $group: { _id: null, calories: { $sum: '$totals.calories' }, proteinG: { $sum: '$totals.proteinG' }, carbsG: { $sum: '$totals.carbsG' }, fatsG: { $sum: '$totals.fatsG' }, meals: { $sum: 1 } } },
    ]),
    GymMembership.find({ member: userId, status: { $in: ['pending', 'active', 'suspended'] } })
      .populate('gym', 'name logo address.city')
      .select('status startDate endDate planSnapshot gym')
      .lean(),
    Notification.countDocuments({ user: userId, readAt: null }),
    WorkoutPlan.countDocuments({ assignedTo: userId, status: 'active' }),
    MealPlan.countDocuments({ assignedTo: userId, status: 'active' }),
    Promise.all([Workout.countDocuments({ user: userId }), BodyMeasurement.countDocuments({ user: userId }), NutritionLog.countDocuments({ user: userId })]),
    memberStreak(userId, tz),
  ]);

  const [workoutCount, measurementCount, mealCount] = counts;
  return {
    profile: {
      currentWeightKg: latestWeight?.weightKg ?? profile?.currentWeightKg ?? null,
      currentWeightDate: latestWeight?.date ?? null,
      targetWeightKg: profile?.targetWeightKg ?? null,
      fitnessGoal: profile?.fitnessGoal ?? null,
      heightCm: profile?.heightCm ?? null,
      onboardingCompleted: Boolean(profile?.onboardingCompleted),
      timezone: tz,
    },
    goals,
    weeklySummary: weekly,
    recentActivity: recent.items,
    upcomingAppointments: upcoming,
    todayNutrition: todayMeals[0] ? { ...todayMeals[0], _id: undefined } : { calories: 0, proteinG: 0, carbsG: 0, fatsG: 0, meals: 0 },
    memberships,
    unreadNotifications: unread,
    activePlans: { workout: workoutPlans, meal: mealPlans },
    streak,
    isNewUser: workoutCount + measurementCount + mealCount === 0,
    openVisits: await Attendance.find({ member: userId, checkedOutAt: null }).sort({ checkedInAt: -1 }).limit(3).populate('gym', 'name').select('checkedInAt gym membership').lean(),
    ...(await todayBundle(userId, tz, goals)),
  };
}

async function todayBundle(userId, tz, goals) {
  const [water, days, nudges, plan] = await Promise.all([
    getWater(userId),
    weekBoard(userId, tz),
    memberNudges(userId),
    recommendForUser(userId).catch(() => null),
  ]);
  const weekday = dayOfWeek(dateKeyInZone(new Date(), tz));
  const session = plan?.available ? plan.week.find((day) => day.day === weekday) || null : null;
  return {
    water,
    weekDays: days,
    nudges,
    targets: plan?.available ? plan.targets : null,
    todaySession: session
      ? { ...session, logged: (plan.loggedDays || []).includes(session.day), goalTitle: plan.goal.title }
      : null,
    todayMeals: plan?.available ? plan.meals : [],
    checkIns: checkInDue(goals).map((goal) => ({ _id: goal._id, title: goal.title, unit: goal.unit, currentValue: goal.currentValue, targetValue: goal.targetValue })),
  };
}
