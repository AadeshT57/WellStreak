import request from 'supertest';
import app from '../src/app.js';
import {
  Availability,
  Gym,
  MembershipPlan,
  NutritionistProfile,
  TrainerProfile,
  User,
  UserProfile,
} from '../src/models/index.js';
import { hashPassword } from '../src/services/auth.service.js';
import { signAccessToken } from '../src/services/token.service.js';

export const ORIGIN = 'http://localhost:5173';
export const api = () => request(app);

/** Headers a real browser client sends to cookie-authenticated endpoints. */
export const browser = { Origin: ORIGIN, 'X-WellStreak-Client': 'web' };
export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

let counter = 0;
export const uniqueEmail = (prefix = 'user') => `${prefix}.${Date.now()}.${counter++}@test.dev`;

/** Creates a user directly in the database and returns it with a valid access token. */
export async function createUser({ name = 'Test User', email = uniqueEmail(), password = 'Password123', roles = ['member'], verified = true, timezone = 'UTC' } = {}) {
  const user = await User.create({ name, email, passwordHash: await hashPassword(password), roles, emailVerified: verified });
  await UserProfile.create({ user: user._id, timezone });
  const fresh = await User.findById(user._id).select('+tokenVersion');
  return { user: fresh, token: signAccessToken(fresh), password, email };
}

export async function createProfessional(type = 'trainer', { status = 'approved', timezone = 'UTC', weekly } = {}) {
  const pro = await createUser({ name: `${type} pro`, roles: ['member', type], timezone });
  const Model = type === 'trainer' ? TrainerProfile : NutritionistProfile;
  await Model.create({ user: pro.user._id, verificationStatus: status, bio: 'Bio', specializations: ['General'], fee: 500, offersOnline: true, offersInPerson: true });
  await Availability.create({
    user: pro.user._id,
    professionalType: type,
    timezone,
    sessionDurationMinutes: 60,
    weekly: weekly || [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, start: '00:00', end: '23:00' })),
  });
  return pro;
}

export async function createGym(owner, { status = 'approved', name = 'Test Gym' } = {}) {
  if (!owner.user.roles.includes('gym_owner')) {
    await User.updateOne({ _id: owner.user._id }, { $addToSet: { roles: 'gym_owner' } });
  }
  const gym = await Gym.create({
    owner: owner.user._id,
    name,
    slug: `${name.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}-${counter++}`,
    address: { line1: '1 Main St', city: 'Pune', state: 'MH', postalCode: '411001' },
    contactPhone: '+91 9999999999',
    email: 'gym@test.dev',
    status,
  });
  const plan = await MembershipPlan.create({ gym: gym._id, name: 'Monthly', planType: 'monthly', durationDays: 30, price: 1000 });
  return { gym, plan };
}

/** Next whole hour at least `hoursAhead` hours away (UTC), matching hourly availability slots. */
export function futureSlot(hoursAhead = 26) {
  const d = new Date(Date.now() + hoursAhead * 3600_000);
  d.setUTCMinutes(0, 0, 0);
  if (d.getUTCHours() === 23) d.setUTCHours(22);
  return d;
}
