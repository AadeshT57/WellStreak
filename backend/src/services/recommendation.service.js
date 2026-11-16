import { DIETARY_PREFERENCES, WORKOUT_CATEGORIES } from '../constants/index.js';
import { BodyMeasurement, Exercise, FitnessGoal, UserProfile, Workout } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { shiftDateKey } from '../utils/streak.js';
import { addDays, dateKeyInZone, dayOfWeek, zonedTimeToUtc } from '../utils/time.js';

const ACTIVITY = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 };
const DEFAULT_WEEKS = { weight_loss: 12, muscle_gain: 12, strength: 8, endurance: 8, flexibility: 6, general_fitness: 8, healthy_lifestyle: 8 };
const GOAL_FOCUS = {
  weight_loss: ['strength', 'cardio', 'hiit'],
  muscle_gain: ['strength', 'calisthenics'],
  strength: ['strength'],
  endurance: ['cardio', 'hiit', 'sports'],
  flexibility: ['yoga', 'mobility', 'pilates'],
  general_fitness: ['strength', 'cardio'],
  healthy_lifestyle: ['strength', 'yoga', 'cardio'],
};
const WEEK_DAYS = { 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 4, 5, 6] };

const SESSIONS = {
  strength: {
    kind: 'lift',
    titles: ['Lower body', 'Upper body', 'Full body', 'Posterior chain'],
    easy: ['Goblet Squat', 'Leg Press', 'Lat Pulldown', 'Seated Cable Row', 'Incline Dumbbell Press', 'Hip Thrust', 'Plank', 'Face Pull'],
    standard: ['Barbell Back Squat', 'Bench Press', 'Barbell Row', 'Romanian Deadlift', 'Overhead Press', 'Walking Lunge', 'Plank', 'Lat Pulldown'],
  },
  calisthenics: {
    kind: 'lift',
    titles: ['Push', 'Pull', 'Core and legs', 'Full body'],
    easy: ['Push-up', 'Plank', 'Walking Lunge', 'Russian Twist'],
    standard: ['Push-up', 'Pull-up', 'Dips', 'Plank', 'Walking Lunge', 'Hanging Leg Raise'],
  },
  cardio: {
    kind: 'cardio',
    titles: ['Easy aerobic', 'Steady ride', 'Intervals', 'Long easy'],
    easy: ['Cycling', 'Rowing Machine', 'Swimming'],
    standard: ['Outdoor Run', 'Cycling', 'Rowing Machine', 'Jump Rope'],
  },
  hiit: {
    kind: 'cardio',
    titles: ['Conditioning', 'Power intervals', 'Mixed circuit', 'Engine'],
    easy: ['Kettlebell Swing', 'Rowing Machine', 'Cycling'],
    standard: ['Kettlebell Swing', 'Burpee', 'Mountain Climber', 'Box Jump'],
  },
  yoga: {
    kind: 'hold',
    titles: ['Flow', 'Hips and hamstrings', 'Strength flow', 'Recovery'],
    easy: ['Sun Salutation', 'Downward Dog', 'Warrior II', 'Hip Flexor Stretch'],
    standard: ['Sun Salutation', 'Downward Dog', 'Warrior II', 'Hip Flexor Stretch'],
  },
  pilates: {
    kind: 'hold',
    titles: ['Core', 'Control', 'Full body', 'Recovery'],
    easy: ['Pilates Hundred', 'Plank', 'Hip Flexor Stretch', 'Thoracic Rotation'],
    standard: ['Pilates Hundred', 'Plank', 'Hip Flexor Stretch', 'Thoracic Rotation'],
  },
  mobility: {
    kind: 'hold',
    titles: ['Hips', 'Upper back', 'Recovery', 'Full mobility'],
    easy: ['Hip Flexor Stretch', 'Thoracic Rotation', 'Foam Rolling', 'Downward Dog'],
    standard: ['Hip Flexor Stretch', 'Thoracic Rotation', 'Foam Rolling', 'Downward Dog'],
  },
  crossfit: {
    kind: 'lift',
    titles: ['Mixed', 'Engine', 'Strength', 'Conditioning'],
    easy: ['Goblet Squat', 'Kettlebell Swing', 'Rowing Machine', 'Push-up', 'Plank'],
    standard: ['Barbell Back Squat', 'Kettlebell Swing', 'Burpee', 'Pull-up', 'Box Jump'],
  },
  sports: {
    kind: 'cardio',
    titles: ['Practice', 'Conditioning', 'Speed', 'Recovery'],
    easy: ['Cycling', 'Rowing Machine', 'Leg Press', 'Plank'],
    standard: ['Outdoor Run', 'Cycling', 'Walking Lunge', 'Plank'],
  },
  other: {
    kind: 'lift',
    titles: ['Mixed session', 'Easy full body', 'Cardio and core', 'Recovery'],
    easy: ['Goblet Squat', 'Push-up', 'Cycling', 'Plank', 'Sun Salutation'],
    standard: ['Goblet Squat', 'Push-up', 'Cycling', 'Plank', 'Sun Salutation'],
  },
};

const FOOD = {
  oatsMilk: ['Oats with milk', 50, 'g', 230, 10, 32, 6],
  oatsSoy: ['Oats with soy milk', 50, 'g', 210, 9, 32, 5],
  eggs: ['Boiled eggs', 2, 'eggs', 140, 12, 1, 10],
  paneer: ['Paneer', 80, 'g', 210, 14, 2, 16],
  tofu: ['Tofu', 120, 'g', 150, 16, 3, 8],
  dal: ['Dal', 200, 'g', 180, 12, 24, 4],
  rice: ['Rice', 150, 'g', 190, 4, 42, 0],
  roti: ['Roti', 2, 'pieces', 200, 6, 36, 3],
  veg: ['Mixed vegetables', 150, 'g', 60, 3, 10, 1],
  salad: ['Salad', 100, 'g', 30, 1, 5, 0],
  chicken: ['Grilled chicken', 120, 'g', 200, 32, 0, 7],
  fish: ['Grilled fish', 120, 'g', 180, 28, 0, 6],
  curd: ['Curd', 150, 'g', 90, 6, 6, 4],
  soyCurd: ['Soy yogurt', 150, 'g', 80, 5, 6, 3],
  fruit: ['Fruit', 1, 'piece', 80, 1, 20, 0],
  nuts: ['Nuts', 20, 'g', 120, 4, 4, 10],
  peanut: ['Peanut butter', 20, 'g', 120, 5, 4, 10],
  milk: ['Milk', 200, 'ml', 120, 6, 10, 6],
};

const food = (key) => {
  const [name, quantity, unit, calories, proteinG, carbsG, fatsG] = FOOD[key];
  return { name, quantity, unit, calories, proteinG, carbsG, fatsG };
};

const round = (n) => Math.round(n);
const words = (value) => String(value || '').replaceAll('_', ' ');

function ageYears(dob, now = new Date()) {
  if (!dob) return null;
  const born = new Date(dob);
  if (Number.isNaN(born.getTime())) return null;
  let age = now.getFullYear() - born.getFullYear();
  const month = now.getMonth() - born.getMonth();
  if (month < 0 || (month === 0 && now.getDate() < born.getDate())) age -= 1;
  return age >= 13 && age <= 100 ? age : null;
}

function bmr({ weightKg, heightCm, age, gender }) {
  if (!weightKg || !heightCm || !age) return null;
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  if (gender === 'male') return base + 5;
  if (gender === 'female') return base - 161;
  return base - 78;
}

function calorieTarget({ maintenance, goalType, gender, bmiBand }) {
  if (!maintenance) return null;
  let delta = 0;
  if (goalType === 'weight_loss') delta = bmiBand === 'under' ? 0 : -400;
  else if (goalType === 'muscle_gain') delta = 250;
  else if (goalType === 'strength') delta = 150;
  const floor = gender === 'male' ? 1600 : gender === 'female' ? 1400 : 1500;
  return Math.max(floor, Math.round((maintenance + delta) / 50) * 50);
}

function macroSplit({ calories, weightKg, goalType, diet }) {
  if (!calories) return { calories: null, proteinG: null, carbsG: null, fatsG: null };
  const perKg = goalType === 'endurance' ? 1.4 : goalType === 'muscle_gain' || goalType === 'strength' ? 1.8 : 1.6;
  let proteinG = weightKg ? Math.round(weightKg * perKg) : Math.round((calories * 0.25) / 4);
  proteinG = Math.min(proteinG, Math.round((calories * 0.4) / 4));
  if (diet === 'keto') {
    const carbsG = Math.min(80, Math.round((calories * 0.12) / 4));
    const fatsG = Math.max(40, Math.round((calories - proteinG * 4 - carbsG * 4) / 9));
    return { calories, proteinG, carbsG, fatsG };
  }
  const fatsG = Math.round((calories * 0.28) / 9);
  const carbsG = Math.max(0, Math.round((calories - proteinG * 4 - fatsG * 9) / 4));
  return { calories, proteinG, carbsG, fatsG };
}

function dietGroup(diet) {
  if (['vegan', 'vegetarian', 'eggetarian', 'pescatarian', 'keto'].includes(diet)) return diet;
  return 'mixed';
}

function dailyMeals(diet, goalType) {
  const group = dietGroup(diet);
  const extraCarb = goalType === 'endurance';
  const gain = goalType === 'muscle_gain' || goalType === 'strength';
  if (group === 'keto') {
    const protein = 'paneer';
    return [
      { category: 'breakfast', items: [food('eggs'), food('paneer'), food('veg')] },
      { category: 'lunch', items: [food(protein), food('salad'), food('nuts')] },
      { category: 'evening_snack', items: [food('curd'), food('nuts')] },
      { category: 'dinner', items: [food('eggs'), food('veg'), food('salad')] },
    ];
  }
  const breakfast =
    group === 'vegan'
      ? [food('oatsSoy'), food('fruit'), food('peanut')]
      : group === 'vegetarian'
        ? [food('oatsMilk'), food('fruit'), food('curd')]
        : [food('oatsMilk'), food('eggs'), ...(extraCarb ? [food('fruit')] : [])];
  const lunchProtein = group === 'vegan' ? 'tofu' : group === 'pescatarian' ? 'fish' : group === 'mixed' ? 'chicken' : 'paneer';
  const dinnerProtein = group === 'vegan' ? 'tofu' : group === 'mixed' ? 'chicken' : group === 'pescatarian' ? 'fish' : 'paneer';
  const lunch = [food(lunchProtein), food('dal'), food('veg'), ...(extraCarb ? [food('rice'), food('roti')] : [food('roti')])];
  const snack = group === 'vegan' ? [food('soyCurd'), food('nuts')] : [food('curd'), ...(extraCarb ? [food('fruit')] : [food('nuts')])];
  const dinner = [food(dinnerProtein), food('dal'), food('veg'), food(extraCarb ? 'rice' : 'salad')];
  const meals = [
    { category: 'breakfast', items: breakfast },
    { category: 'lunch', items: lunch },
    { category: 'evening_snack', items: snack },
    { category: 'dinner', items: dinner },
  ];
  if (gain) meals.push({ category: 'post_workout', items: group === 'vegan' ? [food('soyCurd'), food('peanut')] : [food('milk'), food('peanut')] });
  return meals;
}

function scaleMeals(meals, calories) {
  const base = meals.reduce((sum, meal) => sum + meal.items.reduce((s, item) => s + item.calories, 0), 0);
  const factor = calories && base ? Math.min(1.6, Math.max(0.75, calories / base)) : 1;
  return meals.map((meal) => ({
    category: meal.category,
    items: meal.items.map((item) => {
      const quantity = Math.max(1, round(item.quantity * factor));
      return {
        name: item.name,
        quantity,
        unit: item.unit === 'piece' && quantity !== 1 ? 'pieces' : item.unit,
        calories: round(item.calories * factor),
        proteinG: round(item.proteinG * factor),
        carbsG: round(item.carbsG * factor),
        fatsG: round(item.fatsG * factor),
      };
    }),
  }));
}

function prescription({ goalType, experience, kind }) {
  if (kind === 'cardio') {
    const minutes = experience === 'beginner' ? 20 : experience === 'advanced' ? 40 : 30;
    return { sets: 1, reps: `${minutes} min`, restSeconds: 60, minutes: minutes + 10 };
  }
  if (kind === 'hold') return { sets: experience === 'beginner' ? 2 : 3, reps: '5 slow breaths each side', restSeconds: 30, minutes: 40 };
  if (goalType === 'strength' && experience !== 'beginner') {
    return { sets: experience === 'advanced' ? 5 : 4, reps: '4-6', restSeconds: 150, minutes: 55 };
  }
  if (goalType === 'endurance') return { sets: 3, reps: '12-15', restSeconds: 45, minutes: 45 };
  return {
    sets: experience === 'advanced' ? 4 : 3,
    reps: experience === 'beginner' ? '10-12' : '8-12',
    restSeconds: experience === 'beginner' ? 90 : 75,
    minutes: experience === 'beginner' ? 40 : 50,
  };
}

function pickNames(pool, dayIndex, count) {
  const names = [];
  for (let i = 0; i < pool.length && names.length < count; i += 1) names.push(pool[(dayIndex + i) % pool.length]);
  return names;
}

function buildWeek({ goalType, experience, workoutType, jointFriendly }) {
  const session = SESSIONS[workoutType] || SESSIONS.other;
  let frequency = experience === 'advanced' ? 5 : experience === 'intermediate' ? 4 : 3;
  if (['yoga', 'pilates', 'mobility'].includes(workoutType)) frequency = Math.min(frequency, 4);
  const days = WEEK_DAYS[frequency];
  const how = prescription({ goalType, experience, kind: session.kind });
  const pool = jointFriendly ? session.easy : session.standard;
  const count = session.kind === 'cardio' ? 2 : 4;
  return {
    sessionsPerWeek: frequency,
    week: days.map((day, index) => ({
      day,
      title: session.titles[index % session.titles.length],
      category: workoutType,
      minutes: how.minutes,
      exercises: pickNames(pool, index, count).map((name) => ({ name, sets: how.sets, reps: how.reps, restSeconds: how.restSeconds })),
    })),
  };
}

function weeksFor(goal, now) {
  if (goal.targetDate) {
    const days = (new Date(goal.targetDate).getTime() - now.getTime()) / 86_400_000;
    if (days >= 7) return Math.min(16, Math.max(4, Math.round(days / 7)));
  }
  return DEFAULT_WEEKS[goal.type] || 8;
}

function defaultFocus(goalType, preferred) {
  const fit = GOAL_FOCUS[goalType] || ['strength'];
  return (preferred || []).find((type) => fit.includes(type)) || preferred?.[0] || fit[0];
}

/**
 * Build a general wellness plan from a goal and the member's body details.
 * Callers pass already-loaded records. `now` is injectable for tests.
 */
export function buildRecommendation({ profile = {}, weightKg, goal, workoutType, diet, now = new Date() }) {
  const heightCm = profile.heightCm || null;
  const weight = weightKg || profile.currentWeightKg || null;
  const age = ageYears(profile.dateOfBirth, now);
  const gender = profile.gender || null;
  const experience = profile.experienceLevel || 'beginner';
  const activity = profile.activityLevel || 'moderate';
  const chosenDiet = diet || profile.dietaryPreference || 'no_preference';
  const bmi = weight && heightCm ? Math.round((weight / (heightCm / 100) ** 2) * 10) / 10 : null;
  const bmiBand = bmi == null ? null : bmi < 18.5 ? 'under' : bmi < 25 ? 'healthy' : bmi < 30 ? 'over' : 'high';
  const focus = WORKOUT_CATEGORIES.includes(workoutType) ? workoutType : defaultFocus(goal.type, profile.preferredWorkoutTypes);
  const jointFriendly = bmiBand === 'high' || (experience === 'beginner' && ['hiit', 'crossfit', 'strength', 'calisthenics', 'sports'].includes(focus));
  const maintenance = bmr({ weightKg: weight, heightCm, age, gender });
  const active = maintenance ? maintenance * (ACTIVITY[activity] || ACTIVITY.moderate) : null;
  const targets = macroSplit({ calories: calorieTarget({ maintenance: active, goalType: goal.type, gender, bmiBand }), weightKg: weight, goalType: goal.type, diet: chosenDiet });
  const { sessionsPerWeek, week } = buildWeek({ goalType: goal.type, experience, workoutType: focus, jointFriendly });
  const weeks = weeksFor(goal, now);
  const missing = [
    !heightCm && 'height',
    !weight && 'weight',
    !age && 'date of birth',
    !gender && 'sex',
  ].filter(Boolean);

  let paceNote = null;
  const from = goal.currentValue ?? goal.startValue;
  if (['weight_loss', 'muscle_gain'].includes(goal.type) && goal.unit === 'kg' && from != null && goal.targetValue != null) {
    const perWeek = (goal.targetValue - from) / weeks;
    if (Math.abs(perWeek) > 0.75) {
      paceNote = `The dates on this goal imply about ${Math.abs(perWeek).toFixed(1)} kg a week. This plan uses a steadier pace so the training and meals stay sustainable.`;
    }
  }

  const bodyBit = bmi ? `a BMI of ${bmi}` : 'the body details on your profile';
  const impactBit = jointFriendly ? 'lower-impact exercises' : 'standard exercises';
  const dietWords = words(chosenDiet);
  const dietPhrase = chosenDiet === 'no_preference' || chosenDiet === 'other' ? 'a general pattern' : `${/^[aeiou]/i.test(dietWords) ? 'an' : 'a'} ${dietWords} pattern`;
  const calorieBit = targets.calories
    ? `Meals follow ${dietPhrase} and aim for about ${targets.calories.toLocaleString('en-IN')} kcal.`
    : `Meals follow ${dietPhrase}. Add height, weight and date of birth to your profile for a calorie target.`;
  const lossGuard = goal.type === 'weight_loss' && bmiBand === 'under' ? ' Your weight is already on the low side for your height, so this plan does not cut calories.' : '';

  return {
    available: true,
    goal: {
      id: goal._id,
      type: goal.type,
      title: goal.title,
      status: goal.status,
      unit: goal.unit || null,
      startValue: goal.startValue ?? null,
      currentValue: goal.currentValue ?? null,
      targetValue: goal.targetValue ?? null,
      targetDate: goal.targetDate || null,
    },
    profile: {
      weightKg: weight,
      heightCm,
      bmi,
      bmiBand,
      age,
      gender,
      experienceLevel: experience,
      activityLevel: activity,
      dietaryPreference: profile.dietaryPreference || null,
      missing,
    },
    focus: { workoutType: focus, options: [...WORKOUT_CATEGORIES] },
    diet: { value: chosenDiet, options: DIETARY_PREFERENCES },
    plan: {
      weeks,
      sessionsPerWeek,
      jointFriendly,
      headline: `${weeks}-week plan for ${goal.title}`,
      summary: `Train ${sessionsPerWeek} days a week with ${words(focus)} work, using ${impactBit} for ${words(experience)} experience and ${bodyBit}. ${calorieBit}${lossGuard}`,
      paceNote,
      disclaimer: 'This is general wellness guidance from what you entered. It is not a medical or diet prescription. Check big changes with a doctor or a verified coach, especially if you have a health condition.',
    },
    targets,
    week,
    meals: scaleMeals(dailyMeals(chosenDiet, goal.type), targets.calories),
  };
}

export async function recommendForUser(userId, { goalId, workoutType, diet } = {}) {
  const [profile, latest] = await Promise.all([
    UserProfile.findOne({ user: userId }).lean(),
    BodyMeasurement.findOne({ user: userId, weightKg: { $ne: null } }).sort({ date: -1 }).select('weightKg').lean(),
  ]);
  let goal = null;
  if (goalId) {
    const requested = await FitnessGoal.findOne({ _id: goalId, user: userId }).lean();
    if (!requested) throw ApiError.notFound('Goal not found');
    if (requested.status === 'active') goal = requested;
  }
  if (!goal) goal = await FitnessGoal.findOne({ user: userId, status: 'active' }).sort({ createdAt: -1 }).lean();
  if (!goal) return { available: false, reason: 'Set an active goal to see a plan.' };

  const plan = buildRecommendation({
    profile: profile || {},
    weightKg: latest?.weightKg ?? profile?.currentWeightKg,
    goal,
    workoutType,
    diet,
  });
  const names = [...new Set(plan.week.flatMap((day) => day.exercises.map((exercise) => exercise.name)))];
  const library = await Exercise.find({ isSystem: true, name: { $in: names } }).select('name').lean();
  const ids = new Map(library.map((exercise) => [exercise.name, exercise._id]));
  for (const day of plan.week) {
    for (const exercise of day.exercises) {
      const id = ids.get(exercise.name);
      if (id) exercise.exercise = id;
    }
  }
  const tz = profile?.timezone || 'UTC';
  const today = dateKeyInZone(new Date(), tz);
  const start = zonedTimeToUtc(shiftDateKey(today, -6), '00:00', tz);
  const workouts = await Workout.find({ user: userId, date: { $gte: start, $lt: addDays(zonedTimeToUtc(today, '00:00', tz), 1) } }).select('date').lean();
  const logged = new Set(workouts.map((workout) => dayOfWeek(dateKeyInZone(workout.date, tz))));
  plan.loggedDays = plan.week.map((day) => day.day).filter((day) => logged.has(day));
  return plan;
}
