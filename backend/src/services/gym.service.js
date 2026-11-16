import mongoose from 'mongoose';
import { withTransaction } from '../config/db.js';
import { ROLES } from '../constants/index.js';
import {
  Attendance,
  Connection,
  Gym,
  GymMembership,
  MembershipPlan,
  NutritionistProfile,
  TrainerProfile,
  User,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { randomToken } from '../utils/crypto.js';
import { escapeRegex, paginate } from '../utils/pagination.js';
import { addDays, isValidTimeZone } from '../utils/time.js';
import { getOwnedGym, sameId } from './access.service.js';
import { autoCloseVisits, expireMemberships } from './membership.service.js';
import { notify, notifyAdmins } from './notification.service.js';
import { getSetting } from './settings.service.js';

const PUBLIC_GYM_FIELDS = '-verification -owner';

function slugify(name) {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'gym'}-${randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
}

function normaliseGymInput(body) {
  const { coordinates, ...rest } = body;
  if (rest.timezone && !isValidTimeZone(rest.timezone)) {
    throw ApiError.badRequest('Invalid timezone', [{ field: 'timezone', message: 'Unknown timezone' }]);
  }
  if (coordinates) rest.location = { type: 'Point', coordinates: [coordinates.lng, coordinates.lat] };
  return rest;
}

/* ============================ Gym registration & profile ============================ */
export async function createGym(user, body) {
  const data = normaliseGymInput(body);
  const gym = await withTransaction(async (session) => {
    const [created] = await Gym.create(
      [{ ...data, owner: user.id, slug: slugify(data.name), status: 'pending', verification: { submittedAt: new Date(), history: [{ action: 'submitted', status: 'pending', by: user._id }] } }],
      { session },
    );
    await User.updateOne({ _id: user.id }, { $addToSet: { roles: ROLES.GYM_OWNER } }, { session });
    return created;
  });

  await notify({
    userId: user.id,
    type: 'gym.registration_received',
    category: 'gym',
    title: `${gym.name} submitted for verification`,
    body: 'We will notify you once an administrator has reviewed your gym.',
    link: '/app/gym/profile',
    email: { template: 'gymRegistrationReceived', data: { gymName: gym.name } },
  });
  await notifyAdmins({ type: 'admin.gym_pending', category: 'verification', title: 'New gym awaiting verification', body: gym.name, link: '/app/admin/gyms' });
  return gym;
}

export function listMyGyms(userId) {
  return Gym.find({ owner: userId }).sort({ createdAt: -1 }).lean();
}

export async function updateGym(userId, gymId, body) {
  const gym = await getOwnedGym(userId, gymId);
  if (gym.status === 'suspended') throw ApiError.forbidden('Suspended gyms cannot be edited. Contact support.');
  const data = normaliseGymInput(body);
  for (const [k, v] of Object.entries(data)) gym.set(k, v);
  await gym.save();
  return gym;
}

/** Owner responds to a "more information" request or resubmits a rejected registration. */
export async function resubmitGym(userId, gymId, response) {
  const gym = await getOwnedGym(userId, gymId);
  const awaitingInfo = gym.status === 'pending' && gym.verification.infoRequest;
  if (gym.status !== 'rejected' && !awaitingInfo) throw ApiError.badRequest('This gym is not awaiting a resubmission');
  gym.status = 'pending';
  gym.verification.ownerResponse = response;
  gym.verification.submittedAt = new Date();
  gym.verification.infoRequest = undefined;
  gym.verification.history.push({ action: 'resubmitted', status: 'pending', note: response, by: userId });
  await gym.save();
  await notifyAdmins({ type: 'admin.gym_resubmitted', category: 'verification', title: 'Gym resubmitted for verification', body: gym.name, link: '/app/admin/gyms' });
  return gym;
}

/* ============================ Discovery ============================ */
export async function listPublicGyms(query) {
  const filter = { status: 'approved' };
  if (query.q) filter.name = { $regex: escapeRegex(query.q), $options: 'i' };
  if (query.city) filter.cityKey = query.city.trim().toLowerCase();
  if (query.facilities?.length) filter.facilities = { $all: query.facilities };
  if (query.planType || query.maxPrice != null) {
    const planFilter = { isActive: true };
    if (query.planType) planFilter.planType = query.planType;
    if (query.maxPrice != null) planFilter.price = { $lte: query.maxPrice };
    filter._id = { $in: await MembershipPlan.distinct('gym', planFilter) };
  }
  // Location is only used for this request and never stored.
  if (query.lat != null && query.lng != null) {
    filter.location = { $geoWithin: { $centerSphere: [[query.lng, query.lat], query.radiusKm / 6378.1] } };
  }

  const result = await paginate(Gym, filter, { page: query.page, limit: query.limit, sort: { name: 1 }, select: PUBLIC_GYM_FIELDS });
  const ids = result.items.map((g) => g._id);
  const prices = await MembershipPlan.aggregate([
    { $match: { gym: { $in: ids }, isActive: true } },
    { $group: { _id: '$gym', minPrice: { $min: '$price' }, currency: { $first: '$currency' }, plans: { $sum: 1 } } },
  ]);
  const byGym = new Map(prices.map((p) => [String(p._id), p]));
  result.items = result.items.map((g) => {
    const p = byGym.get(String(g._id));
    return { ...g, pricing: p ? { minPrice: p.minPrice, currency: p.currency, plans: p.plans } : null };
  });
  return result;
}

export async function listGymCities() {
  const cities = await Gym.aggregate([
    { $match: { status: 'approved' } },
    { $group: { _id: '$cityKey', city: { $first: '$address.city' }, count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 50 },
  ]);
  const facilities = await Gym.distinct('facilities', { status: 'approved' });
  return { cities: cities.map((c) => ({ city: c.city, count: c.count })), facilities: facilities.sort() };
}

async function associatedProfessionals(gymId) {
  const connections = await Connection.find({ gym: gymId, type: { $in: ['trainer_gym', 'nutritionist_gym'] }, status: 'accepted' })
    .populate('professional', 'name')
    .select('type professional acceptedAt')
    .lean();
  const trainerIds = connections.filter((c) => c.type === 'trainer_gym').map((c) => c.professional?._id);
  const nutritionistIds = connections.filter((c) => c.type === 'nutritionist_gym').map((c) => c.professional?._id);
  const [trainers, nutritionists] = await Promise.all([
    TrainerProfile.find({ user: { $in: trainerIds }, verificationStatus: 'approved' }).select('user headline specializations experienceYears avatar').lean(),
    NutritionistProfile.find({ user: { $in: nutritionistIds }, verificationStatus: 'approved' }).select('user headline specializations experienceYears avatar').lean(),
  ]);
  const withName = (profiles) =>
    profiles.map((p) => ({ ...p, name: connections.find((c) => sameId(c.professional?._id, p.user))?.professional?.name }));
  return { trainers: withName(trainers), nutritionists: withName(nutritionists) };
}

/** Public gym profile. Owners and admins may also view non-approved gyms. */
export async function getGym(gymId, viewer) {
  const gym = await Gym.findById(gymId).lean();
  if (!gym) throw ApiError.notFound('Gym not found');
  const isOwner = viewer && sameId(gym.owner, viewer.id);
  const isAdmin = viewer?.roles?.includes(ROLES.ADMIN);
  if (gym.status !== 'approved' && !isOwner && !isAdmin) throw ApiError.notFound('Gym not found');

  const [plans, professionals, myMembership] = await Promise.all([
    MembershipPlan.find({ gym: gymId, ...(isOwner ? {} : { isActive: true }) }).sort({ price: 1 }).lean(),
    associatedProfessionals(gymId),
    viewer ? GymMembership.findOne({ gym: gymId, member: viewer.id, isOpen: true }).select('status startDate endDate planSnapshot').lean() : null,
  ]);
  if (!isOwner && !isAdmin) {
    delete gym.verification;
    delete gym.owner;
  }
  return { gym, plans, ...professionals, myMembership, viewerIsOwner: Boolean(isOwner) };
}

/* ============================ Membership plans ============================ */
export async function listPlans(userId, gymId) {
  await getOwnedGym(userId, gymId);
  return MembershipPlan.find({ gym: gymId }).sort({ isActive: -1, price: 1 }).lean();
}

export async function createPlan(userId, gymId, body) {
  await getOwnedGym(userId, gymId);
  const PLAN_DAYS = { monthly: 30, quarterly: 90, half_yearly: 182, yearly: 365 };
  const durationDays = body.planType === 'custom' ? body.durationDays : body.durationDays || PLAN_DAYS[body.planType];
  return MembershipPlan.create({ ...body, durationDays, gym: gymId });
}

export async function updatePlan(userId, gymId, planId, body) {
  await getOwnedGym(userId, gymId);
  const plan = await MembershipPlan.findOne({ _id: planId, gym: gymId });
  if (!plan) throw ApiError.notFound('Plan not found');
  for (const [k, v] of Object.entries(body)) plan.set(k, v);
  if (plan.planType === 'custom' && !plan.durationDays) throw ApiError.badRequest('Custom plans need a duration in days');
  await plan.save();
  return plan;
}

/* ============================ Dashboard / members / attendance ============================ */
export async function gymDashboard(userId, gymId) {
  const gym = await getOwnedGym(userId, gymId);
  await expireMemberships({ gym: gymId });
  const now = new Date();
  const in14 = addDays(now, 14);
  const since30 = addDays(now, -30);
  const gid = new mongoose.Types.ObjectId(String(gymId));

  const [statusCounts, expiring, trainers, attendance30, attendanceToday, plans, recent] = await Promise.all([
    GymMembership.aggregate([{ $match: { gym: gid } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    GymMembership.countDocuments({ gym: gymId, status: 'active', endDate: { $gte: now, $lte: in14 } }),
    Connection.countDocuments({ gym: gymId, type: 'trainer_gym', status: 'accepted' }),
    Attendance.aggregate([
      { $match: { gym: gid, checkedInAt: { $gte: since30 } } },
      { $group: { _id: '$dayKey', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, date: '$_id', count: 1 } },
    ]),
    Attendance.countDocuments({ gym: gymId, checkedInAt: { $gte: addDays(now, -1) } }),
    GymMembership.aggregate([
      { $match: { gym: gid, status: 'active' } },
      { $group: { _id: '$planSnapshot.name', members: { $sum: 1 } } },
      { $project: { _id: 0, plan: '$_id', members: 1 } },
    ]),
    GymMembership.aggregate([
      { $match: { gym: gid } },
      { $unwind: '$history' },
      { $sort: { 'history.at': -1 } },
      { $limit: 10 },
      { $lookup: { from: 'users', localField: 'member', foreignField: '_id', as: 'm', pipeline: [{ $project: { name: 1 } }] } },
      { $project: { _id: 1, action: '$history.action', at: '$history.at', note: '$history.note', memberName: { $first: '$m.name' } } },
    ]),
  ]);
  const counts = Object.fromEntries(statusCounts.map((s) => [s._id, s.count]));
  return {
    gym: { _id: gym._id, name: gym.name, status: gym.status, verification: gym.verification },
    totals: {
      totalMembers: Object.values(counts).reduce((s, n) => s + n, 0) - (counts.pending || 0) - (counts.rejected || 0),
      activeMemberships: counts.active || 0,
      pendingRequests: counts.pending || 0,
      expiringSoon: expiring,
      trainers,
      checkInsLast24h: attendanceToday,
    },
    attendance: attendance30,
    planOverview: plans,
    recentActivity: recent,
  };
}

/** Membership roster. Deliberately excludes any health or fitness data. */
export async function gymMembers(userId, gymId, query) {
  await getOwnedGym(userId, gymId);
  await expireMemberships({ gym: gymId });
  const filter = { gym: gymId };
  if (query.status) filter.status = query.status;
  if (query.expiringInDays) {
    filter.status = 'active';
    filter.endDate = { $gte: new Date(), $lte: addDays(new Date(), query.expiringInDays) };
  }
  if (query.q) {
    const users = await User.find({ $or: [{ name: { $regex: escapeRegex(query.q), $options: 'i' } }, { email: query.q.toLowerCase() }] }).select('_id').limit(200).lean();
    filter.member = { $in: users.map((u) => u._id) };
  }
  const result = await paginate(GymMembership, filter, {
    page: query.page,
    limit: query.limit,
    sort: { createdAt: -1 },
    populate: [{ path: 'member', select: 'name email' }],
    lean: false,
  });
  result.items = result.items.map((m) => m.toJSON());
  return result;
}

export async function gymAttendance(userId, gymId, query) {
  await getOwnedGym(userId, gymId);
  await autoCloseVisits({ gym: gymId });
  const filter = { gym: gymId };
  if (query.open) filter.checkedOutAt = null;
  if (query.from || query.to) filter.checkedInAt = { ...(query.from && { $gte: query.from }), ...(query.to && { $lte: query.to }) };
  return paginate(Attendance, filter, { page: query.page, limit: query.limit, sort: { checkedInAt: -1 }, populate: [{ path: 'member', select: 'name' }] });
}

export async function gymProfessionals(userId, gymId) {
  await getOwnedGym(userId, gymId);
  const connections = await Connection.find({ gym: gymId, type: { $in: ['trainer_gym', 'nutritionist_gym'] }, status: { $in: ['pending', 'accepted'] } })
    .populate('professional', 'name email')
    .sort({ status: 1, createdAt: -1 })
    .lean();
  const ids = connections.map((c) => c.professional?._id);
  const [trainers, nutritionists] = await Promise.all([
    TrainerProfile.find({ user: { $in: ids } }).select('user headline specializations experienceYears verificationStatus avatar').lean(),
    NutritionistProfile.find({ user: { $in: ids } }).select('user headline specializations experienceYears verificationStatus avatar').lean(),
  ]);
  return connections.map((c) => {
    const pool = c.type === 'trainer_gym' ? trainers : nutritionists;
    return { ...c, notes: undefined, profile: pool.find((p) => sameId(p.user, c.professional?._id)) || null, initiatedByGym: sameId(c.initiatedBy, userId) };
  });
}

export async function maxGalleryImages() {
  return getSetting('maxGalleryImages');
}
