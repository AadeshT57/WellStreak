import { describe, expect, it } from 'vitest';
import { DataAccessGrant, Notification } from '../src/models/index.js';
import { api, bearer, createGym, createProfessional, createUser } from './helpers.js';

const workoutPlan = {
  name: 'Beginner strength',
  durationWeeks: 4,
  frequencyPerWeek: 3,
  exercises: [{ name: 'Squat', day: 1, sets: 3, reps: '8-10', restSeconds: 90 }],
};
const mealPlan = {
  name: 'High protein',
  durationDays: 14,
  meals: [{ category: 'breakfast', items: [{ name: 'Oats', quantity: 60, unit: 'g', calories: 230, proteinG: 8 }] }],
};

describe('trainer connections and workout plans', () => {
  it('runs the full request → accept → assign → complete flow', async () => {
    const member = await createUser();
    const trainer = await createProfessional('trainer');

    const req = await api().post('/api/v1/connections').set(bearer(member.token)).send({ type: 'member_trainer', professionalId: String(trainer.user._id), message: 'Help me get strong' });
    expect(req.status).toBe(201);
    expect(req.body.data.status).toBe('pending');
    expect(await DataAccessGrant.countDocuments({ member: member.user._id })).toBe(0);

    // The member cannot accept their own request.
    expect((await api().patch(`/api/v1/connections/${req.body.data._id}`).set(bearer(member.token)).send({ action: 'accept' })).status).toBe(403);
    // Plans cannot be assigned before acceptance.
    expect((await api().post(`/api/v1/trainers/clients/${member.user._id}/plans`).set(bearer(trainer.token)).send({ plan: workoutPlan })).status).toBe(404);

    const accept = await api().patch(`/api/v1/connections/${req.body.data._id}`).set(bearer(trainer.token)).send({ action: 'accept' });
    expect(accept.status).toBe(200);
    expect(await DataAccessGrant.countDocuments({ member: member.user._id, status: 'active' })).toBe(1);

    const clients = await api().get('/api/v1/trainers/clients').set(bearer(trainer.token));
    expect(clients.body.data).toHaveLength(1);

    const template = await api().post('/api/v1/trainers/plans').set(bearer(trainer.token)).send(workoutPlan);
    expect(template.status).toBe(201);
    const assigned = await api().post(`/api/v1/trainers/clients/${member.user._id}/plans`).set(bearer(trainer.token)).send({ templateId: template.body.data._id });
    expect(assigned.status).toBe(201);
    expect(assigned.body.data.isTemplate).toBe(false);
    expect(await Notification.exists({ user: member.user._id, type: 'plan.workout_assigned' })).toBeTruthy();

    const mine = await api().get('/api/v1/plans/workout').set(bearer(member.token));
    expect(mine.body.data).toHaveLength(1);
    const done = await api().post(`/api/v1/plans/workout/${assigned.body.data._id}/complete`).set(bearer(member.token)).send({ day: 1, note: 'Felt good' });
    expect(done.status).toBe(200);
    expect(done.body.data.completions).toHaveLength(1);

    const note = await api().post(`/api/v1/connections/${req.body.data._id}/notes`).set(bearer(trainer.token)).send({ body: 'Great form' });
    expect(note.status).toBe(201);
    const notes = await api().get(`/api/v1/connections/${req.body.data._id}/notes`).set(bearer(member.token));
    expect(notes.body.data[0].body).toBe('Great form');
  });

  it('cannot connect with an unverified trainer or duplicate an open request', async () => {
    const member = await createUser();
    const pending = await createProfessional('trainer', { status: 'pending' });
    expect((await api().post('/api/v1/connections').set(bearer(member.token)).send({ type: 'member_trainer', professionalId: String(pending.user._id) })).status).toBe(404);

    const trainer = await createProfessional('trainer');
    expect((await api().post('/api/v1/connections').set(bearer(member.token)).send({ type: 'member_trainer', professionalId: String(trainer.user._id) })).status).toBe(201);
    expect((await api().post('/api/v1/connections').set(bearer(member.token)).send({ type: 'member_trainer', professionalId: String(trainer.user._id) })).status).toBe(409);
  });

  it('hides unverified professionals from discovery', async () => {
    const member = await createUser();
    const approved = await createProfessional('trainer');
    const pending = await createProfessional('trainer', { status: 'pending' });
    const res = await api().get('/api/v1/trainers').set(bearer(member.token)).query({ limit: 100 });
    const ids = res.body.data.map((p) => String(p.user));
    expect(ids).toContain(String(approved.user._id));
    expect(ids).not.toContain(String(pending.user._id));
  });
});

describe('nutritionist connections and meal plans', () => {
  it('assigns a meal plan only to an accepted client', async () => {
    const member = await createUser();
    const stranger = await createUser();
    const nutritionist = await createProfessional('nutritionist');
    const req = await api().post('/api/v1/connections').set(bearer(member.token)).send({ type: 'member_nutritionist', professionalId: String(nutritionist.user._id) });
    await api().patch(`/api/v1/connections/${req.body.data._id}`).set(bearer(nutritionist.token)).send({ action: 'accept' });

    const ok = await api().post(`/api/v1/nutritionists/clients/${member.user._id}/meal-plans`).set(bearer(nutritionist.token)).send({ plan: mealPlan });
    expect(ok.status).toBe(201);
    expect((await api().post(`/api/v1/nutritionists/clients/${stranger.user._id}/meal-plans`).set(bearer(nutritionist.token)).send({ plan: mealPlan })).status).toBe(404);

    const mine = await api().get('/api/v1/plans/meal').set(bearer(member.token));
    expect(mine.body.data[0].name).toBe('High protein');
    expect((await api().get(`/api/v1/plans/meal/${ok.body.data._id}`).set(bearer(stranger.token))).status).toBe(404);
  });
});

describe('trainer ↔ gym associations', () => {
  it('lets a gym owner invite a trainer who then accepts', async () => {
    const owner = await createUser();
    const trainer = await createProfessional('trainer');
    const { gym } = await createGym(owner);
    const invite = await api().post(`/api/v1/gyms/${gym._id}/trainers/invite`).set(bearer(owner.token)).send({ email: trainer.email, professionalType: 'trainer' });
    expect(invite.status).toBe(201);
    // The inviting owner cannot accept on the trainer's behalf.
    expect((await api().patch(`/api/v1/connections/${invite.body.data._id}`).set(bearer(owner.token)).send({ action: 'accept' })).status).toBe(403);
    expect((await api().patch(`/api/v1/connections/${invite.body.data._id}`).set(bearer(trainer.token)).send({ action: 'accept' })).status).toBe(200);

    const list = await api().get(`/api/v1/gyms/${gym._id}/trainers`).set(bearer(owner.token));
    expect(list.body.data[0].status).toBe('accepted');
    const publicGym = await api().get(`/api/v1/gyms/${gym._id}`).set(bearer(trainer.token));
    expect(publicGym.body.data.trainers).toHaveLength(1);
  });
});
