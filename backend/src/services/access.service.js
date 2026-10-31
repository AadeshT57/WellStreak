import { Connection, DataAccessGrant, Gym } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Resource-level authorization helpers. Every check derives ownership from the authenticated
 * user id, never from ids supplied by the client.
 */

export const sameId = (a, b) => String(a) === String(b);

/** Returns the gym if `userId` owns it. Responds 404 (not 403) to avoid leaking existence. */
export async function getOwnedGym(userId, gymId, { session } = {}) {
  const gym = await Gym.findOne({ _id: gymId, owner: userId }).session(session || null);
  if (!gym) throw ApiError.notFound('Gym not found');
  return gym;
}

export async function getActiveGrant(granteeId, memberId) {
  return DataAccessGrant.findOne({ grantee: granteeId, member: memberId, status: 'active' }).lean();
}

/**
 * Ensures `viewerId` may access `memberId`'s data for `scope`.
 * Members always have access to their own data. Professionals need an active grant containing
 * the scope AND the underlying connection must still be accepted (revocation is immediate).
 */
export async function assertDataAccess(viewerId, memberId, scope) {
  if (sameId(viewerId, memberId)) return { self: true };
  const grant = await DataAccessGrant.findOne({ grantee: viewerId, member: memberId, status: 'active', scopes: scope }).lean();
  if (!grant) throw ApiError.forbidden('This member has not granted you access to this information', 'NO_DATA_ACCESS');
  const connection = await Connection.exists({ _id: grant.connection, status: 'accepted' });
  if (!connection) throw ApiError.forbidden('This member has not granted you access to this information', 'NO_DATA_ACCESS');
  return { grant };
}

/** The accepted client connection between a professional and a member, or 404. */
export async function getClientConnection(professionalId, memberId, professionalType) {
  const connection = await Connection.findOne({
    type: professionalType === 'trainer' ? 'member_trainer' : 'member_nutritionist',
    professional: professionalId,
    member: memberId,
    status: 'accepted',
  });
  if (!connection) throw ApiError.notFound('Client not found');
  return connection;
}
