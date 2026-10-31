import { withTransaction } from '../config/db.js';
import { SCOPE_LABELS } from '../constants/index.js';
import { Connection, DataAccessGrant } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { notify } from './notification.service.js';

export function scopeCatalog() {
  return Object.entries(SCOPE_LABELS).map(([scope, label]) => ({ scope, label }));
}

/** Grants the member has given (as member) and grants the user holds (as professional). */
export async function listGrants(userId) {
  const [given, received] = await Promise.all([
    DataAccessGrant.find({ member: userId, status: 'active' }).populate('grantee', 'name').sort({ grantedAt: -1 }).lean(),
    DataAccessGrant.find({ grantee: userId, status: 'active' }).populate('member', 'name').sort({ grantedAt: -1 }).lean(),
  ]);
  return { given, received, scopes: scopeCatalog() };
}

/** Creates or replaces the active grant for one of the member's accepted connections. */
export async function upsertGrant(user, { connectionId, scopes }) {
  const connection = await Connection.findOne({ _id: connectionId, member: user.id, status: 'accepted' });
  if (!connection) throw ApiError.notFound('Connection not found');

  const grant = await withTransaction(async (session) => {
    let existing = await DataAccessGrant.findOne({ connection: connection._id, status: 'active' }).session(session);
    if (existing) {
      existing.scopes = scopes;
      await existing.save({ session });
    } else {
      [existing] = await DataAccessGrant.create(
        [{ member: user.id, grantee: connection.professional, granteeRole: connection.type === 'member_trainer' ? 'trainer' : 'nutritionist', connection: connection._id, scopes }],
        { session },
      );
    }
    connection.grantedPermissions = scopes;
    await connection.save({ session });
    return existing;
  });

  await notify({
    userId: connection.professional,
    type: 'permission.updated',
    category: 'permission',
    title: `${user.name} updated the data they share with you`,
    body: scopes.length ? scopes.map((s) => SCOPE_LABELS[s]).join(', ') : 'No data is currently shared.',
    link: '/app/connections',
  });
  return grant;
}

/** Revokes a grant. Takes effect immediately because every read re-checks the grant. */
export async function revokeGrant(user, grantId) {
  const grant = await DataAccessGrant.findOne({ _id: grantId, member: user.id, status: 'active' });
  if (!grant) throw ApiError.notFound('Permission not found');
  await withTransaction(async (session) => {
    grant.status = 'revoked';
    grant.revokedAt = new Date();
    grant.revokedBy = user._id;
    await grant.save({ session });
    await Connection.updateOne({ _id: grant.connection }, { $set: { grantedPermissions: [] } }, { session });
  });
  await notify({
    userId: grant.grantee,
    type: 'permission.revoked',
    category: 'permission',
    title: `${user.name} revoked your access to their data`,
    link: '/app/connections',
  });
  return grant;
}
