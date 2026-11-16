import mongoose from 'mongoose';
import { SCOPES } from '../constants/index.js';
import {
  Availability,
  Booking,
  Connection,
  DataAccessGrant,
  MealPlan,
  NutritionLog,
  ProfessionalVerification,
  User,
  UserProfile,
  Workout,
  WorkoutPlan,
  professionalModel,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/pagination.js';
import { shiftDateKey } from '../utils/streak.js';
import { addDays, dateKeyInZone, zonedTimeToUtc } from '../utils/time.js';
import { assertDataAccess, getClientConnection, sameId } from './access.service.js';
import * as fitness from './fitness.service.js';
import { notifyAdmins } from './notification.service.js';

const clientType = (type) => (type === 'trainer' ? 'member_trainer' : 'member_nutritionist');
const gymType = (type) => `${type}_gym`;

/* ============================ Discovery ============================ */
export async function listPublic(type, query) {
  const Model = professionalModel(type);
  const match = { verificationStatus: 'approved' };
  if (query.specialization) match.specializations = { $regex: `^${escapeRegex(query.specialization)}$`, $options: 'i' };
  if (query.minExperience != null) match.experienceYears = { $gte: query.minExperience };
  if (query.city) match.cityKey = query.city.trim().toLowerCase();
  if (query.maxFee != null) match.fee = { $lte: query.maxFee };
  if (query.mode === 'online') match.offersOnline = true;
  if (query.mode === 'in_person') match.offersInPerson = true;
  if (query.gymId) {
    match.user = { $in: await Connection.distinct('professional', { gym: query.gymId, type: gymType(type), status: 'accepted' }) };
  }

  const sort = { experience: { experienceYears: -1 }, fee: { fee: 1 }, name: { 'account.name': 1 } }[query.sort] || { experienceYears: -1 };
  const skip = (query.page - 1) * query.limit;
  const [result] = await Model.aggregate([
    { $match: match },
    { $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'account', pipeline: [{ $project: { name: 1, status: 1 } }] } },
    { $unwind: '$account' },
    { $match: { 'account.status': 'active', ...(query.q ? { 'account.name': { $regex: escapeRegex(query.q), $options: 'i' } } : {}) } },
    { $sort: { ...sort, _id: 1 } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: query.limit }, { $project: { cityKey: 0, __v: 0, 'account.status': 0 } }],
        total: [{ $count: 'n' }],
      },
    },
  ]);
  const total = result.total[0]?.n || 0;
  return { items: result.items, meta: { page: query.page, limit: query.limit, total, totalPages: Math.max(1, Math.ceil(total / query.limit)) } };
}

export async function filterOptions(type) {
  const Model = professionalModel(type);
  const [specializations, cities] = await Promise.all([
    Model.distinct('specializations', { verificationStatus: 'approved' }),
    Model.distinct('city', { verificationStatus: 'approved' }),
  ]);
  return { specializations: specializations.sort(), cities: cities.filter(Boolean).sort() };
}

export async function getPublic(type, userId, viewer) {
  const profile = await professionalModel(type).findOne({ user: userId, verificationStatus: 'approved' }).select('-cityKey').lean();
  const user = profile && (await User.findOne({ _id: userId, status: 'active' }).select('name').lean());
  if (!profile || !user) throw ApiError.notFound(`${type === 'trainer' ? 'Trainer' : 'Nutritionist'} not found`);
  const [gyms, availability, myConnection] = await Promise.all([
    Connection.find({ professional: userId, type: gymType(type), status: 'accepted' }).populate({ path: 'gym', select: 'name address.city logo status', match: { status: 'approved' } }).select('gym').lean(),
    Availability.findOne({ user: userId, professionalType: type }).select('timezone sessionDurationMinutes weekly').lean(),
    viewer ? Connection.findOne({ type: clientType(type), member: viewer.id, professional: userId, isOpen: true }).select('status requestedPermissions grantedPermissions').lean() : null,
  ]);
  return { profile, name: user.name, gyms: gyms.map((g) => g.gym).filter(Boolean), availability, myConnection };
}

/* ============================ Own profile ============================ */
async function ensureProfile(userId, type) {
  const profile = await professionalModel(type).findOne({ user: userId });
  if (!profile) throw ApiError.notFound('Professional profile not found. Add the role first.');
  return profile;
}

export async function getMyProfile(userId, type) {
  const [profile, verification] = await Promise.all([
    ensureProfile(userId, type),
    ProfessionalVerification.findOne({ user: userId, professionalType: type }).lean(),
  ]);
  return { profile, verification };
}

export async function updateMyProfile(userId, type, body) {
  const profile = await ensureProfile(userId, type);
  for (const [k, v] of Object.entries(body)) profile.set(k, v);
  await profile.save();
  return profile;
}

export async function submitVerification(user, type, { note }) {
  const profile = await ensureProfile(user.id, type);
  if (profile.verificationStatus === 'approved') throw ApiError.badRequest('Your profile is already verified');
  if (profile.verificationStatus === 'suspended') throw ApiError.forbidden('Your profile is suspended. Contact support.');
  if (!profile.bio || !profile.specializations?.length || !(profile.qualifications?.length || profile.certifications?.length)) {
    throw ApiError.badRequest('Add a bio, at least one specialization and your qualifications or certifications before submitting');
  }
  const verification = await ProfessionalVerification.findOneAndUpdate(
    { user: user.id, professionalType: type },
    {
      $set: { status: 'pending', submissionNote: note },
      $push: { history: { action: 'submitted', status: 'pending', note, by: user._id, at: new Date() } },
    },
    { upsert: true, new: true },
  );
  profile.verificationStatus = 'pending';
  await profile.save();
  await notifyAdmins({ type: 'admin.verification_pending', category: 'verification', title: `New ${type} verification request`, body: user.name, link: '/app/admin/verifications' });
  return verification;
}

/* ============================ Dashboard & clients ============================ */
export async function dashboard(user, type) {
  const userId = user.id;
  const profile = await UserProfile.findOne({ user: userId }).select('timezone').lean();
  const tz = profile?.timezone || 'UTC';
  const todayStart = zonedTimeToUtc(dateKeyInZone(new Date(), tz), '00:00', tz);
  const todayEnd = addDays(todayStart, 1);
  const pro = new mongoose.Types.ObjectId(userId);

  const [clients, pending, upcoming, today, completed, prof] = await Promise.all([
    Connection.find({ professional: userId, type: clientType(type), status: 'accepted' }).select('member').lean(),
    Connection.find({ professional: userId, type: clientType(type), status: 'pending' }).populate('member', 'name').select('member message createdAt requestedPermissions').sort({ createdAt: -1 }).limit(10).lean(),
    Booking.find({ professional: userId, professionalType: type, status: { $in: ['requested', 'confirmed', 'reschedule_requested'] }, startAt: { $gte: new Date() } })
      .sort({ startAt: 1 })
      .limit(8)
      .populate('member', 'name')
      .lean(),
    Booking.find({ professional: userId, professionalType: type, status: 'confirmed', startAt: { $gte: todayStart, $lt: todayEnd } }).sort({ startAt: 1 }).populate('member', 'name').lean(),
    Booking.countDocuments({ professional: pro, professionalType: type, status: 'completed' }),
    professionalModel(type).findOne({ user: userId }).select('verificationStatus').lean(),
  ]);

  // Recent client activity only includes members who granted the relevant read scope.
  const scope = type === 'trainer' ? SCOPES.WORKOUTS_READ : SCOPES.NUTRITION_READ;
  const grants = await DataAccessGrant.find({ grantee: userId, status: 'active', scopes: scope, member: { $in: clients.map((c) => c.member) } }).select('member').lean();
  const visible = grants.map((g) => g.member);
  let recentActivity = [];
  if (visible.length) {
    if (type === 'trainer') {
      recentActivity = await Workout.find({ user: { $in: visible } }).sort({ date: -1 }).limit(10).populate('user', 'name').select('title category date durationMinutes user').lean();
    } else {
      recentActivity = await NutritionLog.find({ user: { $in: visible } }).sort({ date: -1 }).limit(10).populate('user', 'name').select('mealCategory date totals user').lean();
    }
  }

  return {
    verificationStatus: prof?.verificationStatus || 'unverified',
    totals: { clients: clients.length, pendingRequests: pending.length, upcomingSessions: upcoming.length, todaySessions: today.length, completedSessions: completed },
    pendingRequests: pending,
    upcoming,
    today,
    recentActivity,
  };
}

export async function listClients(userId, type) {
  const connections = await Connection.find({ professional: userId, type: clientType(type), status: 'accepted' })
    .populate('member', 'name')
    .select('member acceptedAt grantedPermissions')
    .sort({ acceptedAt: -1 })
    .lean();
  const profiles = await UserProfile.find({ user: { $in: connections.map((c) => c.member?._id) } }).select('user avatar').lean();
  return connections.map((c) => ({ ...c, avatar: profiles.find((p) => sameId(p.user, c.member?._id))?.avatar || null }));
}

export async function getClient(userId, type, memberId) {
  const connection = await getClientConnection(userId, memberId, type);
  const [member, grant, profile] = await Promise.all([
    User.findById(memberId).select('name').lean(),
    DataAccessGrant.findOne({ connection: connection._id, status: 'active' }).select('scopes grantedAt').lean(),
    UserProfile.findOne({ user: memberId }).select('avatar fitnessGoal experienceLevel activityLevel dietaryPreference preferredWorkoutTypes heightCm currentWeightKg targetWeightKg').lean(),
  ]);
  const scopes = grant?.scopes || [];
  // Only expose profile fields covered by granted scopes.
  const visibleProfile = { avatar: profile?.avatar, experienceLevel: profile?.experienceLevel, preferredWorkoutTypes: profile?.preferredWorkoutTypes };
  if (scopes.includes(SCOPES.GOALS_READ)) Object.assign(visibleProfile, { fitnessGoal: profile?.fitnessGoal, activityLevel: profile?.activityLevel });
  if (scopes.includes(SCOPES.NUTRITION_READ)) visibleProfile.dietaryPreference = profile?.dietaryPreference;
  if (scopes.includes(SCOPES.WEIGHT_READ)) Object.assign(visibleProfile, { heightCm: profile?.heightCm, currentWeightKg: profile?.currentWeightKg, targetWeightKg: profile?.targetWeightKg });

  const Plan = type === 'trainer' ? WorkoutPlan : MealPlan;
  const plans = await Plan.find({ createdBy: userId, assignedTo: memberId }).sort({ createdAt: -1 }).lean();
  const adherence = await clientAdherence(memberId, type, scopes, plans);
  return { connectionId: connection._id, acceptedAt: connection.acceptedAt, member, scopes, profile: visibleProfile, plans, adherence };
}

/** This week's logged days against the active plan's weekly frequency. */
async function clientAdherence(memberId, type, scopes, plans) {
  const need = type === 'trainer' ? SCOPES.WORKOUTS_READ : SCOPES.NUTRITION_READ;
  if (!scopes.includes(need)) return null;
  const profile = await UserProfile.findOne({ user: memberId }).select('timezone').lean();
  const tz = profile?.timezone || 'UTC';
  const today = dateKeyInZone(new Date(), tz);
  const dates = [];
  for (let i = 6; i >= 0; i -= 1) dates.push(shiftDateKey(today, -i));
  const start = zonedTimeToUtc(dates[0], '00:00', tz);
  const end = addDays(zonedTimeToUtc(today, '00:00', tz), 1);
  const Model = type === 'trainer' ? Workout : NutritionLog;
  const logs = await Model.find({ user: memberId, date: { $gte: start, $lt: end } }).select('date').lean();
  const logged = new Set(logs.map((row) => dateKeyInZone(row.date, tz)));
  const active = plans.filter((plan) => plan.status === 'active');
  const planned = type === 'trainer' ? active.reduce((max, plan) => Math.max(max, plan.frequencyPerWeek || 0), 0) || null : active.length ? 7 : null;
  return {
    days: dates.map((date) => ({ date, logged: logged.has(date) })),
    logged: [...logged].length,
    planned,
    label: type === 'trainer' ? 'sessions logged' : 'days with a meal',
  };
}

const WEIGHT_FIELDS = ['date', 'weightKg', 'bodyFatPct'];

/** Reads a client's data after verifying the connection and the specific scope grant. */
export async function clientData(userId, type, memberId, resource, query) {
  await getClientConnection(userId, memberId, type);
  switch (resource) {
    case 'workouts':
      await assertDataAccess(userId, memberId, SCOPES.WORKOUTS_READ);
      return fitness.listWorkouts(memberId, query);
    case 'nutrition-logs':
      await assertDataAccess(userId, memberId, SCOPES.NUTRITION_READ);
      return fitness.listNutritionLogs(memberId, query);
    case 'goals':
      await assertDataAccess(userId, memberId, SCOPES.GOALS_READ);
      return fitness.listGoals(memberId, query);
    case 'measurements': {
      const grant = await DataAccessGrant.findOne({ grantee: userId, member: memberId, status: 'active' }).lean();
      const scopes = grant?.scopes || [];
      const canWeight = scopes.includes(SCOPES.WEIGHT_READ);
      const canBody = scopes.includes(SCOPES.MEASUREMENTS_READ);
      if (!canWeight && !canBody) throw ApiError.forbidden('This member has not granted you access to this information', 'NO_DATA_ACCESS');
      const result = await fitness.listMeasurements(memberId, query);
      result.items = result.items.map((m) => {
        if (canBody && canWeight) return m;
        if (canWeight) return Object.fromEntries(Object.entries(m).filter(([k]) => [...WEIGHT_FIELDS, '_id'].includes(k)));
        const { weightKg: _w, ...rest } = m;
        return rest;
      });
      return result;
    }
    case 'plans': {
      await assertDataAccess(userId, memberId, SCOPES.PLANS_READ);
      const [workoutPlans, mealPlans] = await Promise.all([
        WorkoutPlan.find({ assignedTo: memberId }).populate('createdBy', 'name').sort({ createdAt: -1 }).lean(),
        MealPlan.find({ assignedTo: memberId }).populate('createdBy', 'name').sort({ createdAt: -1 }).lean(),
      ]);
      return { items: [...workoutPlans.map((p) => ({ ...p, kind: 'workout' })), ...mealPlans.map((p) => ({ ...p, kind: 'meal' }))], meta: null };
    }
    default:
      throw ApiError.notFound();
  }
}
