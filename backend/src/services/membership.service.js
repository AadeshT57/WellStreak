import mongoose from 'mongoose';
import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { Attendance, Gym, GymMembership, MembershipPlan, UserProfile } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { hmac, randomToken, safeEqual } from '../utils/crypto.js';
import { paginate } from '../utils/pagination.js';
import { addDays, dateKeyInZone } from '../utils/time.js';
import { getOwnedGym, sameId } from './access.service.js';
import { notify } from './notification.service.js';

const PASS_TOKEN_TTL_SECONDS = 10 * 60;
// Stepping out and straight back (a bag left by the door) is the same visit. A return after this is a new one.
const SAME_VISIT_MS = 60 * 60 * 1000;
export const AUTO_CHECKOUT_HOURS = [6, 12, 24];
const DEFAULT_AUTO_HOURS = 6;
const HOUR_MS = 60 * 60 * 1000;

function snapshot(plan) {
  return { name: plan.name, durationDays: plan.durationDays, price: plan.price, currency: plan.currency };
}

async function activePlanForGym(planId, gymId) {
  const plan = await MembershipPlan.findOne({ _id: planId, gym: gymId, isActive: true }).lean();
  if (!plan) throw ApiError.badRequest('Selected plan is not available', [{ field: 'planId', message: 'Plan not available' }]);
  return plan;
}

/* ============================ Requests ============================ */
export async function requestMembership(user, gymId, { planId, message }) {
  const gym = await Gym.findOne({ _id: gymId, status: 'approved' }).lean();
  if (!gym) throw ApiError.notFound('Gym not found');
  if (sameId(gym.owner, user.id)) throw ApiError.badRequest('You cannot request a membership at your own gym');
  const plan = planId ? await activePlanForGym(planId, gymId) : null;

  try {
    // Requests are always created as pending; only the gym owner can activate a membership.
    const membership = await GymMembership.create({
      member: user.id,
      gym: gymId,
      plan: plan?._id,
      planSnapshot: plan ? snapshot(plan) : undefined,
      status: 'pending',
      requestMessage: message,
      history: [{ action: 'requested', status: 'pending', by: user._id, note: message }],
    });
    await notify({
      userId: gym.owner,
      type: 'membership.requested',
      category: 'membership',
      title: 'New membership request',
      body: `${user.name} requested to join ${gym.name}${plan ? ` (${plan.name})` : ''}.`,
      link: '/app/gym/requests',
    });
    return membership;
  } catch (err) {
    if (err?.code === 11000) throw ApiError.conflict('You already have a pending or active membership at this gym');
    throw err;
  }
}

export async function listMyMemberships(userId) {
  await expireMemberships({ member: userId });
  await autoCloseVisits({ member: userId });
  const [items, openVisits, profile] = await Promise.all([
    GymMembership.find({ member: userId }).sort({ isOpen: -1, createdAt: -1 }).populate('gym', 'name logo address.city address.line1 contactPhone').lean({ virtuals: false }),
    Attendance.find({ member: userId, checkedOutAt: null }).sort({ checkedInAt: -1 }).select('membership checkedInAt').lean(),
    UserProfile.findOne({ user: userId }).select('gymAutoCheckoutHours').lean(),
  ]);
  const openByMembership = new Map();
  for (const visit of openVisits) {
    const key = String(visit.membership);
    if (!openByMembership.has(key)) openByMembership.set(key, { _id: visit._id, checkedInAt: visit.checkedInAt });
  }
  const autoCheckoutHours = hoursFor(profile);
  return items.map(({ payments, ...m }) => {
    const paid = (payments || []).filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0);
    return { ...m, paymentSummary: { paid, due: m.planSnapshot?.price ?? 0 }, openVisit: openByMembership.get(String(m._id)) || null, autoCheckoutHours };
  });
}

/** Loads a membership the user may manage: the gym owner, or the member for read access. */
async function loadForOwner(userId, membershipId) {
  const membership = await GymMembership.findById(membershipId);
  if (!membership) throw ApiError.notFound('Membership not found');
  const gym = await getOwnedGym(userId, membership.gym);
  return { membership, gym };
}

export async function getMembership(user, membershipId) {
  const membership = await GymMembership.findById(membershipId).populate('gym', 'name owner logo').populate('member', 'name email');
  if (!membership) throw ApiError.notFound('Membership not found');
  const isMember = sameId(membership.member._id, user.id);
  const isOwner = sameId(membership.gym.owner, user.id);
  if (!isMember && !isOwner) throw ApiError.notFound('Membership not found');
  return membership.toJSON();
}

function activate(membership, plan, startDate, actorId, action, note) {
  const start = startDate || new Date();
  membership.plan = plan._id;
  membership.planSnapshot = snapshot(plan);
  membership.startDate = start;
  membership.endDate = addDays(start, plan.durationDays);
  membership.status = 'active';
  membership.passId = membership.passId || randomToken(18);
  membership.history.push({ action, status: 'active', by: actorId, note });
}

export async function updateMembershipStatus(user, membershipId, { action, planId, startDate, note }) {
  const membership = await GymMembership.findById(membershipId).select('+passId');
  if (!membership) throw ApiError.notFound('Membership not found');
  const isMember = sameId(membership.member, user.id);

  // Members may only withdraw their own pending request or cancel their membership.
  if (isMember && action === 'cancel' && !(await Gym.exists({ _id: membership.gym, owner: user.id }))) {
    if (!['pending', 'active'].includes(membership.status)) throw ApiError.badRequest('This membership cannot be cancelled');
    membership.status = 'cancelled';
    membership.passId = undefined;
    membership.history.push({ action: 'cancelled_by_member', status: 'cancelled', by: user._id, note });
    await membership.save();
    const gym = await Gym.findById(membership.gym).select('owner name').lean();
    await notify({ userId: gym.owner, type: 'membership.cancelled', category: 'membership', title: 'Membership cancelled by member', body: `${user.name} cancelled at ${gym.name}.`, link: '/app/gym/members' });
    return membership.toJSON();
  }

  const gym = await getOwnedGym(user.id, membership.gym);
  const transitions = {
    approve: ['pending'],
    reject: ['pending'],
    cancel: ['pending', 'active', 'suspended'],
    suspend: ['active'],
    reactivate: ['suspended', 'expired', 'cancelled'],
  };
  if (!transitions[action].includes(membership.status)) {
    throw ApiError.badRequest(`Cannot ${action} a membership that is ${membership.status}`);
  }

  let memberMessage;
  if (action === 'approve' || action === 'reactivate') {
    const chosen = planId || membership.plan;
    if (!chosen) throw ApiError.badRequest('Assign a membership plan before activating', [{ field: 'planId', message: 'Plan required' }]);
    const plan = await activePlanForGym(chosen, gym._id);
    if (action === 'reactivate' && membership.status === 'suspended' && membership.endDate > new Date()) {
      membership.status = 'active';
      membership.history.push({ action: 'reactivated', status: 'active', by: user._id, note });
    } else {
      if (action === 'reactivate') {
        const conflict = await GymMembership.exists({ _id: { $ne: membership._id }, member: membership.member, gym: gym._id, isOpen: true });
        if (conflict) throw ApiError.conflict('This member already has an open membership at this gym');
      }
      activate(membership, plan, startDate, user._id, action === 'approve' ? 'approved' : 'reactivated', note);
    }
    memberMessage = { title: `Your membership at ${gym.name} is active`, type: 'membership.approved' };
  } else if (action === 'reject') {
    membership.status = 'rejected';
    membership.history.push({ action: 'rejected', status: 'rejected', by: user._id, note });
    memberMessage = { title: `Your membership request at ${gym.name} was declined`, type: 'membership.rejected' };
  } else if (action === 'cancel') {
    membership.status = 'cancelled';
    membership.passId = undefined;
    membership.history.push({ action: 'cancelled', status: 'cancelled', by: user._id, note });
    memberMessage = { title: `Your membership at ${gym.name} was cancelled`, type: 'membership.cancelled' };
  } else if (action === 'suspend') {
    membership.status = 'suspended';
    membership.history.push({ action: 'suspended', status: 'suspended', by: user._id, note });
    memberMessage = { title: `Your membership at ${gym.name} was suspended`, type: 'membership.suspended' };
  }

  await membership.save();
  await notify({
    userId: membership.member,
    type: memberMessage.type,
    category: 'membership',
    title: memberMessage.title,
    body: note,
    link: '/app/memberships',
    email:
      membership.status === 'active' && ['approve', 'reactivate'].includes(action)
        ? { template: 'membershipConfirmation', data: { gymName: gym.name, planName: membership.planSnapshot.name, endDate: membership.endDate } }
        : undefined,
  });
  return membership.toJSON();
}

export async function renewMembership(user, membershipId, { planId, payment, note }) {
  const { membership, gym } = await loadForOwner(user.id, membershipId);
  if (!['active', 'expired'].includes(membership.status)) throw ApiError.badRequest('Only active or expired memberships can be renewed');
  if (membership.status === 'expired') {
    const conflict = await GymMembership.exists({ _id: { $ne: membership._id }, member: membership.member, gym: gym._id, isOpen: true });
    if (conflict) throw ApiError.conflict('This member already has an open membership at this gym');
  }
  const plan = await activePlanForGym(planId || membership.plan, gym._id);
  const base = membership.status === 'active' && membership.endDate > new Date() ? membership.endDate : new Date();
  if (membership.status === 'expired') membership.startDate = base;
  membership.plan = plan._id;
  membership.planSnapshot = snapshot(plan);
  membership.endDate = addDays(base, plan.durationDays);
  membership.status = 'active';
  membership.renewalReminderSentAt = undefined;
  if (!membership.passId) {
    const withPass = await GymMembership.findById(membership._id).select('+passId').lean();
    membership.passId = withPass?.passId || randomToken(18);
  }
  if (payment) membership.payments.push({ ...payment, recordedBy: user._id });
  membership.history.push({ action: 'renewed', status: 'active', by: user._id, note: note || `Renewed with ${plan.name}` });
  await membership.save();
  await notify({
    userId: membership.member,
    type: 'membership.renewed',
    category: 'membership',
    title: `Your ${gym.name} membership was renewed`,
    body: `Valid until ${membership.endDate.toDateString()}.`,
    link: '/app/memberships',
    email: { template: 'membershipConfirmation', data: { gymName: gym.name, planName: plan.name, endDate: membership.endDate } },
  });
  return membership.toJSON();
}

export async function addPayment(user, membershipId, payment) {
  const { membership } = await loadForOwner(user.id, membershipId);
  membership.payments.push({ ...payment, recordedBy: user._id });
  membership.history.push({ action: 'payment_recorded', by: user._id, note: `${payment.amount} via ${payment.method} (${payment.status})` });
  await membership.save();
  return membership.toJSON();
}

export async function updatePayment(user, membershipId, paymentId, { status, note }) {
  const { membership } = await loadForOwner(user.id, membershipId);
  const payment = membership.payments.id(paymentId);
  if (!payment) throw ApiError.notFound('Payment not found');
  payment.status = status;
  if (note) payment.note = note;
  membership.history.push({ action: 'payment_updated', by: user._id, note: `Payment marked ${status}` });
  await membership.save();
  return membership.toJSON();
}

/* ============================ QR pass & attendance ============================ */
function signPass(passId, exp) {
  return hmac(env.QR_TOKEN_SECRET, `v1.${passId}.${exp}`);
}

/**
 * Issues a short-lived signed pass token. The token contains only a random pass identifier and
 * an expiry; it carries no personal data or database ids and is useless after it expires.
 */
export async function getPass(userId, membershipId) {
  const membership = await GymMembership.findOne({ _id: membershipId, member: userId }).select('+passId').populate('gym', 'name logo');
  if (!membership) throw ApiError.notFound('Membership not found');
  if (membership.status !== 'active' || !membership.endDate || membership.endDate < new Date()) {
    throw ApiError.badRequest('A digital pass is only available for active memberships');
  }
  if (!membership.passId) {
    membership.passId = randomToken(18);
    await membership.save();
  }
  const exp = Math.floor(Date.now() / 1000) + PASS_TOKEN_TTL_SECONDS;
  const token = `FS1.${membership.passId}.${exp}.${signPass(membership.passId, exp)}`;
  const qrDataUrl = await QRCode.toDataURL(token, { margin: 1, width: 320, errorCorrectionLevel: 'M', color: { dark: '#0a0a0a', light: '#ffffff' } });
  return {
    token,
    qrDataUrl,
    expiresAt: new Date(exp * 1000),
    membership: { _id: membership._id, gym: membership.gym, planSnapshot: membership.planSnapshot, endDate: membership.endDate },
  };
}

function parsePassToken(token) {
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'FS1') throw ApiError.badRequest('This is not a valid WellStreak pass');
  const [, passId, expRaw, sig] = parts;
  const exp = Number(expRaw);
  if (!Number.isInteger(exp) || !safeEqual(sig, signPass(passId, exp))) throw ApiError.badRequest('This pass could not be verified');
  if (exp * 1000 < Date.now()) throw ApiError.badRequest('This pass has expired. Ask the member to refresh their pass.');
  return passId;
}

function hoursFor(profile) {
  return AUTO_CHECKOUT_HOURS.includes(profile?.gymAutoCheckoutHours) ? profile.gymAutoCheckoutHours : DEFAULT_AUTO_HOURS;
}

function visitMinutes(from, to) {
  return Math.max(0, Math.round((new Date(to) - new Date(from)) / 60000));
}

async function membershipFromPass(user, gymId, token) {
  const gym = await getOwnedGym(user.id, gymId);
  if (gym.status !== 'approved') throw ApiError.forbidden('Check-ins are available once your gym is approved');
  const membership = await GymMembership.findOne({ passId: parsePassToken(token) }).select('+passId').populate('member', 'name');
  if (!membership) throw ApiError.notFound('Membership not found for this pass');
  if (!sameId(membership.gym, gym._id)) throw ApiError.forbidden('This pass belongs to a different gym');
  return { gym, membership };
}

function visitPayload(attendance, membership, extra = {}) {
  return {
    attendance,
    member: { name: membership.member?.name || membership.memberName },
    membership: { planName: membership.planSnapshot?.name, endDate: membership.endDate },
    minutes: attendance.checkedOutAt ? visitMinutes(attendance.checkedInAt, attendance.checkedOutAt) : null,
    ...extra,
  };
}

/** Closes visits that have run past the member's limit. The checkout time is the limit, not when the job happened to run. */
export async function autoCloseVisits(scope = {}) {
  const now = new Date();
  const open = await Attendance.find({ ...scope, checkedOutAt: null, checkedInAt: { $lte: new Date(now.getTime() - DEFAULT_AUTO_HOURS * HOUR_MS) } })
    .select('member checkedInAt')
    .limit(500);
  if (!open.length) return 0;
  const memberIds = [...new Set(open.map((visit) => String(visit.member)))];
  const profiles = await UserProfile.find({ user: { $in: memberIds } }).select('user gymAutoCheckoutHours').lean();
  const hoursOf = new Map(profiles.map((profile) => [String(profile.user), hoursFor(profile)]));
  let closed = 0;
  for (const visit of open) {
    const hours = hoursOf.get(String(visit.member)) ?? DEFAULT_AUTO_HOURS;
    const dueAt = new Date(visit.checkedInAt.getTime() + hours * HOUR_MS);
    if (dueAt > now) continue;
    const claimed = await Attendance.updateOne({ _id: visit._id, checkedOutAt: null }, { $set: { checkedOutAt: dueAt, checkOutMethod: 'auto' } });
    if (!claimed.modifiedCount) continue;
    closed += 1;
    await notify({
      userId: visit.member,
      type: 'attendance.auto_checkout',
      category: 'membership',
      title: 'Your gym visit was checked out automatically',
      body: `No checkout was recorded, so the visit was closed after ${hours} hours.`,
      link: '/app/memberships',
    });
  }
  return closed;
}

export async function setAutoCheckoutHours(userId, hours) {
  if (!AUTO_CHECKOUT_HOURS.includes(hours)) throw ApiError.badRequest('Choose 6, 12 or 24 hours');
  await UserProfile.updateOne({ user: userId }, { $set: { gymAutoCheckoutHours: hours } }, { upsert: true, setDefaultsOnInsert: true });
  return { hours };
}

export async function checkIn(user, { gymId, token }) {
  const { gym, membership } = await membershipFromPass(user, gymId, token);
  const now = new Date();
  if (membership.status !== 'active') throw ApiError.forbidden(`Membership is ${membership.status}`);
  if (membership.startDate && membership.startDate > now) throw ApiError.forbidden('Membership has not started yet');
  if (!membership.endDate || membership.endDate < now) throw ApiError.forbidden('Membership has expired');

  await autoCloseVisits({ member: membership.member._id });
  const openVisit = await Attendance.findOne({
    membership: membership._id,
    checkedOutAt: null,
    checkedInAt: { $gte: new Date(now.getTime() - SAME_VISIT_MS) },
  })
    .sort({ checkedInAt: -1 })
    .select('_id checkedInAt')
    .lean();
  if (openVisit) return visitPayload(openVisit, membership, { sameVisit: true });

  // A scan after the same-visit window starts a new visit, so the earlier open one ends here.
  await Attendance.updateMany({ membership: membership._id, checkedOutAt: null }, { $set: { checkedOutAt: now, checkOutMethod: 'auto' } });
  const attendance = await Attendance.create({
    membership: membership._id,
    member: membership.member._id,
    gym: gym._id,
    dayKey: dateKeyInZone(now, gym.timezone || 'UTC'),
    checkedInAt: now,
    checkedInBy: user._id,
  });
  return visitPayload(attendance, membership, { sameVisit: false });
}

export async function checkOut(user, { gymId, token, attendanceId }) {
  if (!token && !attendanceId) throw ApiError.badRequest('Scan a pass or choose someone who is inside');
  const gym = await getOwnedGym(user.id, gymId);
  if (gym.status !== 'approved') throw ApiError.forbidden('Check-ins are available once your gym is approved');
  await autoCloseVisits({ gym: gym._id });

  let visit;
  let membership;
  if (attendanceId) {
    visit = await Attendance.findOne({ _id: attendanceId, gym: gym._id, checkedOutAt: null }).populate('member', 'name');
    if (!visit) throw ApiError.badRequest('That member is not checked in');
    membership = { member: visit.member, planSnapshot: {} };
  } else {
    const found = await membershipFromPass(user, gymId, token);
    membership = found.membership;
    visit = await Attendance.findOne({ membership: membership._id, gym: gym._id, checkedOutAt: null }).sort({ checkedInAt: -1 });
    if (!visit) throw ApiError.badRequest(`${membership.member.name} is not checked in`);
  }

  const now = new Date();
  visit.checkedOutAt = now;
  visit.checkedOutBy = user._id;
  visit.checkOutMethod = 'qr';
  await visit.save();
  return visitPayload(visit, membership);
}

export async function checkOutMine(userId, membershipId) {
  await autoCloseVisits({ member: userId });
  const membership = await GymMembership.findOne({ _id: membershipId, member: userId }).populate('gym', 'name');
  if (!membership) throw ApiError.notFound('Membership not found');
  const visit = await Attendance.findOne({ membership: membership._id, member: userId, checkedOutAt: null }).sort({ checkedInAt: -1 });
  if (!visit) throw ApiError.badRequest('You are not checked in');
  visit.checkedOutAt = new Date();
  visit.checkedOutBy = userId;
  visit.checkOutMethod = 'self';
  await visit.save();
  return { attendance: visit, minutes: visitMinutes(visit.checkedInAt, visit.checkedOutAt), gym: { name: membership.gym?.name } };
}

export async function attendanceHistory(userId, query) {
  await autoCloseVisits({ member: userId });
  const filter = { member: userId };
  if (query.gymId) filter.gym = query.gymId;
  if (query.from || query.to) filter.checkedInAt = { ...(query.from && { $gte: query.from }), ...(query.to && { $lte: query.to }) };
  const result = await paginate(Attendance, filter, { page: query.page, limit: query.limit, sort: { checkedInAt: -1 }, populate: [{ path: 'gym', select: 'name' }] });
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const memberId = new mongoose.Types.ObjectId(String(userId));
  const [summary, profile] = await Promise.all([
    Attendance.aggregate([
      { $match: { member: memberId, checkedOutAt: { $ne: null }, checkedInAt: { $gte: since } } },
      { $group: { _id: null, minutes: { $sum: { $divide: [{ $subtract: ['$checkedOutAt', '$checkedInAt'] }, 60000] } }, visits: { $sum: 1 } } },
    ]),
    UserProfile.findOne({ user: userId }).select('gymAutoCheckoutHours').lean(),
  ]);
  result.meta.summary = {
    days: 30,
    minutes: Math.round(summary[0]?.minutes || 0),
    visits: summary[0]?.visits || 0,
    autoCheckoutHours: hoursFor(profile),
  };
  return result;
}

/* ============================ Scheduled maintenance ============================ */
/** Closes memberships whose period has ended. Optional scope limits the sweep to one gym or member. */
export async function expireMemberships(scope = {}) {
  const now = new Date();
  const due = await GymMembership.find({ ...scope, status: 'active', endDate: { $lt: now } }).populate('gym', 'name').limit(1000);
  let expired = 0;
  for (const m of due) {
    const claimed = await GymMembership.findOneAndUpdate(
      { _id: m._id, status: 'active' },
      {
        $set: { status: 'expired', isOpen: false },
        $unset: { passId: '' },
        $push: { history: { action: 'expired', status: 'expired', at: now } },
      },
    );
    if (!claimed) continue;
    expired += 1;
    await notify({ userId: m.member, type: 'membership.expired', category: 'membership', title: `Your ${m.gym?.name || 'gym'} membership has expired`, link: '/app/memberships' });
  }
  return expired;
}

export async function sendRenewalReminders(daysAhead) {
  const now = new Date();
  const due = await GymMembership.find({
    status: 'active',
    endDate: { $gte: now, $lte: addDays(now, daysAhead) },
    renewalReminderSentAt: null,
  })
    .populate('gym', 'name')
    .limit(1000);
  for (const m of due) {
    m.renewalReminderSentAt = now;
    await m.save();
    await notify({
      userId: m.member,
      type: 'membership.renewal_reminder',
      category: 'membership',
      title: `Your ${m.gym?.name} membership expires soon`,
      body: `Expires on ${m.endDate.toDateString()}.`,
      link: '/app/memberships',
      email: { template: 'membershipRenewalReminder', data: { gymName: m.gym?.name, endDate: m.endDate } },
    });
  }
  return due.length;
}
