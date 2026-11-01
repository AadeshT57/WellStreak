import { describe, expect, it } from 'vitest';
import { consoleOutbox } from '../src/emails/providers.js';
import { RefreshTokenSession, User } from '../src/models/index.js';
import { api, bearer, browser, uniqueEmail } from './helpers.js';

const cookieFrom = (res) => (res.headers['set-cookie'] || []).find((c) => c.startsWith('fs_rt='));
const cookiePair = (res) => cookieFrom(res)?.split(';')[0];
const lastTokenFor = (email, path) => {
  const mail = [...consoleOutbox].reverse().find((m) => m.to === email && m.text.includes(path));
  return mail?.text.match(/token=([\w-]+)/)?.[1];
};

async function register(email = uniqueEmail(), password = 'Password123') {
  const res = await api().post('/api/v1/auth/register').set(browser).send({ name: 'Asha Test', email, password, timezone: 'Asia/Kolkata', acceptTerms: true });
  return { res, email, password };
}

describe('registration', () => {
  it('creates a member account, sets an httpOnly refresh cookie and returns an access token', async () => {
    const { res, email } = await register();
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.roles).toEqual(['member']);
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.refreshToken).toBeUndefined();
    const cookie = cookieFrom(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(lastTokenFor(email, '/verify-email')).toBeTruthy();
  });

  it('rejects duplicate emails, weak passwords and unknown fields', async () => {
    const { email } = await register();
    expect((await register(email)).res.status).toBe(409);
    const weak = await api().post('/api/v1/auth/register').set(browser).send({ name: 'Weak', email: uniqueEmail(), password: 'short', acceptTerms: true });
    expect(weak.status).toBe(400);
    const massAssign = await api().post('/api/v1/auth/register').set(browser).send({ name: 'Sneaky', email: uniqueEmail(), password: 'Password123', acceptTerms: true, roles: ['admin'] });
    expect(massAssign.status).toBe(400);
  });

  it('requires accepting the terms and records when they were accepted', async () => {
    const noTerms = await api().post('/api/v1/auth/register').set(browser).send({ name: 'No Terms', email: uniqueEmail(), password: 'Password123' });
    expect(noTerms.status).toBe(400);
    expect(noTerms.body.errors.some((e) => e.field === 'acceptTerms')).toBe(true);
    const { email } = await register();
    expect((await User.findOne({ email }).lean()).termsAcceptedAt).toBeInstanceOf(Date);
  });

  it('requires a trusted origin and client header (CSRF defence)', async () => {
    const res = await api().post('/api/v1/auth/register').set({ Origin: 'https://evil.example', 'X-WellStreak-Client': 'web' }).send({ name: 'X', email: uniqueEmail(), password: 'Password123' });
    expect(res.status).toBe(403);
    const noHeader = await api().post('/api/v1/auth/register').set({ Origin: 'http://localhost:5173' }).send({ name: 'X', email: uniqueEmail(), password: 'Password123' });
    expect(noHeader.status).toBe(403);
  });
});

describe('login and logout', () => {
  it('signs in with valid credentials and rejects invalid ones with a generic message', async () => {
    const { email, password } = await register();
    const ok = await api().post('/api/v1/auth/login').set(browser).send({ email, password });
    expect(ok.status).toBe(200);
    expect(ok.body.data.accessToken).toBeTruthy();
    expect(cookieFrom(ok)).not.toMatch(/Max-Age=/i);

    const kept = await api().post('/api/v1/auth/login').set(browser).send({ email, password, rememberMe: true });
    expect(kept.status).toBe(200);
    expect(cookieFrom(kept)).toMatch(/Max-Age=/i);

    const wrong = await api().post('/api/v1/auth/login').set(browser).send({ email, password: 'WrongPass1' });
    const unknown = await api().post('/api/v1/auth/login').set(browser).send({ email: uniqueEmail(), password: 'WrongPass1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('logout revokes the refresh session', async () => {
    const { res } = await register();
    const cookie = cookiePair(res);
    const out = await api().post('/api/v1/auth/logout').set(browser).set('Cookie', cookie);
    expect(out.status).toBe(200);
    const refresh = await api().post('/api/v1/auth/refresh').set(browser).set('Cookie', cookie);
    expect(refresh.status).toBe(401);
  });

  it('blocks suspended accounts', async () => {
    const { email, password } = await register();
    await User.updateOne({ email }, { status: 'suspended' });
    const res = await api().post('/api/v1/auth/login').set(browser).send({ email, password });
    expect(res.status).toBe(403);
  });
});

describe('refresh token rotation', () => {
  it('rotates the refresh token and detects reuse of a rotated token', async () => {
    const { res } = await register();
    const first = cookiePair(res);

    const r1 = await api().post('/api/v1/auth/refresh').set(browser).set('Cookie', first);
    expect(r1.status).toBe(200);
    const second = cookiePair(r1);
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
    expect(r1.body.data.accessToken).toBeTruthy();

    // Simulate the grace window having passed, then replay the old token.
    await RefreshTokenSession.updateMany({ replacedAt: { $ne: null } }, { $set: { replacedAt: new Date(Date.now() - 60_000) } });
    const replay = await api().post('/api/v1/auth/refresh').set(browser).set('Cookie', first);
    expect(replay.status).toBe(401);
    expect(replay.body.code).toBe('REFRESH_REUSED');

    // The whole family is revoked, so the legitimate newer token no longer works either.
    const afterTheft = await api().post('/api/v1/auth/refresh').set(browser).set('Cookie', second);
    expect(afterTheft.status).toBe(401);
  });

  it('rejects refresh without a cookie or from an untrusted origin', async () => {
    expect((await api().post('/api/v1/auth/refresh').set(browser)).status).toBe(401);
    const { res } = await register();
    const evil = await api().post('/api/v1/auth/refresh').set({ Origin: 'https://evil.example', 'X-WellStreak-Client': 'web' }).set('Cookie', cookiePair(res));
    expect(evil.status).toBe(403);
  });
});

describe('email verification', () => {
  it('verifies the email with the emailed token, once', async () => {
    const { res, email } = await register();
    expect(res.body.data.user.emailVerified).toBe(false);
    const token = lastTokenFor(email, '/verify-email');
    const ok = await api().post('/api/v1/auth/verify-email').send({ token });
    expect(ok.status).toBe(200);
    expect((await User.findOne({ email })).emailVerified).toBe(true);
    const again = await api().post('/api/v1/auth/verify-email').send({ token });
    expect(again.status).toBe(400);
  });

  it('gates verified-only features until the email is verified', async () => {
    const { res } = await register();
    const blocked = await api().post('/api/v1/users/me/roles').set(bearer(res.body.data.accessToken)).send({ role: 'trainer' });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('EMAIL_NOT_VERIFIED');
  });
});

describe('password reset and change', () => {
  it('responds identically for registered and unknown emails', async () => {
    const { email } = await register();
    const known = await api().post('/api/v1/auth/forgot-password').send({ email });
    const unknown = await api().post('/api/v1/auth/forgot-password').send({ email: uniqueEmail() });
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(known.body.message).toBe(unknown.body.message);
  });

  it('resets the password with a single-use token and signs out every session', async () => {
    const { res, email } = await register();
    const oldAccess = res.body.data.accessToken;
    await api().post('/api/v1/auth/forgot-password').send({ email });
    const token = lastTokenFor(email, '/reset-password');
    expect(token).toBeTruthy();

    const reset = await api().post('/api/v1/auth/reset-password').send({ token, password: 'BrandNew123' });
    expect(reset.status).toBe(200);
    expect((await api().post('/api/v1/auth/reset-password').send({ token, password: 'Another123' })).status).toBe(400);

    expect((await api().get('/api/v1/users/me').set(bearer(oldAccess))).status).toBe(401);
    expect((await api().post('/api/v1/auth/refresh').set(browser).set('Cookie', cookiePair(res))).status).toBe(401);
    expect((await api().post('/api/v1/auth/login').set(browser).send({ email, password: 'BrandNew123' })).status).toBe(200);
  });

  it('changes the password, invalidating old access tokens and issuing a new session', async () => {
    const { res, password } = await register();
    const oldAccess = res.body.data.accessToken;
    const changed = await api().patch('/api/v1/users/me/password').set(browser).set(bearer(oldAccess)).send({ currentPassword: password, newPassword: 'Changed123' });
    expect(changed.status).toBe(200);
    expect((await api().get('/api/v1/users/me').set(bearer(oldAccess))).status).toBe(401);
    expect((await api().get('/api/v1/users/me').set(bearer(changed.body.data.accessToken))).status).toBe(200);
  });
});
