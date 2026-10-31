import { withTransaction } from '../config/db.js';
import { ROLES } from '../constants/index.js';
import {
  AuditLog,
  Booking,
  Gym,
  GymMembership,
  NutritionistProfile,
  ProfessionalVerification,
  Report,
  TrainerProfile,
  User,
  professionalModel,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex, paginate } from '../utils/pagination.js';
import { addDays } from '../utils/time.js';
import { sameId } from './access.service.js';
import { audit } from './audit.service.js';
import { revokeAllSessions } from './auth.service.js';
import { notify } from './notification.service.js';

export async function dashboard() {
  const since30 = addDays(new Date(), -30);
  const [roleCounts, statusCounts, gymCounts, pendingVerifications, openReports, activeMemberships, bookings30, signups] = await Promise.all([
    User.aggregate([{ $unwind: '$roles' }, { $group: { _id: '$roles', count: { $sum: 1 } } }]),
    User.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Gym.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ProfessionalVerification.countDocuments({ status: 'pending' }),
    Report.countDocuments({ status: { $in: ['open', 'reviewing'] } }),
    GymMembership.countDocuments({ status: 'active' }),
    Booking.countDocuments({ createdAt: { $gte: since30 } }),
    User.aggregate([
      { $match: { createdAt: { $gte: since30 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, date: '$_id', count: 1 } },
    ]),
  ]);
  const toMap = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));
  return {
    usersByRole: toMap(roleCounts),
    usersByStatus: toMap(statusCounts),
    gymsByStatus: toMap(gymCounts),
    pendingVerifications,
    openReports,
    activeMemberships,
    bookingsLast30Days: bookings30,
    signups,
  };
}

/* ============================ Users ============================ */
export function listUsers({ page, limit, q, role, status }) {
  const filter = {};
  if (q) filter.$or = [{ name: { $regex: escapeRegex(q), $options: 'i' } }, { email: { $regex: escapeRegex(q), $options: 'i' } }];
  if (role) filter.roles = role;
  if (status) filter.status = status;
  return paginate(User, filter, { page, limit, sort: { createdAt: -1 } });
}

export async function getUser(id) {
  const user = await User.findById(id).lean();
  if (!user) throw ApiError.notFound('User not found');
  const [gyms, trainer, nutritionist, reports] = await Promise.all([
    Gym.find({ owner: id }).select('name status').lean(),
    TrainerProfile.findOne({ user: id }).select('verificationStatus').lean(),
    NutritionistProfile.findOne({ user: id }).select('verificationStatus').lean(),
    Report.countDocuments({ targetType: 'user', targetId: id }),
  ]);
  // Administrators see account metadata only, never personal health records.
  delete user.passwordHash;
  delete user.tokenVersion;
  return { user, gyms, trainer, nutritionist, reports };
}

export async function setUserStatus(req, id, { status, reason }) {
  if (sameId(id, req.user.id)) throw ApiError.badRequest('You cannot change your own account status');
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  if (user.roles.includes(ROLES.ADMIN)) throw ApiError.forbidden('Administrator accounts cannot be suspended from the dashboard');
  user.status = status;
  user.statusReason = reason;
  await user.save();
  if (status === 'suspended') await revokeAllSessions(user._id);
  await audit(req, status === 'suspended' ? 'user.suspended' : 'user.reactivated', { targetType: 'user', targetId: user._id, metadata: { reason } });
  if (status === 'active') {
    await notify({ userId: user._id, type: 'account.reactivated', category: 'account', title: 'Your account has been reactivated' });
  }
  return user;
}

/* ============================ Gyms ============================ */
export function listGyms({ page, limit, status, q }) {
  const filter = {};
  if (status) filter.status = status;
  if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
  return paginate(Gym, filter, { page, limit, sort: { 'verification.submittedAt': 1 }, populate: [{ path: 'owner', select: 'name email' }] });
}

export async function reviewGym(req, id, { action, note }) {
  const gym = await Gym.findById(id);
  if (!gym) throw ApiError.notFound('Gym not found');
  const allowed = {
    approve: ['pending', 'rejected'],
    reject: ['pending'],
    request_info: ['pending'],
    suspend: ['approved'],
    reinstate: ['suspended'],
  };
  if (!allowed[action].includes(gym.status)) throw ApiError.badRequest(`Cannot ${action.replace('_', ' ')} a gym that is ${gym.status}`);
  if (['reject', 'request_info', 'suspend'].includes(action) && !note) {
    throw ApiError.badRequest('A note explaining the decision is required', [{ field: 'note', message: 'Required' }]);
  }

  const next = { approve: 'approved', reject: 'rejected', request_info: 'pending', suspend: 'suspended', reinstate: 'approved' }[action];
  gym.status = next;
  gym.verification.reviewedAt = new Date();
  gym.verification.reviewedBy = req.user._id;
  gym.verification.reviewNote = note;
  if (action === 'request_info') {
    gym.verification.infoRequest = note;
    gym.verification.infoRequestedAt = new Date();
  } else {
    gym.verification.infoRequest = undefined;
  }
  gym.verification.history.push({ action, status: next, note, by: req.user._id });
  await gym.save();
  await audit(req, `gym.${action}`, { targetType: 'gym', targetId: gym._id, metadata: { note } });

  const emailStatus = action === 'request_info' ? 'more_info' : next;
  await notify({
    userId: gym.owner,
    type: `gym.${action}`,
    category: 'gym',
    title: `${gym.name}: ${{ approve: 'approved', reject: 'rejected', request_info: 'more information requested', suspend: 'suspended', reinstate: 'reinstated' }[action]}`,
    body: note,
    link: '/app/gym/profile',
    email: { template: 'gymVerificationDecision', data: { gymName: gym.name, status: emailStatus, note } },
  });
  return gym;
}

/* ============================ Professional verification ============================ */
export function listVerifications({ page, limit, status, type }) {
  const filter = {};
  if (status) filter.status = status;
  if (type) filter.professionalType = type;
  return paginate(ProfessionalVerification, filter, { page, limit, sort: { updatedAt: 1 }, populate: [{ path: 'user', select: 'name email' }] });
}

export async function getVerification(id) {
  const v = await ProfessionalVerification.findById(id).populate('user', 'name email createdAt').lean();
  if (!v) throw ApiError.notFound('Verification request not found');
  const profile = await professionalModel(v.professionalType).findOne({ user: v.user._id }).lean();
  return { verification: v, profile };
}

export async function reviewVerification(req, id, { action, note }) {
  const v = await ProfessionalVerification.findById(id);
  if (!v) throw ApiError.notFound('Verification request not found');
  if (!['pending', 'more_info_requested'].includes(v.status) && action !== 'approve') throw ApiError.badRequest('This request has already been decided');
  if (action !== 'approve' && !note) throw ApiError.badRequest('A note explaining the decision is required', [{ field: 'note', message: 'Required' }]);
  const status = { approve: 'approved', reject: 'rejected', request_info: 'more_info_requested' }[action];

  await withTransaction(async (session) => {
    v.status = status;
    v.reviewNote = note;
    v.reviewedBy = req.user._id;
    v.reviewedAt = new Date();
    v.history.push({ action, status, note, by: req.user._id });
    await v.save({ session });
    await professionalModel(v.professionalType).updateOne(
      { user: v.user },
      { $set: { verificationStatus: status, ...(status === 'approved' ? { verifiedAt: new Date() } : {}) } },
      { session },
    );
  });
  await audit(req, `verification.${action}`, { targetType: v.professionalType, targetId: v.user, metadata: { note } });
  await notify({
    userId: v.user,
    type: `verification.${status}`,
    category: 'verification',
    title: `Your ${v.professionalType} profile: ${status.replace(/_/g, ' ')}`,
    body: note,
    link: `/app/${v.professionalType}/profile`,
    email: { template: 'professionalVerificationDecision', data: { professionalType: v.professionalType, status, note } },
  });
  return v;
}

export async function listProfessionals(type, { page, limit, status, q }) {
  const Model = professionalModel(type);
  const filter = {};
  if (status) filter.verificationStatus = status;
  if (q) {
    const users = await User.find({ name: { $regex: escapeRegex(q), $options: 'i' } }).select('_id').limit(500).lean();
    filter.user = { $in: users.map((u) => u._id) };
  }
  return paginate(Model, filter, { page, limit, sort: { updatedAt: -1 }, populate: [{ path: 'user', select: 'name email status' }] });
}

export async function setProfessionalStatus(req, type, userId, { status, note }) {
  const profile = await professionalModel(type).findOne({ user: userId });
  if (!profile) throw ApiError.notFound('Profile not found');
  if (status === 'suspended' && profile.verificationStatus !== 'approved') throw ApiError.badRequest('Only approved profiles can be suspended');
  if (status === 'approved' && profile.verificationStatus !== 'suspended') throw ApiError.badRequest('Only suspended profiles can be reinstated here');
  profile.verificationStatus = status;
  await profile.save();
  await audit(req, `${type}.${status === 'suspended' ? 'suspended' : 'reinstated'}`, { targetType: type, targetId: userId, metadata: { note } });
  await notify({ userId, type: `verification.${status}`, category: 'verification', title: `Your ${type} profile was ${status === 'suspended' ? 'suspended' : 'reinstated'}`, body: note, link: `/app/${type}/profile` });
  return profile;
}

/* ============================ Reports ============================ */
export async function createReport(user, body) {
  const exists = {
    user: () => User.exists({ _id: body.targetId }),
    gym: () => Gym.exists({ _id: body.targetId }),
    trainer: () => TrainerProfile.exists({ user: body.targetId }),
    nutritionist: () => NutritionistProfile.exists({ user: body.targetId }),
  }[body.targetType];
  if (!(await exists())) throw ApiError.notFound('Reported item not found');
  return Report.create({ ...body, reporter: user.id });
}

export function listReports({ page, limit, status }) {
  return paginate(Report, status ? { status } : {}, { page, limit, sort: { createdAt: -1 }, populate: [{ path: 'reporter', select: 'name email' }] });
}

export async function updateReport(req, id, { status, resolutionNote }) {
  const report = await Report.findById(id);
  if (!report) throw ApiError.notFound('Report not found');
  report.status = status;
  report.resolutionNote = resolutionNote;
  if (['resolved', 'dismissed'].includes(status)) {
    report.resolvedBy = req.user._id;
    report.resolvedAt = new Date();
  }
  await report.save();
  await audit(req, `report.${status}`, { targetType: 'report', targetId: report._id, metadata: { resolutionNote } });
  return report;
}

export function listAuditLogs({ page, limit, action, actor }) {
  const filter = {};
  if (action) filter.action = { $regex: `^${escapeRegex(action)}` };
  if (actor) filter.actor = actor;
  return paginate(AuditLog, filter, { page, limit, sort: { createdAt: -1 }, populate: [{ path: 'actor', select: 'name email' }] });
}
