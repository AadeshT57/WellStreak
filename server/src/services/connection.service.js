import { withTransaction } from '../config/db.js';
import { SCOPES } from '../constants/index.js';
import { Connection, DataAccessGrant, Gym, User, professionalModel } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { paginate } from '../utils/pagination.js';
import { getOwnedGym, sameId } from './access.service.js';
import { notify } from './notification.service.js';

const PRO_TYPE = { member_trainer: 'trainer', member_nutritionist: 'nutritionist', trainer_gym: 'trainer', nutritionist_gym: 'nutritionist' };
const isClientType = (type) => type === 'member_trainer' || type === 'member_nutritionist';
const label = (proType) => (proType === 'trainer' ? 'trainer' : 'nutritionist');

const DEFAULT_SCOPES = {
  trainer: [SCOPES.WORKOUTS_READ, SCOPES.WEIGHT_READ, SCOPES.GOALS_READ, SCOPES.PLANS_READ, SCOPES.NOTES_WRITE],
  nutritionist: [SCOPES.NUTRITION_READ, SCOPES.WEIGHT_READ, SCOPES.GOALS_READ, SCOPES.PLANS_READ, SCOPES.NOTES_WRITE],
};
export const defaultScopesFor = (proType) => DEFAULT_SCOPES[proType];

async function assertApprovedProfessional(userId, proType) {
  const user = await User.findOne({ _id: userId, status: 'active', roles: proType }).select('name').lean();
  const profile = user && (await professionalModel(proType).findOne({ user: userId, verificationStatus: 'approved' }).select('_id').lean());
  if (!user || !profile) throw ApiError.notFound(`${proType === 'trainer' ? 'Trainer' : 'Nutritionist'} not found`);
  return user;
}

async function create(doc, conflictMessage) {
  try {
    return await Connection.create(doc);
  } catch (err) {
    if (err?.code === 11000) throw ApiError.conflict(conflictMessage);
    throw err;
  }
}

/* ============================ Requests ============================ */

/** Member -> professional, or professional -> gym. */
export async function requestConnection(user, { type, professionalId, gymId, message, permissions }) {
  const proType = PRO_TYPE[type];

  if (isClientType(type)) {
    if (!professionalId) throw ApiError.badRequest('professionalId is required');
    if (sameId(professionalId, user.id)) throw ApiError.badRequest('You cannot connect with yourself');
    const pro = await assertApprovedProfessional(professionalId, proType);
    const connection = await create(
      {
        type,
        initiatedBy: user.id,
        member: user.id,
        professional: professionalId,
        message,
        requestedPermissions: permissions?.length ? permissions : DEFAULT_SCOPES[proType],
      },
      `You already have a pending or active connection with this ${label(proType)}`,
    );
    await notify({
      userId: pro._id,
      type: `connection.${proType}_requested`,
      category: 'connection',
      title: `New client request from ${user.name}`,
      body: message,
      link: `/app/${proType}/clients`,
    });
    return connection;
  }

  // Professional requesting association with a gym.
  if (!user.roles.includes(proType)) throw ApiError.forbidden(`Only ${label(proType)}s can request this association`);
  if (!gymId) throw ApiError.badRequest('gymId is required');
  const gym = await Gym.findOne({ _id: gymId, status: 'approved' }).select('owner name').lean();
  if (!gym) throw ApiError.notFound('Gym not found');
  const connection = await create(
    { type, initiatedBy: user.id, professional: user.id, gym: gym._id, message },
    'You already have a pending or active association with this gym',
  );
  await notify({
    userId: gym.owner,
    type: `connection.gym_${proType}_requested`,
    category: 'connection',
    title: `${user.name} wants to join ${gym.name} as a ${label(proType)}`,
    body: message,
    link: '/app/gym/trainers',
  });
  return connection;
}

/** Gym owner invites a registered professional (looked up by email) to associate with the gym. */
export async function inviteProfessionalToGym(owner, gymId, { email, professionalType, message }) {
  const gym = await getOwnedGym(owner.id, gymId);
  if (gym.status !== 'approved') throw ApiError.forbidden('Your gym must be approved before inviting professionals');
  const pro = await User.findOne({ email, status: 'active', roles: professionalType }).select('name').lean();
  if (!pro) throw ApiError.notFound(`No ${label(professionalType)} account found with that email`);
  const connection = await create(
    { type: `${professionalType}_gym`, initiatedBy: owner.id, professional: pro._id, gym: gym._id, message },
    'This professional already has a pending or active association with your gym',
  );
  await notify({
    userId: pro._id,
    type: 'connection.gym_invite',
    category: 'connection',
    title: `${gym.name} invited you to join as a ${label(professionalType)}`,
    body: message,
    link: '/app/connections',
  });
  return connection;
}

export async function loadGymConnection(ownerId, gymId, connectionId) {
  await getOwnedGym(ownerId, gymId);
  const connection = await Connection.findOne({ _id: connectionId, gym: gymId });
  if (!connection) throw ApiError.notFound('Association not found');
  return connection;
}

/* ============================ Listing ============================ */
export async function listConnections(user, { type, status, page, limit }) {
  const ownedGyms = await Gym.find({ owner: user.id }).distinct('_id');
  const filter = { $or: [{ member: user.id }, { professional: user.id }, ...(ownedGyms.length ? [{ gym: { $in: ownedGyms } }] : [])] };
  if (type) filter.type = type;
  if (status) filter.status = status;
  const result = await paginate(Connection, filter, {
    page,
    limit,
    sort: { updatedAt: -1 },
    select: '-notes',
    populate: [
      { path: 'member', select: 'name' },
      { path: 'professional', select: 'name' },
      { path: 'gym', select: 'name logo' },
    ],
  });
  result.items = result.items.map((c) => ({ ...c, viewer: viewerRole(c, user.id, ownedGyms), canRespond: canRespond(c, user.id, ownedGyms) }));
  return result;
}

function viewerRole(c, userId, ownedGyms) {
  if (sameId(c.member?._id ?? c.member, userId)) return 'member';
  if (sameId(c.professional?._id ?? c.professional, userId)) return 'professional';
  if (c.gym && ownedGyms.some((g) => sameId(g, c.gym?._id ?? c.gym))) return 'gym_owner';
  return null;
}

function canRespond(c, userId, ownedGyms) {
  if (c.status !== 'pending') return false;
  const role = viewerRole(c, userId, ownedGyms);
  if (isClientType(c.type)) return role === 'professional';
  const initiatedByPro = sameId(c.initiatedBy, c.professional?._id ?? c.professional);
  return initiatedByPro ? role === 'gym_owner' : role === 'professional';
}

async function loadForParty(userId, id) {
  const connection = await Connection.findById(id);
  if (!connection) throw ApiError.notFound('Connection not found');
  const ownedGyms = connection.gym ? await Gym.find({ _id: connection.gym, owner: userId }).distinct('_id') : [];
  const role = viewerRole(connection, userId, ownedGyms);
  if (!role) throw ApiError.notFound('Connection not found');
  return { connection, role, ownedGyms };
}

/* ============================ Respond / end ============================ */
export async function respond(user, id, { action }) {
  const { connection, ownedGyms } = await loadForParty(user.id, id);
  if (!canRespond(connection, user.id, ownedGyms)) throw ApiError.forbidden('You cannot respond to this connection');
  const proType = PRO_TYPE[connection.type];

  if (action === 'reject') {
    connection.status = 'rejected';
    connection.rejectedAt = new Date();
    connection.endedBy = user._id;
    await connection.save();
  } else {
    await withTransaction(async (session) => {
      connection.status = 'accepted';
      connection.acceptedAt = new Date();
      if (isClientType(connection.type)) {
        const scopes = connection.requestedPermissions || [];
        await DataAccessGrant.create(
          [{ member: connection.member, grantee: connection.professional, granteeRole: proType, connection: connection._id, scopes }],
          { session },
        );
        connection.grantedPermissions = scopes;
      }
      await connection.save({ session });
    });
  }

  const accepted = action === 'accept';
  if (isClientType(connection.type)) {
    await notify({
      userId: connection.member,
      type: `connection.${proType}_${accepted ? 'accepted' : 'rejected'}`,
      category: 'connection',
      title: `${user.name} ${accepted ? 'accepted' : 'declined'} your ${label(proType)} request`,
      link: '/app/connections',
    });
  } else {
    const gym = await Gym.findById(connection.gym).select('owner name').lean();
    const recipient = sameId(connection.initiatedBy, connection.professional) ? connection.professional : gym.owner;
    await notify({
      userId: recipient,
      type: `connection.gym_${accepted ? 'accepted' : 'rejected'}`,
      category: 'connection',
      title: `${gym.name} association ${accepted ? 'accepted' : 'declined'}`,
      link: sameId(recipient, gym.owner) ? '/app/gym/trainers' : '/app/connections',
    });
  }
  return connection;
}

/** Cancels a pending request (initiator) or ends an accepted connection (either party). */
export async function endConnection(user, id) {
  const { connection, role } = await loadForParty(user.id, id);
  if (connection.status === 'pending') {
    const isInitiatorSide = sameId(connection.initiatedBy, user.id) || (role === 'gym_owner' && !sameId(connection.initiatedBy, connection.professional));
    if (!isInitiatorSide) throw ApiError.forbidden('Only the requester can cancel a pending request. Decline it instead.');
    connection.status = 'cancelled';
    connection.cancelledAt = new Date();
  } else if (connection.status === 'accepted') {
    connection.status = 'revoked';
    connection.revokedAt = new Date();
  } else {
    throw ApiError.badRequest('This connection is already closed');
  }
  connection.endedBy = user._id;

  await withTransaction(async (session) => {
    connection.grantedPermissions = [];
    await connection.save({ session });
    await DataAccessGrant.updateMany(
      { connection: connection._id, status: 'active' },
      { $set: { status: 'revoked', revokedAt: new Date(), revokedBy: user._id } },
      { session },
    );
  });

  const others = [connection.member, connection.professional].filter((u) => u && !sameId(u, user.id));
  if (connection.gym) {
    const gym = await Gym.findById(connection.gym).select('owner').lean();
    if (gym && !sameId(gym.owner, user.id)) others.push(gym.owner);
  }
  await Promise.all(
    others.map((uid) =>
      notify({ userId: uid, type: 'connection.ended', category: 'connection', title: `${user.name} ended a connection with you`, link: '/app/connections' }),
    ),
  );
  return connection;
}

/* ============================ Coaching notes ============================ */
export async function listNotes(user, id) {
  const { connection, role } = await loadForParty(user.id, id);
  if (!isClientType(connection.type) || role === 'gym_owner') throw ApiError.notFound('Connection not found');
  await connection.populate('notes.author', 'name');
  return connection.notes.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addNote(user, id, body) {
  const { connection, role } = await loadForParty(user.id, id);
  if (role !== 'professional' || !isClientType(connection.type)) throw ApiError.forbidden('Only the connected professional can add notes');
  if (connection.status !== 'accepted') throw ApiError.forbidden('This connection is not active');
  const grant = await DataAccessGrant.exists({ connection: connection._id, status: 'active', scopes: SCOPES.NOTES_WRITE });
  if (!grant) throw ApiError.forbidden('The member has not allowed coaching notes', 'NO_DATA_ACCESS');
  connection.notes.push({ author: user._id, body });
  await connection.save();
  return connection.notes[connection.notes.length - 1];
}
