import { describe, expect, it } from 'vitest';
import { Booking } from '../src/models/index.js';
import { api, bearer, createProfessional, createUser, futureSlot } from './helpers.js';

const book = (member, pro, startAt, type = 'trainer') =>
  api()
    .post('/api/v1/bookings')
    .set(bearer(member.token))
    .send({ professionalId: String(pro.user._id), professionalType: type, startAt: startAt.toISOString(), mode: 'online' });

describe('availability and slots', () => {
  it('lets professionals publish availability and members view open slots', async () => {
    const trainer = await createProfessional('trainer');
    const saved = await api()
      .put('/api/v1/availability/me')
      .set(bearer(trainer.token))
      .send({ type: 'trainer', timezone: 'Asia/Kolkata', sessionDurationMinutes: 60, weekly: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, start: '09:00', end: '12:00' })) });
    expect(saved.status).toBe(200);

    const member = await createUser();
    const date = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const slots = await api().get('/api/v1/bookings/slots').set(bearer(member.token)).query({ professionalId: String(trainer.user._id), type: 'trainer', date });
    expect(slots.status).toBe(200);
    expect(slots.body.data.slots).toHaveLength(3);
    // 09:00 in Asia/Kolkata is 03:30 UTC.
    expect(slots.body.data.slots[0].startAt).toMatch(/T03:30:00/);
  });

  it('rejects overlapping availability windows and non-professionals', async () => {
    const trainer = await createProfessional('trainer');
    const overlap = await api()
      .put('/api/v1/availability/me')
      .set(bearer(trainer.token))
      .send({ type: 'trainer', timezone: 'UTC', sessionDurationMinutes: 60, weekly: [{ dayOfWeek: 1, start: '09:00', end: '12:00' }, { dayOfWeek: 1, start: '11:00', end: '13:00' }] });
    expect(overlap.status).toBe(400);
    const member = await createUser();
    expect((await api().get('/api/v1/availability/me').query({ type: 'trainer' }).set(bearer(member.token))).status).toBe(403);
  });
});

describe('booking lifecycle', () => {
  it('prevents double booking when two members race for the same slot', async () => {
    const trainer = await createProfessional('trainer');
    const [m1, m2, m3] = await Promise.all([createUser(), createUser(), createUser()]);
    const slot = futureSlot(30);

    const results = await Promise.all([book(m1, trainer, slot), book(m2, trainer, slot), book(m3, trainer, slot)]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(2);
    expect(await Booking.countDocuments({ professional: trainer.user._id, blocksSlot: true })).toBe(1);
  });

  it('rejects times outside availability and member self-overlap', async () => {
    const trainer = await createProfessional('trainer');
    const other = await createProfessional('trainer');
    const member = await createUser();
    const offGrid = new Date(futureSlot(30).getTime() + 15 * 60_000);
    expect((await book(member, trainer, offGrid)).status).toBe(400);

    const slot = futureSlot(30);
    expect((await book(member, trainer, slot)).status).toBe(201);
    const clash = await book(member, other, slot);
    expect(clash.status).toBe(409);
  });

  it('only the professional can confirm; either party can cancel, freeing the slot', async () => {
    const trainer = await createProfessional('trainer');
    const member = await createUser();
    const slot = futureSlot(48);
    const created = await book(member, trainer, slot);
    const id = created.body.data._id;

    expect((await api().patch(`/api/v1/bookings/${id}`).set(bearer(member.token)).send({ action: 'confirm' })).status).toBe(403);
    const confirmed = await api().patch(`/api/v1/bookings/${id}`).set(bearer(trainer.token)).send({ action: 'confirm', meetingLink: 'https://meet.example.com/abc' });
    expect(confirmed.body.data.status).toBe('confirmed');

    const stranger = await createUser();
    expect((await api().post(`/api/v1/bookings/${id}/cancel`).set(bearer(stranger.token)).send({})).status).toBe(404);
    const cancelled = await api().post(`/api/v1/bookings/${id}/cancel`).set(bearer(member.token)).send({ reason: 'Travelling' });
    expect(cancelled.body.data.status).toBe('cancelled');

    const rebook = await book(await createUser(), trainer, slot);
    expect(rebook.status).toBe(201);
  });

  it('supports reschedule proposals that must be accepted by the other party', async () => {
    const trainer = await createProfessional('trainer');
    const member = await createUser();
    const created = await book(member, trainer, futureSlot(30));
    const id = created.body.data._id;
    const newTime = futureSlot(54);

    const proposed = await api().patch(`/api/v1/bookings/${id}`).set(bearer(member.token)).send({ action: 'propose_reschedule', startAt: newTime.toISOString() });
    expect(proposed.body.data.status).toBe('reschedule_requested');
    expect((await api().patch(`/api/v1/bookings/${id}`).set(bearer(member.token)).send({ action: 'accept_reschedule' })).status).toBe(403);

    const accepted = await api().patch(`/api/v1/bookings/${id}`).set(bearer(trainer.token)).send({ action: 'accept_reschedule' });
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.status).toBe('confirmed');
    expect(new Date(accepted.body.data.startAt).toISOString()).toBe(newTime.toISOString());
  });
});
