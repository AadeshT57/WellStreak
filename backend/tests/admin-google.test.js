import { describe, expect, it } from 'vitest';
import { ADMIN_PERMISSIONS } from '../src/constants/index.js';
import { AuditLog, User, UserProfile } from '../src/models/index.js';
import { beginGoogleAuth, parseIdToken, readOAuthCookie, resolveGoogleUser, safeNext } from '../src/services/google.service.js';
import { signAccessToken } from '../src/services/token.service.js';
import { api, bearer, browser, createUser, uniqueEmail } from './helpers.js';

const CLIENT_ID = 'test-client.apps.googleusercontent.com';

async function createAdmin(permissions) {
  const admin = await createUser({ name: 'Admin', roles: ['member', 'admin'] });
  if (permissions !== undefined) await User.updateOne({ _id: admin.user._id }, { $set: { adminPermissions: permissions } });
  return admin;
}

async function createGoogleOnlyUser() {
  const email = uniqueEmail('google');
  const user = await User.create({ name: 'Google User', email, googleSub: `sub-${email}`, roles: ['member'], emailVerified: true });
  await UserProfile.create({ user: user._id, timezone: 'UTC' });
  const fresh = await User.findById(user._id).select('+tokenVersion');
  return { user: fresh, token: signAccessToken(fresh), email };
}

const fakeIdToken = (claims) =>
  ['e30', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'sig'].join('.');

const validClaims = (overrides = {}) => ({
  iss: 'https://accounts.google.com',
  aud: CLIENT_ID,
  exp: Math.floor(Date.now() / 1000) + 600,
  sub: 'google-sub-1',
  nonce: 'nonce-1',
  email: 'Person@Example.com',
  email_verified: true,
  name: 'Person Example',
  ...overrides,
});

describe('admin privileges', () => {
  it('exposes the effective privileges on the session user', async () => {
    const limited = await createAdmin(['users.read']);
    const me = await api().get('/api/v1/users/me').set(bearer(limited.token));
    expect(me.body.data.user.adminPermissions).toEqual(['users.read']);

    const legacy = await createAdmin();
    const legacyMe = await api().get('/api/v1/users/me').set(bearer(legacy.token));
    expect(legacyMe.body.data.user.adminPermissions).toEqual(ADMIN_PERMISSIONS);
  });

  it('limits each admin area to the matching privilege', async () => {
    const moderator = await createAdmin(['users.read']);
    expect((await api().get('/api/v1/admin/users').set(bearer(moderator.token))).status).toBe(200);
    expect((await api().get('/api/v1/admin/dashboard').set(bearer(moderator.token))).status).toBe(200);
    expect((await api().get('/api/v1/admin/health').set(bearer(moderator.token))).status).toBe(200);

    const denied = await api().get('/api/v1/admin/audit-logs').set(bearer(moderator.token));
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('ADMIN_PERMISSION');
    expect((await api().get('/api/v1/admin/reports').set(bearer(moderator.token))).status).toBe(403);
    expect((await api().get('/api/v1/admin/analytics').set(bearer(moderator.token))).status).toBe(403);
    expect((await api().get('/api/v1/admin/team').set(bearer(moderator.token))).status).toBe(403);
    expect((await api().put('/api/v1/admin/settings/registrationOpen').set(bearer(moderator.token)).send({ value: true })).status).toBe(403);

    const target = await createUser();
    expect((await api().patch(`/api/v1/admin/users/${target.user._id}/status`).set(bearer(moderator.token)).send({ status: 'suspended' })).status).toBe(403);
  });

  it('audits when an admin opens a user record', async () => {
    const admin = await createAdmin();
    const target = await createUser();
    const res = await api().get(`/api/v1/admin/users/${target.user._id}`).set(bearer(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(await AuditLog.countDocuments({ actor: admin.user._id, action: 'user.viewed', targetId: target.user._id })).toBe(1);
  });

  it('returns analytics and system health', async () => {
    const admin = await createAdmin();
    const analytics = await api().get('/api/v1/admin/analytics').set(bearer(admin.token));
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.months).toHaveLength(12);

    const health = await api().get('/api/v1/admin/health').set(bearer(admin.token));
    expect(health.status).toBe(200);
    expect(health.body.data.database.status).toBe('connected');
    expect(health.body.data.integrations.googleSignIn).toBe(true);
  });
});

describe('admin team management', () => {
  it('lets a super admin grant, change and revoke admin access', async () => {
    const superAdmin = await createAdmin();
    const candidate = await createUser();

    const added = await api().post('/api/v1/admin/team').set(bearer(superAdmin.token)).send({ email: candidate.email, permissions: ['reports.manage'] });
    expect(added.status).toBe(201);
    let stored = await User.findById(candidate.user._id).select('roles adminPermissions');
    expect(stored.roles).toContain('admin');
    expect(stored.adminPermissions).toEqual(['reports.manage']);

    const updated = await api().patch(`/api/v1/admin/team/${candidate.user._id}`).set(bearer(superAdmin.token)).send({ permissions: ['reports.manage', 'audit.read'] });
    expect(updated.status).toBe(200);
    stored = await User.findById(candidate.user._id).select('adminPermissions');
    expect(stored.adminPermissions).toEqual(['reports.manage', 'audit.read']);

    const team = await api().get('/api/v1/admin/team').set(bearer(superAdmin.token));
    expect(team.body.data.admins.some((a) => String(a._id) === String(candidate.user._id))).toBe(true);

    const removed = await api().delete(`/api/v1/admin/team/${candidate.user._id}`).set(bearer(superAdmin.token));
    expect(removed.status).toBe(200);
    stored = await User.findById(candidate.user._id).select('roles adminPermissions');
    expect(stored.roles).not.toContain('admin');
    expect(stored.adminPermissions).toBeUndefined();

    expect(await AuditLog.countDocuments({ actor: superAdmin.user._id, action: { $in: ['admin.granted', 'admin.permissions_updated', 'admin.revoked'] } })).toBe(3);
  });

  it('rejects self-changes, unknown privileges and unverified accounts', async () => {
    const superAdmin = await createAdmin();
    expect((await api().patch(`/api/v1/admin/team/${superAdmin.user._id}`).set(bearer(superAdmin.token)).send({ permissions: ['users.read'] })).status).toBe(400);
    expect((await api().delete(`/api/v1/admin/team/${superAdmin.user._id}`).set(bearer(superAdmin.token))).status).toBe(400);

    const candidate = await createUser();
    expect((await api().post('/api/v1/admin/team').set(bearer(superAdmin.token)).send({ email: candidate.email, permissions: ['everything'] })).status).toBe(400);
    expect((await api().post('/api/v1/admin/team').set(bearer(superAdmin.token)).send({ email: candidate.email, permissions: [] })).status).toBe(400);

    const unverified = await createUser({ verified: false });
    expect((await api().post('/api/v1/admin/team').set(bearer(superAdmin.token)).send({ email: unverified.email, permissions: ['users.read'] })).status).toBe(400);
    expect((await api().post('/api/v1/admin/team').set(bearer(superAdmin.token)).send({ email: uniqueEmail(), permissions: ['users.read'] })).status).toBe(404);
  });
});

describe('active sessions', () => {
  const cookieOf = (res) => (res.headers['set-cookie'] || []).find((c) => c.startsWith('fs_rt='))?.split(';')[0];

  it('lists sessions, marks the current one and revokes another', async () => {
    const { email, password } = await createUser();
    const first = await api().post('/api/v1/auth/login').set(browser).set('User-Agent', 'Laptop').send({ email, password });
    const second = await api().post('/api/v1/auth/login').set(browser).set('User-Agent', 'Phone').send({ email, password });
    const token = second.body.data.accessToken;

    // Rotating a session must not add a duplicate entry.
    const rotated = await api().post('/api/v1/auth/refresh').set(browser).set('User-Agent', 'Phone').set('Cookie', cookieOf(second));
    const currentCookie = cookieOf(rotated);

    const list = await api().get('/api/v1/auth/sessions').set(bearer(token)).set('Cookie', currentCookie);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(2);
    const current = list.body.data.find((s) => s.current);
    const other = list.body.data.find((s) => !s.current);
    expect(current.userAgent).toBe('Phone');

    const revoked = await api().delete(`/api/v1/auth/sessions/${other._id}`).set(browser).set(bearer(token));
    expect(revoked.status).toBe(200);
    expect((await api().post('/api/v1/auth/refresh').set(browser).set('Cookie', cookieOf(first))).status).toBe(401);
  });
});

describe('Google-only accounts', () => {
  it('can set a first password without a current one', async () => {
    const google = await createGoogleOnlyUser();
    const me = await api().get('/api/v1/users/me').set(bearer(google.token));
    expect(me.body.data.user.hasPassword).toBe(false);
    expect(me.body.data.user.googleLinked).toBe(true);
    expect(me.body.data.user.googleSub).toBeUndefined();

    const res = await api().patch('/api/v1/users/me/password').set(browser).set(bearer(google.token)).send({ newPassword: 'FreshPass123' });
    expect(res.status).toBe(200);
    expect((await api().post('/api/v1/auth/login').set(browser).send({ email: google.email, password: 'FreshPass123' })).status).toBe(200);
  });

  it('confirms deactivation by typing CONFIRM instead of a password', async () => {
    const google = await createGoogleOnlyUser();
    const wrong = await api().post('/api/v1/users/me/deactivate').set(browser).set(bearer(google.token)).send({ confirmation: 'yes' });
    expect(wrong.status).toBe(400);
    const ok = await api().post('/api/v1/users/me/deactivate').set(browser).set(bearer(google.token)).send({ confirmation: 'CONFIRM' });
    expect(ok.status).toBe(200);
    expect((await User.findById(google.user._id)).status).toBe('deactivated');
  });

  it('still requires the password for accounts that have one', async () => {
    const member = await createUser();
    expect((await api().post('/api/v1/users/me/deactivate').set(browser).set(bearer(member.token)).send({ confirmation: 'CONFIRM' })).status).toBe(400);
    expect((await api().patch('/api/v1/users/me/password').set(browser).set(bearer(member.token)).send({ newPassword: 'FreshPass123' })).status).toBe(400);
  });
});

describe('Google sign-in', () => {
  it('advertises availability in the platform config', async () => {
    const res = await api().get('/api/v1/platform/config');
    expect(res.body.data.googleEnabled).toBe(true);
  });

  it('starts the flow with PKCE and a signed, path-scoped state cookie', async () => {
    const res = await api().get('/api/v1/auth/google/start?next=/app/fitness');
    expect(res.status).toBe(302);
    const location = new URL(res.headers.location);
    expect(location.origin).toBe('https://accounts.google.com');
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    expect(location.searchParams.get('client_id')).toBe(CLIENT_ID);
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('fs_oauth='));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth\/google/);
  });

  it('rejects a callback without a valid state cookie', async () => {
    const res = await api().get('/api/v1/auth/google/callback?code=abc&state=xyz');
    expect(res.status).toBe(302);
    expect(res.headers.location).toMatch(/\/login\?error=google_state$/);
    const cancelled = await api().get('/api/v1/auth/google/callback?error=access_denied');
    expect(cancelled.headers.location).toMatch(/error=google_cancelled$/);
  });

  it('signs and verifies the state cookie and only allows in-app redirects', () => {
    const { cookieValue } = beginGoogleAuth({ next: '/app/progress' });
    expect(readOAuthCookie(cookieValue).next).toBe('/app/progress');
    expect(() => readOAuthCookie(`${cookieValue.split('.')[0]}.forged`)).toThrow();

    expect(safeNext('/app/nutrition')).toBe('/app/nutrition');
    expect(safeNext('https://evil.example')).toBe('/app');
    expect(safeNext('//evil.example')).toBe('/app');
    expect(safeNext('/app//evil.example')).toBe('/app');
    expect(safeNext('/app\\evil')).toBe('/app');
  });

  it('validates ID token claims', () => {
    const identity = parseIdToken(fakeIdToken(validClaims()), 'nonce-1');
    expect(identity).toEqual({ sub: 'google-sub-1', email: 'person@example.com', name: 'Person Example' });

    expect(() => parseIdToken(fakeIdToken(validClaims({ aud: 'someone-else' })), 'nonce-1')).toThrow();
    expect(() => parseIdToken(fakeIdToken(validClaims({ iss: 'https://evil.example' })), 'nonce-1')).toThrow();
    expect(() => parseIdToken(fakeIdToken(validClaims({ exp: Math.floor(Date.now() / 1000) - 3600 })), 'nonce-1')).toThrow();
    expect(() => parseIdToken(fakeIdToken(validClaims()), 'other-nonce')).toThrow();
    expect(() => parseIdToken(fakeIdToken(validClaims({ email_verified: false })), 'nonce-1')).toThrow(/google_unverified/);
    expect(() => parseIdToken('not-a-token', 'nonce-1')).toThrow();
  });

  it('creates new accounts, links existing ones by email and refuses admins', async () => {
    const fresh = await resolveGoogleUser({ sub: 'sub-new', email: uniqueEmail('new'), name: 'New Person' }, {});
    expect(fresh.isNew).toBe(true);
    const created = await User.findById(fresh.user._id).select('+googleSub');
    expect(created.googleSub).toBe('sub-new');
    expect(created.emailVerified).toBe(true);
    expect(created.termsAcceptedAt).toBeTruthy();

    const existing = await createUser({ verified: false });
    const linked = await resolveGoogleUser({ sub: 'sub-existing', email: existing.email, name: 'X' }, {});
    expect(linked.isNew).toBe(false);
    expect(String(linked.user._id)).toBe(String(existing.user._id));
    const after = await User.findById(existing.user._id).select('+googleSub');
    expect(after.googleSub).toBe('sub-existing');
    expect(after.emailVerified).toBe(true);

    await expect(resolveGoogleUser({ sub: 'sub-other', email: existing.email, name: 'X' }, {})).rejects.toMatchObject({ code: 'google_mismatch' });

    const admin = await createAdmin();
    await expect(resolveGoogleUser({ sub: 'sub-admin', email: admin.email, name: 'X' }, {})).rejects.toMatchObject({ code: 'google_not_allowed' });
    expect((await User.findById(admin.user._id).select('+googleSub')).googleSub).toBeUndefined();
  });
});
