/** Shared helpers for trainer and nutritionist pages (`type` is "trainer" | "nutritionist"). */
export const apiBase = (type) => (type === 'trainer' ? '/trainers' : '/nutritionists');
export const appBase = (type) => `/app/${type}`;
export const typeLabel = (type) => (type === 'trainer' ? 'Trainer' : 'Nutritionist');
export const planNoun = (type) => (type === 'trainer' ? 'workout plan' : 'meal plan');
export const proKey = (type, ...rest) => ['pro', type, ...rest];
