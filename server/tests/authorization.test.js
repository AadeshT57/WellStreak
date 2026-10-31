import { describe, expect, it } from 'vitest';
import { BodyMeasurement, User, Workout } from '../src/models/index.js';
import { api, bearer, createGym, createProfessional, createUser } from './helpers.js';

const workoutBody = { title: 'Leg day', category: 'strength', date: new Date().toISOString(), exercises: [{ name: 'Squat', sets: [{ reps: 5, weightKg: 100 }] }] };

async function connectAndAccept(member, pro, type = 'trainer', permissions) {
  const req = await api()
    .post('/api/v1/connections')
    .set(bearer(member.token))
    .send({ type: `member_${type}`, professionalId: String(pro.user._id), ...(permissions && { permissions }) });
  expect(req.status).toBe(201);
  const accepted = await api().patch(`/api/v1/connections/${req.body.data._id}`).set(bearer(pro.token)).send({ action: 'accept' });
  expect(accepted.status).toBe(200);
  return req.body.data._id;
}

describe('role-based access control', () => {
  it('denies member-only accounts access to admin, trainer and gym-owner endpoints', async () => {
    const member = await createUser();
    expect((await api().get('/api/v1/admin/dashboard').set(bearer(member.token))).status).toBe(403);
    expect((await api().get('/api/v1/trainers/dashboard').set(bearer(member.token))).status).toBe(403);
    expect((await api().get('/api/v1/nutritionists/clients').set(bearer(member.token))).status).toBe(403);
    expect((await api().get('/api/v1/gyms/mine').set(bearer(member.token))).status).toBe(403);
  });

  it('allows one account with multiple roles to use each role experience', async () => {
    const pro = await createProfessional('trainer');
    expect((await api().get('/api/v1/trainers/dashboard').set(bearer(pro.token))).status).toBe(200);
    expect((await api().get('/api/v1/fitness/dashboard').set(bearer(pro.token))).status).toBe(200);
    const roles = await api().get('/api/v1/users/me/roles').set(bearer(pro.token));
    expect(roles.body.data.roles).toEqual(expect.arrayContaining(['member', 'trainer']));
    expect(await User.countDocuments({ email: pro.email })).toBe(1);
  });

  it('lets a user add professional roles to the same account but never the admin role', async () => {
    const member = await createUser();
    const added = await api().post('/api/v1/users/me/roles').set(bearer(member.token)).send({ role: 'nutritionist' });
    expect(added.status).toBe(201);
    expect(added.body.data.roles).toEqual(expect.arrayContaining(['member', 'nutritionist']));
    expect((await api().post('/api/v1/users/me/roles').set(bearer(member.token)).send({ role: 'admin' })).status).toBe(400);
    expect((await api().patch('/api/v1/users/me').set(bearer(member.token)).send({ roles: ['admin'] })).status).toBe(400);
  });

  it('rejects tokens of suspended users immediately', async () => {
    const member = await createUser();
    await User.updateOne({ _id: member.user._id }, { status: 'suspended' });
    const res = await api().get('/api/v1/users/me').set(bearer(member.token));
    expect(res.status).toBe(403);
  });

  it('rejects requests without a valid token', async () => {
    expect((await api().get('/api/v1/users/me')).status).toBe(401);
    expect((await api().get('/api/v1/users/me').set(bearer('not-a-token'))).status).toBe(401);
  });
});

describe('resource ownership', () => {
  it('prevents members from reading or modifying another member\'s records (IDOR)', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const created = await api().post('/api/v1/fitness/workouts').set(bearer(alice.token)).send(workoutBody);
    expect(created.status).toBe(201);
    const id = created.body.data._id;
    expect((await api().get(`/api/v1/fitness/workouts/${id}`).set(bearer(bob.token))).status).toBe(404);
    expect((await api().patch(`/api/v1/fitness/workouts/${id}`).set(bearer(bob.token)).send({ title: 'hacked' })).status).toBe(404);
    expect((await api().delete(`/api/v1/fitness/workouts/${id}`).set(bearer(bob.token))).status).toBe(404);
    expect((await Workout.findById(id)).title).toBe('Leg day');
  });

  it('ignores a client-supplied user id on create', async () => {
    const alice = await createUser();
    const bob = await createUser();
    const res = await api().post('/api/v1/fitness/workouts').set(bearer(alice.token)).send({ ...workoutBody, user: String(bob.user._id) });
    expect(res.status).toBe(400);
  });

  it('prevents a gym owner from managing someone else\'s gym', async () => {
    const owner = await createUser();
    const other = await createUser({ roles: ['member', 'gym_owner'] });
    const { gym } = await createGym(owner);
    expect((await api().patch(`/api/v1/gyms/${gym._id}`).set(bearer(other.token)).send({ name: 'Mine now' })).status).toBe(404);
    expect((await api().get(`/api/v1/gyms/${gym._id}/members`).set(bearer(other.token))).status).toBe(404);
    expect((await api().post(`/api/v1/gyms/${gym._id}/plans`).set(bearer(other.token)).send({ name: 'Free', planType: 'monthly', price: 0 })).status).toBe(404);
  });
});

describe('health data permissions', () => {
  it('blocks a professional without an accepted connection and grant', async () => {
    const member = await createUser();
    const trainer = await createProfessional('trainer');
    await api().post('/api/v1/fitness/workouts').set(bearer(member.token)).send(workoutBody);
    const res = await api().get(`/api/v1/trainers/clients/${member.user._id}/workouts`).set(bearer(trainer.token));
    expect(res.status).toBe(404);
  });

  it('enforces individual scopes and immediate revocation', async () => {
    const member = await createUser();
    const trainer = await createProfessional('trainer');
    await api().post('/api/v1/fitness/workouts').set(bearer(member.token)).send(workoutBody);
    await api().post('/api/v1/fitness/nutrition-logs').set(bearer(member.token)).send({ date: new Date().toISOString(), mealCategory: 'lunch', items: [{ name: 'Rice', calories: 200 }] });
    await connectAndAccept(member, trainer, 'trainer', ['workouts:read']);

    const workouts = await api().get(`/api/v1/trainers/clients/${member.user._id}/workouts`).set(bearer(trainer.token));
    expect(workouts.status).toBe(200);
    expect(workouts.body.data).toHaveLength(1);

    const nutrition = await api().get(`/api/v1/trainers/clients/${member.user._id}/nutrition-logs`).set(bearer(trainer.token));
    expect(nutrition.status).toBe(403);
    expect(nutrition.body.code).toBe('NO_DATA_ACCESS');

    const grants = await api().get('/api/v1/permissions/grants').set(bearer(member.token));
    const grantId = grants.body.data.given[0]._id;
    expect((await api().delete(`/api/v1/permissions/grants/${grantId}`).set(bearer(member.token))).status).toBe(200);

    const afterRevoke = await api().get(`/api/v1/trainers/clients/${member.user._id}/workouts`).set(bearer(trainer.token));
    expect(afterRevoke.status).toBe(403);
  });

  it('limits weight-only access to weight fields', async () => {
    const member = await createUser();
    const trainer = await createProfessional('trainer');
    await BodyMeasurement.create({ user: member.user._id, date: new Date(), weightKg: 80, waistCm: 90, chestCm: 100 });
    await connectAndAccept(member, trainer, 'trainer', ['weight:read']);
    const res = await api().get(`/api/v1/trainers/clients/${member.user._id}/measurements`).set(bearer(trainer.token));
    expect(res.status).toBe(200);
    expect(res.body.data[0].weightKg).toBe(80);
    expect(res.body.data[0].waistCm).toBeUndefined();
  });

  it('ending a connection revokes data access', async () => {
    const member = await createUser();
    const nutritionist = await createProfessional('nutritionist');
    const connectionId = await connectAndAccept(member, nutritionist, 'nutritionist');
    expect((await api().get(`/api/v1/nutritionists/clients/${member.user._id}/nutrition-logs`).set(bearer(nutritionist.token))).status).toBe(200);
    expect((await api().delete(`/api/v1/connections/${connectionId}`).set(bearer(member.token))).status).toBe(200);
    expect((await api().get(`/api/v1/nutritionists/clients/${member.user._id}/nutrition-logs`).set(bearer(nutritionist.token))).status).toBe(404);
  });

  it('does not give gym owners access to members\' health data', async () => {
    const owner = await createUser();
    const member = await createUser();
    const { gym, plan } = await createGym(owner);
    const reqRes = await api().post(`/api/v1/gyms/${gym._id}/membership-requests`).set(bearer(member.token)).send({ planId: String(plan._id) });
    await api().patch(`/api/v1/memberships/${reqRes.body.data._id}/status`).set(bearer(owner.token)).send({ action: 'approve' });
    await api().post('/api/v1/fitness/workouts').set(bearer(member.token)).send(workoutBody);

    const roster = await api().get(`/api/v1/gyms/${gym._id}/members`).set(bearer(owner.token));
    expect(roster.status).toBe(200);
    const entry = roster.body.data[0];
    expect(entry.member.name).toBeTruthy();
    expect(entry.workouts).toBeUndefined();
    expect((await api().get(`/api/v1/trainers/clients/${member.user._id}/workouts`).set(bearer(owner.token))).status).toBe(403);
  });
});
