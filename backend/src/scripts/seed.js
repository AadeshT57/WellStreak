/**
 * Development/demo seed data. Refuses to run outside NODE_ENV=development.
 *   npm run seed            -> seeds an empty database
 *   npm run seed -- --reset -> wipes WellStreak collections first
 */
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { ADMIN_PERMISSIONS } from '../constants/index.js';
import {
  Attendance,
  Availability,
  BodyMeasurement,
  Booking,
  Connection,
  DataAccessGrant,
  Exercise,
  FitnessGoal,
  Gym,
  GymMembership,
  MealPlan,
  MembershipPlan,
  Notification,
  NutritionLog,
  NutritionistProfile,
  ProfessionalVerification,
  TrainerProfile,
  User,
  UserProfile,
  Workout,
  WorkoutPlan,
} from '../models/index.js';
import { hashPassword } from '../services/auth.service.js';
import { randomToken } from '../utils/crypto.js';
import { addDays, dateKeyInZone, zonedTimeToUtc } from '../utils/time.js';
import { upsertSystemExercises } from './exercise-library.js';

if (env.NODE_ENV !== 'development') {
  console.error('Refusing to seed: NODE_ENV must be "development". Seed data must never reach production.');
  process.exit(1);
}

const TZ = 'Asia/Kolkata';
const DEMO_PASSWORD = 'Demo@12345';
const ADMIN_PASSWORD = 'Admin@123456';

await connectDB();

if (process.argv.includes('--reset')) {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
  console.log('Database cleared.');
} else if (await User.exists({ email: 'admin@wellstreak.dev' })) {
  console.log('Demo data already present. Run "npm run seed -- --reset" to recreate it.');
  await disconnectDB();
  process.exit(0);
}

await upsertSystemExercises(Exercise);
const passwordHash = await hashPassword(DEMO_PASSWORD);

async function makeUser(name, email, roles, profile = {}, overrides = {}) {
  const user = await User.create({ name, email, passwordHash: overrides.passwordHash || passwordHash, roles, emailVerified: true, emailVerifiedAt: new Date() });
  await UserProfile.create({ user: user._id, timezone: TZ, onboardingCompleted: true, city: 'Pune', state: 'Maharashtra', ...profile });
  return user;
}

/* ---------------- Users ---------------- */
const admin = await makeUser('Platform Admin', 'admin@wellstreak.dev', ['member', 'admin'], {}, { passwordHash: await hashPassword(ADMIN_PASSWORD) });
await User.updateOne({ _id: admin._id }, { $set: { adminPermissions: [...ADMIN_PERMISSIONS] } });
// A limited administrator, to demonstrate granular privileges.
const moderator = await makeUser('Maya Moderator', 'moderator@wellstreak.dev', ['member', 'admin']);
await User.updateOne({ _id: moderator._id }, { $set: { adminPermissions: ['users.read', 'gyms.review', 'professionals.review', 'reports.manage'] } });
const aarav = await makeUser('Aarav Sharma', 'aarav@wellstreak.dev', ['member'], {
  dateOfBirth: new Date('1995-04-12'), gender: 'male', heightCm: 176, currentWeightKg: 84, targetWeightKg: 76,
  fitnessGoal: 'weight_loss', activityLevel: 'moderate', preferredWorkoutTypes: ['strength', 'cardio'], dietaryPreference: 'eggetarian', experienceLevel: 'intermediate',
});
const priya = await makeUser('Priya Nair', 'priya@wellstreak.dev', ['member'], { heightCm: 162, currentWeightKg: 58, targetWeightKg: 56, fitnessGoal: 'strength', experienceLevel: 'beginner', city: 'Mumbai' });
const rohan = await makeUser('Rohan Mehta', 'rohan@wellstreak.dev', ['member'], { heightCm: 181, currentWeightKg: 72, fitnessGoal: 'muscle_gain', experienceLevel: 'beginner', city: 'Mumbai' });
const sneha = await makeUser('Sneha Kulkarni', 'sneha@wellstreak.dev', ['member'], { onboardingCompleted: false });

const vikram = await makeUser('Vikram Singh', 'vikram@wellstreak.dev', ['member', 'gym_owner']);
const meera = await makeUser('Meera Iyer', 'meera@wellstreak.dev', ['member', 'gym_owner'], { city: 'Bengaluru', state: 'Karnataka' });

const arjun = await makeUser('Arjun Rao', 'arjun@wellstreak.dev', ['member', 'trainer']);
const kavya = await makeUser('Kavya Reddy', 'kavya@wellstreak.dev', ['member', 'trainer'], { city: 'Mumbai' });
const dev = await makeUser('Dev Patel', 'dev@wellstreak.dev', ['member', 'trainer']);
const ananya = await makeUser('Dr. Ananya Gupta', 'ananya@wellstreak.dev', ['member', 'nutritionist']);
const rahul = await makeUser('Rahul Verma', 'rahul@wellstreak.dev', ['member', 'nutritionist'], { city: 'Mumbai' });

/* ---------------- Professional profiles ---------------- */
const pro = (user, extra) => ({
  user: user._id, languages: ['English', 'Hindi'], offersOnline: true, offersInPerson: true, currency: 'INR', state: 'Maharashtra', ...extra,
});
await TrainerProfile.create([
  pro(arjun, { headline: 'Strength & fat-loss coach', bio: 'I help busy professionals build sustainable strength habits with progressive, evidence-based programming.', qualifications: ['B.Sc. Sports Science'], certifications: [{ name: 'NSCA-CPT', issuer: 'NSCA', year: 2019 }], specializations: ['Strength training', 'Fat loss'], experienceYears: 7, fee: 1200, city: 'Pune', verificationStatus: 'approved', verifiedAt: new Date() }),
  pro(kavya, { headline: 'Mobility, yoga & functional fitness', bio: 'Certified yoga teacher and functional trainer focused on mobility, posture and pain-free movement.', qualifications: ['RYT-500'], certifications: [{ name: 'ACE Personal Trainer', issuer: 'ACE', year: 2020 }], specializations: ['Yoga', 'Mobility', 'Functional training'], experienceYears: 5, fee: 900, city: 'Mumbai', verificationStatus: 'approved', verifiedAt: new Date() }),
  pro(dev, { headline: 'HIIT and conditioning', bio: 'Conditioning coach for athletes and beginners alike.', qualifications: ['Diploma in Fitness Training'], specializations: ['HIIT', 'Endurance'], experienceYears: 3, fee: 700, city: 'Pune', verificationStatus: 'pending' }),
]);
await NutritionistProfile.create([
  pro(ananya, { headline: 'Clinical dietitian — sustainable nutrition', bio: 'Registered dietitian helping clients build balanced, culturally familiar eating habits.', qualifications: ['M.Sc. Clinical Nutrition', 'Registered Dietitian'], specializations: ['Weight management', 'Vegetarian nutrition'], experienceYears: 9, fee: 1500, city: 'Pune', verificationStatus: 'approved', verifiedAt: new Date() }),
  pro(rahul, { headline: 'Sports nutrition for active people', bio: 'Sports nutritionist focusing on performance fuelling and body composition.', qualifications: ['M.Sc. Sports Nutrition'], certifications: [{ name: 'ISSN-SNS', issuer: 'ISSN', year: 2021 }], specializations: ['Sports nutrition', 'Muscle gain'], experienceYears: 4, fee: 1000, city: 'Mumbai', verificationStatus: 'approved', verifiedAt: new Date() }),
]);
await ProfessionalVerification.create([
  { user: arjun._id, professionalType: 'trainer', status: 'approved', reviewedBy: admin._id, reviewedAt: new Date(), history: [{ action: 'approve', status: 'approved', by: admin._id }] },
  { user: kavya._id, professionalType: 'trainer', status: 'approved', reviewedBy: admin._id, reviewedAt: new Date() },
  { user: dev._id, professionalType: 'trainer', status: 'pending', submissionNote: 'Certificates available on request.', history: [{ action: 'submitted', status: 'pending', by: dev._id }] },
  { user: ananya._id, professionalType: 'nutritionist', status: 'approved', reviewedBy: admin._id, reviewedAt: new Date() },
  { user: rahul._id, professionalType: 'nutritionist', status: 'approved', reviewedBy: admin._id, reviewedAt: new Date() },
]);

const weekly = [1, 2, 3, 4, 5, 6].flatMap((d) => [
  { dayOfWeek: d, start: '07:00', end: '12:00' },
  { dayOfWeek: d, start: '16:00', end: '20:00' },
]);
await Availability.create([
  ...[arjun, kavya, dev].map((u) => ({ user: u._id, professionalType: 'trainer', timezone: TZ, sessionDurationMinutes: 60, weekly })),
  ...[ananya, rahul].map((u) => ({ user: u._id, professionalType: 'nutritionist', timezone: TZ, sessionDurationMinutes: 45, bufferMinutes: 15, weekly })),
]);

/* ---------------- Gyms & plans ---------------- */
const hours = [0, 1, 2, 3, 4, 5, 6].map((day) => (day === 0 ? { day, open: '07:00', close: '13:00' } : { day, open: '05:30', close: '22:30' }));
const [ironTemple, pulse, zen] = await Gym.create([
  {
    owner: vikram._id, name: 'Iron Temple Fitness', slug: 'iron-temple-fitness', timezone: TZ, status: 'approved',
    description: 'A strength-focused gym with Olympic lifting platforms, a dedicated functional zone and certified coaches on every shift.',
    address: { line1: '12 Baner Road', city: 'Pune', state: 'Maharashtra', postalCode: '411045', country: 'India' },
    location: { type: 'Point', coordinates: [73.7868, 18.559] },
    contactPhone: '+91 98200 11111', email: 'hello@irontemple.example', operatingHours: hours,
    facilities: ['Free weights', 'Olympic platforms', 'Cardio zone', 'Locker rooms', 'Showers', 'Parking'],
    workoutCategories: ['strength', 'crossfit', 'hiit', 'cardio'],
    verification: { submittedAt: addDays(new Date(), -60), reviewedAt: addDays(new Date(), -58), reviewedBy: admin._id, history: [{ action: 'approve', status: 'approved', by: admin._id }] },
  },
  {
    owner: vikram._id, name: 'Pulse Fitness Club', slug: 'pulse-fitness-club', timezone: TZ, status: 'approved',
    description: 'Bright, community-driven club with group classes, a spin studio and a recovery lounge.',
    address: { line1: '88 Linking Road, Bandra West', city: 'Mumbai', state: 'Maharashtra', postalCode: '400050', country: 'India' },
    location: { type: 'Point', coordinates: [72.8347, 19.0596] },
    contactPhone: '+91 98200 22222', email: 'team@pulseclub.example', operatingHours: hours,
    facilities: ['Group classes', 'Spin studio', 'Steam room', 'Cardio zone', 'Locker rooms'],
    workoutCategories: ['cardio', 'yoga', 'pilates', 'hiit'],
    verification: { submittedAt: addDays(new Date(), -40), reviewedAt: addDays(new Date(), -39), reviewedBy: admin._id },
  },
  {
    owner: meera._id, name: 'Zen Strength Studio', slug: 'zen-strength-studio', timezone: TZ, status: 'pending',
    description: 'Boutique studio combining yoga, pilates and small-group strength.',
    address: { line1: '5 Indiranagar 100 Ft Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560038', country: 'India' },
    contactPhone: '+91 98200 33333', email: 'hi@zenstrength.example', operatingHours: hours,
    facilities: ['Yoga studio', 'Reformer pilates', 'Showers'], workoutCategories: ['yoga', 'pilates', 'strength'],
    verification: { submittedAt: addDays(new Date(), -2), history: [{ action: 'submitted', status: 'pending', by: meera._id }] },
  },
]);

const planDefs = (gym, base) => [
  { gym: gym._id, name: 'Monthly', planType: 'monthly', durationDays: 30, price: base, benefits: ['Full gym access', 'Locker'], facilitiesIncluded: gym.facilities.slice(0, 3), terms: 'Non-transferable. Valid photo ID required.' },
  { gym: gym._id, name: 'Quarterly', planType: 'quarterly', durationDays: 90, price: Math.round(base * 2.7), benefits: ['Full gym access', 'Locker', '1 PT intro session'], facilitiesIncluded: gym.facilities.slice(0, 4) },
  { gym: gym._id, name: 'Half-yearly', planType: 'half_yearly', durationDays: 182, price: Math.round(base * 5), benefits: ['Full gym access', 'Locker', '2 PT sessions'], facilitiesIncluded: gym.facilities },
  { gym: gym._id, name: 'Annual', planType: 'yearly', durationDays: 365, price: Math.round(base * 9), benefits: ['Full gym access', 'Locker', 'Quarterly body composition check', 'Guest passes'], facilitiesIncluded: gym.facilities },
];
const ironPlans = await MembershipPlan.create(planDefs(ironTemple, 2500));
await MembershipPlan.create(planDefs(pulse, 3200));
await MembershipPlan.create(planDefs(zen, 4000));
const pulsePlans = await MembershipPlan.find({ gym: pulse._id }).sort({ price: 1 }).lean();

const snap = (p) => ({ name: p.name, durationDays: p.durationDays, price: p.price, currency: p.currency || 'INR' });
const aaravStart = addDays(new Date(), -40);
const aaravMembership = await GymMembership.create({
  member: aarav._id, gym: ironTemple._id, plan: ironPlans[1]._id, planSnapshot: snap(ironPlans[1]), status: 'active',
  startDate: aaravStart, endDate: addDays(aaravStart, 90), passId: randomToken(18),
  payments: [{ amount: ironPlans[1].price, method: 'upi', status: 'paid', reference: 'UPI-DEMO-1001', paidAt: aaravStart, recordedBy: vikram._id }],
  history: [{ action: 'requested', status: 'pending', by: aarav._id, at: addDays(aaravStart, -1) }, { action: 'approved', status: 'active', by: vikram._id, at: aaravStart }],
});
await GymMembership.create({
  member: priya._id, gym: ironTemple._id, plan: ironPlans[0]._id, planSnapshot: snap(ironPlans[0]), status: 'pending', requestMessage: 'Looking to start strength training in the evenings.',
  history: [{ action: 'requested', status: 'pending', by: priya._id }],
});
const rohanStart = addDays(new Date(), -25);
await GymMembership.create({
  member: rohan._id, gym: pulse._id, plan: pulsePlans[0]._id, planSnapshot: snap(pulsePlans[0]), status: 'active',
  startDate: rohanStart, endDate: addDays(rohanStart, 30), passId: randomToken(18),
  payments: [{ amount: pulsePlans[0].price, method: 'cash', status: 'paid', paidAt: rohanStart, recordedBy: vikram._id }],
  history: [{ action: 'approved', status: 'active', by: vikram._id, at: rohanStart }],
});

for (let i = 1; i <= 12; i += 2) {
  const at = addDays(new Date(), -i);
  await Attendance.create({ membership: aaravMembership._id, member: aarav._id, gym: ironTemple._id, checkedInAt: at, dayKey: dateKeyInZone(at, TZ), checkedInBy: vikram._id });
}

/* ---------------- Connections & grants ---------------- */
async function connect(member, professional, type, scopes) {
  const c = await Connection.create({ type, initiatedBy: member._id, member: member._id, professional: professional._id, status: 'accepted', acceptedAt: addDays(new Date(), -30), requestedPermissions: scopes, grantedPermissions: scopes });
  await DataAccessGrant.create({ member: member._id, grantee: professional._id, granteeRole: type === 'member_trainer' ? 'trainer' : 'nutritionist', connection: c._id, scopes });
  return c;
}
const aaravArjun = await connect(aarav, arjun, 'member_trainer', ['workouts:read', 'weight:read', 'measurements:read', 'goals:read', 'plans:read', 'notes:write']);
await connect(aarav, ananya, 'member_nutritionist', ['nutrition:read', 'weight:read', 'goals:read', 'plans:read', 'notes:write']);
await connect(rohan, kavya, 'member_trainer', ['workouts:read', 'goals:read']);
await Connection.create({ type: 'member_trainer', initiatedBy: priya._id, member: priya._id, professional: arjun._id, status: 'pending', message: 'Hi Arjun, I would love help getting started with lifting.', requestedPermissions: ['workouts:read', 'goals:read', 'notes:write'] });
await Connection.create({ type: 'trainer_gym', initiatedBy: arjun._id, professional: arjun._id, gym: ironTemple._id, status: 'accepted', acceptedAt: addDays(new Date(), -50) });
await Connection.create({ type: 'trainer_gym', initiatedBy: vikram._id, professional: kavya._id, gym: pulse._id, status: 'accepted', acceptedAt: addDays(new Date(), -35) });
await Connection.create({ type: 'nutritionist_gym', initiatedBy: ananya._id, professional: ananya._id, gym: ironTemple._id, status: 'pending', message: 'Happy to run monthly nutrition clinics for your members.' });
aaravArjun.notes.push({ author: arjun._id, body: 'Great squat depth this week. Keep the tempo controlled on the way down.' });
await aaravArjun.save();

/* ---------------- Plans ---------------- */
const lib = Object.fromEntries((await Exercise.find({ isSystem: true }).lean()).map((e) => [e.name, e._id]));
const ex = (name, day, sets, reps, restSeconds, instructions) => ({ exercise: lib[name], name, day, sets, reps, restSeconds, instructions });
const fullBody = {
  name: 'Foundations: 3-day full body', description: 'Progressive full-body plan focused on compound lifts and conditioning.', durationWeeks: 8, frequencyPerWeek: 3,
  exercises: [
    ex('Barbell Back Squat', 1, 4, '6-8', 120, 'Brace before each rep.'), ex('Bench Press', 1, 4, '6-8', 120), ex('Seated Cable Row', 1, 3, '10-12', 90), ex('Plank', 1, 3, '45s', 60),
    ex('Romanian Deadlift', 2, 4, '8', 120), ex('Overhead Press', 2, 3, '8', 90), ex('Lat Pulldown', 2, 3, '10-12', 90), ex('Kettlebell Swing', 2, 3, '15', 60),
    ex('Walking Lunge', 3, 3, '12/leg', 90), ex('Incline Dumbbell Press', 3, 3, '10', 90), ex('Barbell Row', 3, 3, '8-10', 90), ex('Rowing Machine', 3, 1, '10 min', 0),
  ],
  notes: 'Increase load by 2.5 kg when you complete all sets at the top of the rep range.',
};
await WorkoutPlan.create({ ...fullBody, createdBy: arjun._id, isTemplate: true });
const assignedWorkout = await WorkoutPlan.create({ ...fullBody, createdBy: arjun._id, isTemplate: false, assignedTo: aarav._id, startDate: addDays(new Date(), -21), status: 'active' });

const balanced = {
  name: 'Balanced eggetarian fat-loss plan', description: 'Moderate calorie deficit with high protein and familiar Indian meals.', durationDays: 28,
  meals: [
    { category: 'breakfast', items: [{ name: 'Vegetable omelette (2 eggs)', quantity: 1, unit: 'serving', calories: 220, proteinG: 14, carbsG: 4, fatsG: 15 }, { name: 'Multigrain toast', quantity: 2, unit: 'slice', calories: 160, proteinG: 6, carbsG: 28, fatsG: 2 }] },
    { category: 'lunch', items: [{ name: 'Dal', quantity: 1, unit: 'bowl', calories: 180, proteinG: 10, carbsG: 25, fatsG: 4 }, { name: 'Brown rice', quantity: 0.75, unit: 'cup', calories: 160, proteinG: 4, carbsG: 34, fatsG: 1 }, { name: 'Mixed salad', quantity: 1, unit: 'bowl', calories: 60, proteinG: 2, carbsG: 10, fatsG: 1 }] },
    { category: 'evening_snack', items: [{ name: 'Greek yoghurt', quantity: 150, unit: 'g', calories: 130, proteinG: 15, carbsG: 6, fatsG: 4 }] },
    { category: 'dinner', items: [{ name: 'Paneer tikka', quantity: 120, unit: 'g', calories: 300, proteinG: 22, carbsG: 8, fatsG: 20 }, { name: 'Roti', quantity: 2, unit: 'piece', calories: 200, proteinG: 6, carbsG: 36, fatsG: 4 }] },
  ],
  instructions: 'Drink 2.5–3 L of water daily. Swap items within the same meal category as needed.',
  dietaryNotes: 'General guidance only — not medical advice.',
};
await MealPlan.create({ ...balanced, createdBy: ananya._id, isTemplate: true });
await MealPlan.create({ ...balanced, createdBy: ananya._id, isTemplate: false, assignedTo: aarav._id, startDate: addDays(new Date(), -14), status: 'active' });

/* ---------------- Aarav's personal tracking ---------------- */
const workouts = [];
for (let week = 6; week >= 0; week -= 1) {
  for (const [offset, day] of [[0, 1], [2, 2], [4, 3]]) {
    const date = addDays(new Date(), -(week * 7 + (6 - offset)));
    if (date > new Date()) continue;
    const progression = (6 - week) * 2.5;
    const dayExercises = fullBody.exercises.filter((e) => e.day === day).map((e) => ({
      exercise: e.exercise, name: e.name,
      sets: Array.from({ length: e.sets }, () => ({ reps: 8, weightKg: ['Plank', 'Rowing Machine', 'Kettlebell Swing'].includes(e.name) ? undefined : 40 + progression })),
    }));
    workouts.push({ user: aarav._id, title: `Full body — day ${day}`, category: 'strength', date, durationMinutes: 55 + (day * 5), caloriesBurned: 380 + day * 20, exercises: dayExercises, workoutPlan: assignedWorkout._id });
  }
}
workouts.push({ user: aarav._id, title: 'Evening run', category: 'cardio', date: addDays(new Date(), -2), durationMinutes: 32, caloriesBurned: 340, exercises: [{ exercise: lib['Outdoor Run'], name: 'Outdoor Run', sets: [{ durationSeconds: 1920, distanceKm: 5.2 }] }] });
await Workout.create(workouts);

const measurements = [];
for (let w = 8; w >= 0; w -= 1) {
  measurements.push({ user: aarav._id, date: addDays(new Date(), -w * 7), weightKg: +(84 - (8 - w) * 0.45).toFixed(1), bodyFatPct: +(24 - (8 - w) * 0.3).toFixed(1), waistCm: +(94 - (8 - w) * 0.5).toFixed(1), chestCm: 102, armCm: 34 });
}
await BodyMeasurement.create(measurements);
await UserProfile.updateOne({ user: aarav._id }, { $set: { currentWeightKg: measurements[measurements.length - 1].weightKg } });

const meals = [];
// Twelve consecutive days, including today, so the demo account opens on a 12-day streak.
for (let d = 11; d >= 0; d -= 1) {
  for (const meal of balanced.meals) meals.push({ user: aarav._id, date: zonedTimeToUtc(dateKeyInZone(addDays(new Date(), -d), TZ), { breakfast: '08:30', lunch: '13:30', evening_snack: '17:30', dinner: '20:30' }[meal.category], TZ), mealCategory: meal.category, items: meal.items });
}
for (const m of meals) await NutritionLog.create(m);

await FitnessGoal.create([
  { user: aarav._id, type: 'weight_loss', title: 'Reach 76 kg', unit: 'kg', startValue: 84, currentValue: measurements[measurements.length - 1].weightKg, targetValue: 76, targetDate: addDays(new Date(), 90), progress: measurements.map((m) => ({ value: m.weightKg, at: m.date })) },
  { user: aarav._id, type: 'strength', title: 'Squat 100 kg for 5 reps', unit: 'kg', startValue: 60, currentValue: 75, targetValue: 100, targetDate: addDays(new Date(), 120) },
  { user: aarav._id, type: 'endurance', title: 'Run 5 km under 30 minutes', status: 'completed', completedAt: addDays(new Date(), -10) },
]);

/* ---------------- Bookings ---------------- */
function nextWeekdayAt(daysAhead, time) {
  let d = addDays(new Date(), daysAhead);
  while (new Date(d).getUTCDay() === 0) d = addDays(d, 1);
  return zonedTimeToUtc(dateKeyInZone(d, TZ), time, TZ);
}
const upcoming1 = nextWeekdayAt(2, '08:00');
const upcoming2 = nextWeekdayAt(3, '17:00');
const past = nextWeekdayAt(-6, '09:00');
await Booking.create([
  { member: aarav._id, professional: arjun._id, professionalType: 'trainer', startAt: upcoming1, endAt: new Date(upcoming1.getTime() + 3600_000), mode: 'in_person', location: 'Iron Temple Fitness, Baner', fee: 1200, status: 'confirmed', history: [{ action: 'requested', by: aarav._id }, { action: 'confirm', status: 'confirmed', by: arjun._id }] },
  { member: aarav._id, professional: ananya._id, professionalType: 'nutritionist', startAt: upcoming2, endAt: new Date(upcoming2.getTime() + 45 * 60_000), mode: 'online', fee: 1500, status: 'requested', memberNote: 'Monthly review of my meal plan.', history: [{ action: 'requested', by: aarav._id }] },
  { member: aarav._id, professional: arjun._id, professionalType: 'trainer', startAt: past, endAt: new Date(past.getTime() + 3600_000), mode: 'in_person', fee: 1200, status: 'completed', history: [{ action: 'complete', status: 'completed', by: arjun._id }] },
  { member: rohan._id, professional: kavya._id, professionalType: 'trainer', startAt: nextWeekdayAt(1, '18:00'), endAt: new Date(nextWeekdayAt(1, '18:00').getTime() + 3600_000), mode: 'online', meetingLink: 'https://meet.example.com/demo', fee: 900, status: 'confirmed' },
]);

/* ---------------- Notifications ---------------- */
await Notification.create([
  { user: aarav._id, type: 'plan.workout_assigned', category: 'plan', title: 'Arjun Rao assigned you a workout plan', body: fullBody.name, link: `/app/plans/workout/${assignedWorkout._id}` },
  { user: aarav._id, type: 'booking.confirmed', category: 'booking', title: 'Arjun Rao confirmed your training session', link: '/app/appointments' },
  { user: aarav._id, type: 'membership.approved', category: 'membership', title: 'Your membership at Iron Temple Fitness is active', link: '/app/memberships', readAt: new Date() },
  { user: vikram._id, type: 'membership.requested', category: 'membership', title: 'New membership request', body: 'Priya Nair requested to join Iron Temple Fitness (Monthly).', link: '/app/gym/requests' },
  { user: arjun._id, type: 'connection.trainer_requested', category: 'connection', title: 'New client request from Priya Nair', link: '/app/trainer/clients' },
  { user: admin._id, type: 'admin.gym_pending', category: 'verification', title: 'New gym awaiting verification', body: 'Zen Strength Studio', link: '/app/admin/gyms' },
  { user: admin._id, type: 'admin.verification_pending', category: 'verification', title: 'New trainer verification request', body: 'Dev Patel', link: '/app/admin/verifications' },
]);

console.log(`
WellStreak demo data created.
  Admin:          admin@wellstreak.dev / ${ADMIN_PASSWORD}  (super administrator)
  All other users use the password: ${DEMO_PASSWORD}
  Moderator:      moderator@ (admin limited to users, gyms, professionals, reports)
  Members:        aarav@ (rich demo data), priya@, rohan@, sneha@ (new user)
  Gym owners:     vikram@ (2 approved gyms), meera@ (pending gym)
  Trainers:       arjun@, kavya@ (verified), dev@ (pending)
  Nutritionists:  ananya@, rahul@ (verified)
  (all emails end in @wellstreak.dev)
`);
await disconnectDB();
