import bcrypt from 'bcrypt';
import { withTransaction } from '../config/db.js';
import { ROLES } from '../constants/index.js';
import {
  Attendance,
  Availability,
  BodyMeasurement,
  Booking,
  Connection,
  DataAccessGrant,
  Bookmark,
  FitnessGoal,
  FoodFavorite,
  Gym,
  GymMembership,
  MealPlan,
  Notification,
  NutritionLog,
  NutritionistProfile,
  ProfessionalVerification,
  TrainerProfile,
  User,
  UserProfile,
  WaterDay,
  Workout,
  WorkoutPlan,
  WorkoutRoutine,
  professionalModel,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { isValidTimeZone } from '../utils/time.js';
import { publicUser, revokeAllSessions } from './auth.service.js';
import { memberStreak } from './streak.service.js';

export async function getMe(userId) {
  const [user, profile, trainer, nutritionist, gyms] = await Promise.all([
    User.findById(userId).select('+passwordHash +googleSub').lean(),
    UserProfile.findOne({ user: userId }).lean(),
    TrainerProfile.findOne({ user: userId }).select('verificationStatus').lean(),
    NutritionistProfile.findOne({ user: userId }).select('verificationStatus').lean(),
    Gym.find({ owner: userId }).select('name status logo').lean(),
  ]);
  if (!user) throw ApiError.notFound('User not found');
  return {
    user: { ...publicUser(user), hasPassword: Boolean(user.passwordHash), googleLinked: Boolean(user.googleSub) },
    profile,
    professional: {
      trainer: trainer ? { verificationStatus: trainer.verificationStatus } : null,
      nutritionist: nutritionist ? { verificationStatus: nutritionist.verificationStatus } : null,
    },
    gyms,
  };
}

export async function updateMe(userId, { name, profile }) {
  if (name) await User.updateOne({ _id: userId }, { $set: { name } });
  if (profile) {
    if (profile.timezone && !isValidTimeZone(profile.timezone)) {
      throw ApiError.badRequest('Invalid timezone', [{ field: 'profile.timezone', message: 'Unknown timezone' }]);
    }
    const $set = {};
    const $unset = {};
    for (const [key, value] of Object.entries(profile)) {
      if (value === null) $unset[key] = '';
      else $set[key] = value;
    }
    await UserProfile.updateOne({ user: userId }, { ...(Object.keys($set).length && { $set }), ...(Object.keys($unset).length && { $unset }) }, { upsert: true });
  }
  return getMe(userId);
}

export async function updateNotificationPreferences(userId, prefs) {
  const $set = {};
  for (const channel of ['email', 'inApp']) {
    for (const [category, enabled] of Object.entries(prefs[channel] || {})) {
      $set[`notificationPreferences.${channel}.${category}`] = enabled;
    }
  }
  const profile = await UserProfile.findOneAndUpdate({ user: userId }, { $set }, { new: true, upsert: true }).lean();
  return profile.notificationPreferences;
}

/** Self-service professional roles. The profile stays private until an administrator verifies it. */
export async function addProfessionalRole(userId, role) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');
  return withTransaction(async (session) => {
    if (!user.roles.includes(role)) {
      user.roles.push(role);
      await user.save({ session });
    }
    const Model = professionalModel(role);
    const profile = await UserProfile.findOne({ user: userId }).session(session).lean();
    await Model.updateOne({ user: userId }, { $setOnInsert: { user: userId, verificationStatus: 'unverified' } }, { upsert: true, session });
    await Availability.updateOne(
      { user: userId, professionalType: role },
      { $setOnInsert: { user: userId, professionalType: role, timezone: profile?.timezone || 'UTC' } },
      { upsert: true, session },
    );
    return { roles: user.roles };
  });
}

/** Password accounts re-enter their password; Google-only accounts type CONFIRM instead. */
async function confirmIdentity(userId, { password, confirmation }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw ApiError.notFound('User not found');
  if (!user.passwordHash) {
    if (confirmation !== 'CONFIRM') throw ApiError.badRequest('Type CONFIRM to continue', [{ field: 'confirmation', message: 'Type CONFIRM to continue' }]);
    return user;
  }
  if (!password || !(await bcrypt.compare(password, user.passwordHash))) {
    throw ApiError.badRequest('Password is incorrect', [{ field: 'password', message: 'Password is incorrect' }]);
  }
  return user;
}

export async function deactivate(userId, body) {
  const user = await confirmIdentity(userId, body);
  user.status = 'deactivated';
  user.statusReason = 'Self-deactivated';
  await user.save();
  await revokeAllSessions(userId);
}

/** Starts a 30-day grace period after which the daily cron job erases personal data. */
export async function requestDeletion(userId, body) {
  const user = await confirmIdentity(userId, body);
  if (user.roles.includes(ROLES.ADMIN)) throw ApiError.badRequest('Administrator accounts must be removed by another administrator');
  user.status = 'deletion_requested';
  user.deletionRequestedAt = new Date();
  await user.save();
  await revokeAllSessions(userId);
}

export async function exportData(userId) {
  const by = { user: userId };
  const [user, profile, goals, workouts, measurements, nutrition, water, routines, favorites, bookmarks, memberships, connections, grants, bookings, attendance, workoutPlans, mealPlans, notifications, trainer, nutritionist, verifications, gyms] =
    await Promise.all([
      User.findById(userId).lean(),
      UserProfile.findOne(by).lean(),
      FitnessGoal.find(by).lean(),
      Workout.find(by).lean(),
      BodyMeasurement.find(by).lean(),
      NutritionLog.find(by).lean(),
      WaterDay.find(by).lean(),
      WorkoutRoutine.find(by).lean(),
      FoodFavorite.find(by).lean(),
      Bookmark.find(by).lean(),
      GymMembership.find({ member: userId }).populate('gym', 'name').lean(),
      Connection.find({ $or: [{ member: userId }, { professional: userId }] }).select('-notes').lean(),
      DataAccessGrant.find({ $or: [{ member: userId }, { grantee: userId }] }).lean(),
      Booking.find({ $or: [{ member: userId }, { professional: userId }] }).lean(),
      Attendance.find({ member: userId }).lean(),
      WorkoutPlan.find({ assignedTo: userId }).lean(),
      MealPlan.find({ assignedTo: userId }).lean(),
      Notification.find(by).lean(),
      TrainerProfile.findOne(by).lean(),
      NutritionistProfile.findOne(by).lean(),
      ProfessionalVerification.find(by).lean(),
      Gym.find({ owner: userId }).lean(),
    ]);
  return {
    exportedAt: new Date().toISOString(),
    account: publicUser(user),
    profile,
    fitness: { goals, workouts, measurements, nutritionLogs: nutrition, water, routines, favorites, bookmarks, streak: await memberStreak(userId, profile?.timezone), assignedWorkoutPlans: workoutPlans, assignedMealPlans: mealPlans },
    memberships,
    attendance,
    connections,
    dataAccessGrants: grants,
    bookings,
    notifications,
    professional: { trainer, nutritionist, verifications },
    ownedGyms: gyms,
  };
}

/** Irreversibly removes personal health data and anonymises the account. Used by the cron purge. */
export async function purgeUser(userId) {
  const by = { user: userId };
  await Promise.all([
    FitnessGoal.deleteMany(by),
    Workout.deleteMany(by),
    BodyMeasurement.deleteMany(by),
    NutritionLog.deleteMany(by),
    Notification.deleteMany(by),
    UserProfile.deleteMany(by),
    WorkoutPlan.deleteMany({ assignedTo: userId }),
    MealPlan.deleteMany({ assignedTo: userId }),
    DataAccessGrant.updateMany({ $or: [{ member: userId }, { grantee: userId }], status: 'active' }, { $set: { status: 'revoked', revokedAt: new Date() } }),
    Connection.updateMany({ $or: [{ member: userId }, { professional: userId }], isOpen: true }, { $set: { status: 'revoked', isOpen: false, revokedAt: new Date() } }),
    GymMembership.updateMany({ member: userId, isOpen: true }, { $set: { status: 'cancelled', isOpen: false }, $unset: { passId: '' } }),
  ]);
  await User.updateOne(
    { _id: userId },
    {
      $set: { name: 'Deleted user', email: `deleted+${userId}@wellstreak.invalid`, status: 'deactivated', roles: ['member'], statusReason: 'Account erased on request' },
      $unset: { passwordHash: '', googleSub: '', adminPermissions: '' },
      $inc: { tokenVersion: 1 },
    },
  );
}
