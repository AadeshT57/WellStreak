import { describe, expect, it } from 'vitest';
import { UserProfile } from '../src/models/index.js';
import { api, bearer, createUser } from './helpers.js';

describe('independent member fitness tracking', () => {
  it('shows a helpful empty dashboard for new users', async () => {
    const member = await createUser();
    const res = await api().get('/api/v1/fitness/dashboard').set(bearer(member.token));
    expect(res.status).toBe(200);
    expect(res.body.data.isNewUser).toBe(true);
    expect(res.body.data.weeklySummary.workouts).toBe(0);
    expect(res.body.data.streak).toMatchObject({ current: 0, longest: 0, loggedToday: false, atRisk: false });
  });

  it('logs workouts with sets and reports weekly stats', async () => {
    const member = await createUser();
    const res = await api()
      .post('/api/v1/fitness/workouts')
      .set(bearer(member.token))
      .send({ title: 'Push', category: 'strength', date: new Date().toISOString(), durationMinutes: 50, exercises: [{ name: 'Bench', sets: [{ reps: 5, weightKg: 80 }, { reps: 5, weightKg: 80 }] }] });
    expect(res.status).toBe(201);
    const stats = await api().get('/api/v1/fitness/workouts/stats').set(bearer(member.token));
    expect(stats.body.data.weekly.at(-1).volumeKg).toBe(800);
    const list = await api().get('/api/v1/fitness/workouts').set(bearer(member.token));
    expect(list.body.meta.total).toBe(1);
  });

  it('records measurements and keeps the profile weight in sync', async () => {
    const member = await createUser();
    await api().post('/api/v1/fitness/measurements').set(bearer(member.token)).send({ date: '2026-01-01', weightKg: 82 });
    await api().post('/api/v1/fitness/measurements').set(bearer(member.token)).send({ date: '2026-02-01', weightKg: 80.5, waistCm: 88 });
    expect((await UserProfile.findOne({ user: member.user._id })).currentWeightKg).toBe(80.5);
    const empty = await api().post('/api/v1/fitness/measurements').set(bearer(member.token)).send({ date: '2026-02-02' });
    expect(empty.status).toBe(400);
  });

  it('computes nutrition totals per meal', async () => {
    const member = await createUser();
    const res = await api()
      .post('/api/v1/fitness/nutrition-logs')
      .set(bearer(member.token))
      .send({ date: new Date().toISOString(), mealCategory: 'lunch', items: [{ name: 'Rice', calories: 200, carbsG: 45 }, { name: 'Dal', calories: 150, proteinG: 9 }] });
    expect(res.status).toBe(201);
    expect(res.body.data.totals).toMatchObject({ calories: 350, proteinG: 9, carbsG: 45 });
  });

  it('tracks goal progress and completion', async () => {
    const member = await createUser();
    const goal = await api().post('/api/v1/fitness/goals').set(bearer(member.token)).send({ type: 'weight_loss', title: 'Hit 75', unit: 'kg', startValue: 82, targetValue: 75 });
    expect(goal.status).toBe(201);
    const progress = await api().patch(`/api/v1/fitness/goals/${goal.body.data._id}`).set(bearer(member.token)).send({ currentValue: 79 });
    expect(progress.body.data.progress).toHaveLength(2);
    const done = await api().patch(`/api/v1/fitness/goals/${goal.body.data._id}`).set(bearer(member.token)).send({ status: 'completed' });
    expect(done.body.data.completedAt).toBeTruthy();
    const timeline = await api().get('/api/v1/fitness/activity').set(bearer(member.token));
    expect(timeline.body.data.items.some((e) => e.title.startsWith('Goal completed'))).toBe(true);
  });

  it('recommends workouts and meals from the goal, body and chosen style', async () => {
    const member = await createUser();
    await UserProfile.updateOne(
      { user: member.user._id },
      { dateOfBirth: new Date('1995-04-12'), gender: 'male', heightCm: 176, currentWeightKg: 84, activityLevel: 'moderate', experienceLevel: 'intermediate', dietaryPreference: 'eggetarian', preferredWorkoutTypes: ['strength', 'cardio'] },
    );
    const goal = await api().post('/api/v1/fitness/goals').set(bearer(member.token)).send({ type: 'weight_loss', title: 'Reach 76 kg', unit: 'kg', startValue: 84, targetValue: 76, targetDate: new Date(Date.now() + 90 * 86400000).toISOString() });
    const plan = await api().get('/api/v1/fitness/recommendations').set(bearer(member.token));
    expect(plan.status).toBe(200);
    expect(plan.body.data.focus.workoutType).toBe('strength');
    expect(plan.body.data.profile.bmi).toBeGreaterThan(25);
    expect(plan.body.data.week.some((day) => day.exercises.some((exercise) => exercise.name === 'Barbell Back Squat'))).toBe(true);
    expect(plan.body.data.meals.some((meal) => meal.items.some((item) => item.name === 'Boiled eggs'))).toBe(true);
    expect(plan.body.data.meals.every((meal) => meal.items.every((item) => item.name !== 'Grilled chicken'))).toBe(true);
    expect(plan.body.data.targets.calories).toBeGreaterThan(1500);

    const yoga = await api().get('/api/v1/fitness/recommendations').query({ goalId: goal.body.data._id, workoutType: 'yoga' }).set(bearer(member.token));
    expect(yoga.body.data.week[0].exercises.map((exercise) => exercise.name)).toContain('Sun Salutation');
    expect(yoga.body.data.week.flatMap((day) => day.exercises.map((exercise) => exercise.name))).not.toContain('Barbell Back Squat');

    const vegan = await api().get('/api/v1/fitness/recommendations').query({ diet: 'vegan' }).set(bearer(member.token));
    const veganNames = vegan.body.data.meals.flatMap((meal) => meal.items.map((item) => item.name));
    expect(veganNames).toContain('Tofu');
    expect(veganNames.some((name) => ['Boiled eggs', 'Paneer', 'Grilled chicken', 'Grilled fish', 'Curd', 'Milk', 'Oats with milk'].includes(name))).toBe(false);

    await UserProfile.updateOne({ user: member.user._id }, { heightCm: 170, currentWeightKg: 120, experienceLevel: 'advanced' });
    const hiit = await api().get('/api/v1/fitness/recommendations').query({ workoutType: 'hiit' }).set(bearer(member.token));
    const hiitNames = hiit.body.data.week.flatMap((day) => day.exercises.map((exercise) => exercise.name));
    expect(hiit.body.data.plan.jointFriendly).toBe(true);
    expect(hiitNames).not.toContain('Burpee');
    expect(hiitNames).toContain('Kettlebell Swing');

    await api().patch(`/api/v1/fitness/goals/${goal.body.data._id}`).set(bearer(member.token)).send({ status: 'completed' });
    const finished = await api().get('/api/v1/fitness/recommendations').query({ goalId: goal.body.data._id }).set(bearer(member.token));
    expect(finished.body.data).toMatchObject({ available: false });

    const empty = await api().get('/api/v1/fitness/recommendations').set(bearer((await createUser()).token));
    expect(empty.body.data).toMatchObject({ available: false });
  });

  it('exports personal data', async () => {
    const member = await createUser();
    const res = await api().get('/api/v1/users/me/export').set(bearer(member.token)).responseType('blob');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/spreadsheetml/);
    expect(res.headers['content-disposition']).toMatch(/\.xlsx/);
    const bytes = Buffer.isBuffer(res.body) ? res.body : Buffer.from(res.body);
    expect(bytes.subarray(0, 2).toString()).toBe('PK');
  });
});

describe('platform and cron', () => {
  it('serves public config and protects cron endpoints', async () => {
    const cfg = await api().get('/api/v1/platform/config');
    expect(cfg.status).toBe(200);
    expect(cfg.body.data.registrationOpen).toBe(true);
    expect((await api().get('/api/v1/cron/daily-maintenance')).status).toBe(401);
    const ok = await api().get('/api/v1/cron/daily-maintenance').set('Authorization', 'Bearer test-cron-secret');
    expect(ok.status).toBe(200);
  });

  it('counts a streak from a workout yesterday and a meal today, and keeps it off other accounts', async () => {
    const member = await createUser({ timezone: 'UTC' });
    const other = await createUser({ timezone: 'UTC' });
    const at = (days) => new Date(Date.now() + days * 86_400_000).toISOString();
    const workout = await api()
      .post('/api/v1/fitness/workouts')
      .set(bearer(member.token))
      .send({ title: 'Run', category: 'cardio', date: at(-1), durationMinutes: 20, exercises: [{ name: 'Run', sets: [{ durationSeconds: 1200 }] }] });
    expect(workout.status).toBe(201);

    const held = await api().get('/api/v1/fitness/streak').set(bearer(member.token));
    expect(held.status).toBe(200);
    expect(held.body.data).toMatchObject({ current: 1, loggedToday: false, atRisk: true });

    const meal = await api()
      .post('/api/v1/fitness/nutrition-logs')
      .set(bearer(member.token))
      .send({ date: at(0), mealCategory: 'lunch', items: [{ name: 'Dal', calories: 180 }] });
    expect(meal.status).toBe(201);

    const kept = await api().get('/api/v1/fitness/streak').set(bearer(member.token));
    expect(kept.body.data.current).toBe(2);
    expect(kept.body.data.loggedToday).toBe(true);
    expect(kept.body.data.atRisk).toBe(false);
    expect(kept.body.data.week).toHaveLength(7);
    expect((await api().get('/api/v1/fitness/dashboard').set(bearer(member.token))).body.data.streak.current).toBe(2);
    expect((await api().get('/api/v1/fitness/streak').set(bearer(other.token))).body.data.current).toBe(0);
  });

  it('tracks water, routines, exercise history, copied meals and a check-in', async () => {
    const member = await createUser();
    const water = await api().put('/api/v1/fitness/water').set(bearer(member.token)).send({ glasses: 3 });
    expect(water.status).toBe(200);
    expect(water.body.data.ml).toBe(750);
    expect((await api().get('/api/v1/fitness/streak').set(bearer(member.token))).body.data.loggedToday).toBe(true);

    const routine = await api().post('/api/v1/fitness/routines').set(bearer(member.token)).send({
      name: 'Push',
      category: 'strength',
      exercises: [{ name: 'Bench', sets: [{ reps: 5, weightKg: 60 }] }],
    });
    expect(routine.status).toBe(201);
    expect((await api().get('/api/v1/fitness/routines').set(bearer(member.token))).body.data).toHaveLength(1);

    await api().post('/api/v1/fitness/workouts').set(bearer(member.token)).send({
      title: 'Push',
      category: 'strength',
      date: new Date().toISOString(),
      exercises: [{ name: 'Bench', sets: [{ reps: 5, weightKg: 80 }] }],
    });
    const history = await api().get('/api/v1/fitness/exercise-history').query({ name: 'Bench' }).set(bearer(member.token));
    expect(history.body.data.best.weightKg).toBe(80);

    const yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    yesterday.setUTCHours(12, 0, 0, 0);
    await api().post('/api/v1/fitness/nutrition-logs').set(bearer(member.token)).send({ date: yesterday.toISOString(), mealCategory: 'breakfast', items: [{ name: 'Oats', calories: 300 }] });
    const copied = await api().post('/api/v1/fitness/nutrition-logs/copy-yesterday').set(bearer(member.token));
    expect(copied.body.data.copied).toBe(1);

    const goal = await api().post('/api/v1/fitness/goals').set(bearer(member.token)).send({ type: 'weight_loss', title: 'Cut', unit: 'kg', startValue: 80, targetValue: 74 });
    const check = await api().post(`/api/v1/fitness/goals/${goal.body.data._id}/check-in`).set(bearer(member.token)).send({ value: 79 });
    expect(check.status).toBe(200);
    expect(check.body.data.currentValue).toBe(79);

    const dash = await api().get('/api/v1/fitness/dashboard').set(bearer(member.token));
    expect(dash.body.data.water.glasses).toBe(3);
    expect(dash.body.data.weekDays).toHaveLength(7);
  });

  it('returns consistent error envelopes', async () => {
    const res = await api().get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ success: false, errors: [] });
  });
});
