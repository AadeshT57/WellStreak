import { describe, expect, it } from 'vitest';
import { Attendance, AuditLog, GymMembership, Notification } from '../src/models/index.js';
import { api, bearer, createGym, createUser } from './helpers.js';

const gymBody = {
  name: 'Peak Performance',
  description: 'Strength gym',
  address: { line1: '22 MG Road', city: 'Pune', state: 'Maharashtra', postalCode: '411001' },
  contactPhone: '+91 98765 43210',
  email: 'peak@test.dev',
  facilities: ['Free weights', 'Showers'],
  operatingHours: [{ day: 1, open: '06:00', close: '22:00' }],
};

describe('gym registration and verification', () => {
  it('creates a pending gym that is hidden from discovery until an admin approves it', async () => {
    const owner = await createUser();
    const admin = await createUser({ roles: ['member', 'admin'] });
    const member = await createUser();

    const created = await api().post('/api/v1/gyms').set(bearer(owner.token)).send(gymBody);
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('pending');
    const gymId = created.body.data._id;

    // The owner gained the gym_owner role on the same account.
    const me = await api().get('/api/v1/users/me').set(bearer(owner.token));
    expect(me.body.data.user.roles).toContain('gym_owner');

    const before = await api().get('/api/v1/gyms').set(bearer(member.token)).query({ q: 'Peak' });
    expect(before.body.data).toHaveLength(0);
    expect((await api().get(`/api/v1/gyms/${gymId}`).set(bearer(member.token))).status).toBe(404);

    const pending = await api().get('/api/v1/admin/gyms/pending').set(bearer(admin.token));
    expect(pending.body.data.some((g) => g._id === gymId)).toBe(true);

    expect((await api().patch(`/api/v1/admin/gyms/${gymId}/verification`).set(bearer(admin.token)).send({ action: 'reject' })).status).toBe(400);
    const info = await api().patch(`/api/v1/admin/gyms/${gymId}/verification`).set(bearer(admin.token)).send({ action: 'request_info', note: 'Upload a registration certificate' });
    expect(info.status).toBe(200);
    expect(info.body.data.verification.infoRequest).toBeTruthy();
    expect((await api().post(`/api/v1/gyms/${gymId}/resubmit`).set(bearer(owner.token)).send({ response: 'Certificate uploaded' })).status).toBe(200);

    const approved = await api().patch(`/api/v1/admin/gyms/${gymId}/verification`).set(bearer(admin.token)).send({ action: 'approve' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('approved');
    expect(await AuditLog.exists({ action: 'gym.approve', targetId: gymId })).toBeTruthy();

    const after = await api().get('/api/v1/gyms').set(bearer(member.token)).query({ city: 'pune', facilities: 'Showers' });
    expect(after.body.data.some((g) => g._id === gymId)).toBe(true);
    expect(after.body.data[0].verification).toBeUndefined();
  });

  it('requires a verified email to register a gym', async () => {
    const unverified = await createUser({ verified: false });
    expect((await api().post('/api/v1/gyms').set(bearer(unverified.token)).send(gymBody)).status).toBe(403);
  });
});

describe('membership lifecycle', () => {
  it('keeps requests pending until the owner approves, then activates with dates', async () => {
    const owner = await createUser();
    const member = await createUser();
    const { gym, plan } = await createGym(owner);

    const req = await api().post(`/api/v1/gyms/${gym._id}/membership-requests`).set(bearer(member.token)).send({ planId: String(plan._id), message: 'Hi!' });
    expect(req.status).toBe(201);
    expect(req.body.data.status).toBe('pending');
    expect(req.body.data.passId).toBeUndefined();
    expect(await Notification.exists({ user: owner.user._id, type: 'membership.requested' })).toBeTruthy();

    const dup = await api().post(`/api/v1/gyms/${gym._id}/membership-requests`).set(bearer(member.token)).send({ planId: String(plan._id) });
    expect(dup.status).toBe(409);

    expect((await api().get(`/api/v1/memberships/${req.body.data._id}/pass`).set(bearer(member.token))).status).toBe(400);
    expect((await api().patch(`/api/v1/memberships/${req.body.data._id}/status`).set(bearer(member.token)).send({ action: 'approve' })).status).toBe(404);

    const approved = await api().patch(`/api/v1/memberships/${req.body.data._id}/status`).set(bearer(owner.token)).send({ action: 'approve' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('active');
    const days = (new Date(approved.body.data.endDate) - new Date(approved.body.data.startDate)) / 86_400_000;
    expect(Math.round(days)).toBe(30);

    const pay = await api().post(`/api/v1/memberships/${req.body.data._id}/payments`).set(bearer(owner.token)).send({ amount: 1000, method: 'upi' });
    expect(pay.status).toBe(201);
    const renew = await api().post(`/api/v1/memberships/${req.body.data._id}/renew`).set(bearer(owner.token)).send({});
    expect(renew.status).toBe(200);
    expect(new Date(renew.body.data.endDate) > new Date(approved.body.data.endDate)).toBe(true);

    const mine = await api().get('/api/v1/memberships/me').set(bearer(member.token));
    expect(mine.body.data[0].status).toBe('active');
  });

  it('expires a membership once its period has ended', async () => {
    const owner = await createUser();
    const member = await createUser();
    const { gym, plan } = await createGym(owner);
    const req = await api().post(`/api/v1/gyms/${gym._id}/membership-requests`).set(bearer(member.token)).send({ planId: String(plan._id) });
    await api().patch(`/api/v1/memberships/${req.body.data._id}/status`).set(bearer(owner.token)).send({ action: 'approve' });
    await GymMembership.updateOne({ _id: req.body.data._id }, { $set: { endDate: new Date(Date.now() - 24 * 60 * 60 * 1000) } });

    const roster = await api().get(`/api/v1/gyms/${gym._id}/members`).set(bearer(owner.token));
    expect(roster.status).toBe(200);
    expect(roster.body.data[0].status).toBe('expired');
    expect(await Notification.exists({ user: member.user._id, type: 'membership.expired' })).toBeTruthy();

    const activeOnly = await api().get(`/api/v1/gyms/${gym._id}/members`).set(bearer(owner.token)).query({ status: 'active' });
    expect(activeOnly.body.data).toHaveLength(0);
  });

  it('does not allow members to request membership at unapproved gyms', async () => {
    const owner = await createUser();
    const member = await createUser();
    const { gym } = await createGym(owner, { status: 'pending' });
    expect((await api().post(`/api/v1/gyms/${gym._id}/membership-requests`).set(bearer(member.token)).send({})).status).toBe(404);
  });
});

describe('QR attendance', () => {
  async function activeMember() {
    const owner = await createUser();
    const member = await createUser({ name: 'Riya Member' });
    const { gym, plan } = await createGym(owner);
    const req = await api().post(`/api/v1/gyms/${gym._id}/membership-requests`).set(bearer(member.token)).send({ planId: String(plan._id) });
    await api().patch(`/api/v1/memberships/${req.body.data._id}/status`).set(bearer(owner.token)).send({ action: 'approve' });
    return { owner, member, gym, membershipId: req.body.data._id };
  }

  it('issues an opaque signed pass and allows another visit the same day', async () => {
    const { owner, member, gym, membershipId } = await activeMember();
    const pass = await api().get(`/api/v1/memberships/${membershipId}/pass`).set(bearer(member.token));
    expect(pass.status).toBe(200);
    const { token, qrDataUrl } = pass.body.data;
    expect(qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(token).toMatch(/^FS1\./);
    expect(token).not.toContain(membershipId);
    expect(token).not.toContain(String(member.user._id));

    const first = await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(gym._id), token });
    expect(first.status).toBe(201);
    expect(first.body.data.member.name).toBe('Riya Member');

    const second = await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(gym._id), token });
    expect(second.status).toBe(201);
    expect(second.body.data.sameVisit).toBe(true);

    const refreshed = await api().get(`/api/v1/memberships/${membershipId}/pass`).set(bearer(member.token));
    const withNewCode = await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(gym._id), token: refreshed.body.data.token });
    expect(withNewCode.status).toBe(201);
    expect(withNewCode.body.data.sameVisit).toBe(true);

    await Attendance.updateOne({ _id: first.body.data.attendance._id }, { $set: { checkedInAt: new Date(Date.now() - 61 * 60 * 1000) } });
    const later = await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(gym._id), token });
    expect(later.status).toBe(201);
    expect(later.body.data.sameVisit).toBe(false);

    const history = await api().get('/api/v1/attendance/history').set(bearer(member.token));
    expect(history.body.data).toHaveLength(2);
  });

  it('checks out at the desk or from the member, and closes a forgotten visit after 6 hours', async () => {
    const { owner, member, gym, membershipId } = await activeMember();
    const { token } = (await api().get(`/api/v1/memberships/${membershipId}/pass`).set(bearer(member.token))).body.data;
    await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(gym._id), token });

    const out = await api().post('/api/v1/attendance/check-out').set(bearer(owner.token)).send({ gymId: String(gym._id), token });
    expect(out.status).toBe(200);
    expect(out.body.data.attendance.checkOutMethod).toBe('qr');

    const again = await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(gym._id), token });
    expect(again.status).toBe(201);
    expect(again.body.data.sameVisit).toBe(false);
    const self = await api().post('/api/v1/attendance/check-out/me').set(bearer(member.token)).send({ membershipId });
    expect(self.status).toBe(200);
    expect(self.body.data.attendance.checkOutMethod).toBe('self');

    const forgotten = await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(gym._id), token });
    await Attendance.updateOne({ _id: forgotten.body.data.attendance._id }, { $set: { checkedInAt: new Date(Date.now() - 7 * 60 * 60 * 1000) } });
    const history = await api().get('/api/v1/attendance/history').set(bearer(member.token));
    const closed = history.body.data.find((row) => row._id === forgotten.body.data.attendance._id);
    expect(closed.checkOutMethod).toBe('auto');
    expect(new Date(closed.checkedOutAt) - new Date(closed.checkedInAt)).toBe(6 * 60 * 60 * 1000);
    expect(history.body.meta.summary.autoCheckoutHours).toBe(6);

    expect((await api().patch('/api/v1/attendance/auto-checkout').set(bearer(member.token)).send({ hours: 12 })).status).toBe(200);
    const longer = await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(gym._id), token });
    await Attendance.updateOne({ _id: longer.body.data.attendance._id }, { $set: { checkedInAt: new Date(Date.now() - 7 * 60 * 60 * 1000) } });
    const stillOpen = await api().get('/api/v1/attendance/history').set(bearer(member.token));
    const kept = stillOpen.body.data.find((row) => row._id === longer.body.data.attendance._id);
    expect(kept.checkedOutAt).toBeUndefined();
    expect(stillOpen.body.meta.summary.autoCheckoutHours).toBe(12);
  });

  it('rejects tampered tokens, other gyms\' passes and inactive memberships', async () => {
    const { owner, member, gym, membershipId } = await activeMember();
    const { token } = (await api().get(`/api/v1/memberships/${membershipId}/pass`).set(bearer(member.token))).body.data;

    const tampered = token.slice(0, -2) + (token.endsWith('A') ? 'BB' : 'AA');
    expect((await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(gym._id), token: tampered })).status).toBe(400);

    const { gym: otherGym } = await createGym(owner, { name: 'Second Gym' });
    expect((await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(otherGym._id), token })).status).toBe(403);

    const stranger = await createUser({ roles: ['member', 'gym_owner'] });
    expect((await api().post('/api/v1/attendance/check-in').set(bearer(stranger.token)).send({ gymId: String(gym._id), token })).status).toBe(404);

    await GymMembership.updateOne({ _id: membershipId }, { status: 'suspended' });
    expect((await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(gym._id), token })).status).toBe(403);
  });

  it('rejects expired pass tokens', async () => {
    const { owner, gym } = await activeMember();
    const expired = `FS1.abc.${Math.floor(Date.now() / 1000) - 10}.sig`;
    expect((await api().post('/api/v1/attendance/check-in').set(bearer(owner.token)).send({ gymId: String(gym._id), token: expired })).status).toBe(400);
  });
});
