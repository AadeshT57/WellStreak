const WORKOUT_KEY = 'fs_prefill_workout';
const MEAL_KEY = 'fs_prefill_meal';

function read(key) {
  const raw = sessionStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function stageWorkout(draft) {
  sessionStorage.setItem(WORKOUT_KEY, JSON.stringify(draft));
}

export function peekWorkout() {
  return read(WORKOUT_KEY);
}

export function clearWorkout() {
  sessionStorage.removeItem(WORKOUT_KEY);
}

export function stageMeal(draft) {
  sessionStorage.setItem(MEAL_KEY, JSON.stringify(draft));
}

export function peekMeal() {
  return read(MEAL_KEY);
}

export function clearMeal() {
  sessionStorage.removeItem(MEAL_KEY);
}

export function planSessionToDraft(day) {
  return {
    title: day.title,
    category: day.category || 'strength',
    durationMinutes: day.minutes ?? '',
    exercises: (day.exercises || []).map((exercise) => ({
      exercise: exercise.exercise || '',
      name: exercise.name,
      notes: '',
      restSeconds: exercise.restSeconds || 75,
      sets: Array.from({ length: Number(exercise.sets) || 1 }, () => ({
        reps: Number.parseInt(exercise.reps, 10) || '',
        weightKg: '',
        minutes: '',
        distanceKm: '',
      })),
    })),
  };
}

export function planMealToDraft(meal) {
  return {
    mealCategory: meal.category,
    items: (meal.items || []).map((item) => ({
      name: item.name,
      quantity: item.quantity ?? '',
      unit: item.unit || 'g',
      calories: item.calories ?? '',
      proteinG: item.proteinG ?? '',
      carbsG: item.carbsG ?? '',
      fatsG: item.fatsG ?? '',
    })),
  };
}
