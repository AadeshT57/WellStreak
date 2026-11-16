import { titleCase } from './utils';

const options = (values, labels = {}) => values.map((value) => ({ value, label: labels[value] || titleCase(value) }));

export const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || 'aadeshtawte05@gmail.com';
export const LEGAL_OPERATOR = 'Aadesh Tawte';
export const LEGAL_LAST_UPDATED = '31 October 2026';

export const ROLE_LABELS = { member: 'Member', gym_owner: 'Gym Owner', trainer: 'Trainer', nutritionist: 'Nutritionist', admin: 'Administrator' };
/** Role colour coding for chips, badges and role icons only. Literal class names so Tailwind can see them. */
export const ROLE_TEXT = {
  member: 'text-role-member',
  gym_owner: 'text-role-gym',
  trainer: 'text-role-trainer',
  nutritionist: 'text-role-nutritionist',
  admin: 'text-role-admin',
};
export const ROLE_CHIP = {
  member: 'bg-role-member/12 text-role-member',
  gym_owner: 'bg-role-gym/12 text-role-gym',
  trainer: 'bg-role-trainer/12 text-role-trainer',
  nutritionist: 'bg-role-nutritionist/12 text-role-nutritionist',
  admin: 'bg-role-admin/15 text-role-admin',
};
export const ROLE_HOME = { member: '/app', gym_owner: '/app/gym', trainer: '/app/trainer', nutritionist: '/app/nutritionist', admin: '/app/admin' };

export const GOAL_TYPES = options(['weight_loss', 'muscle_gain', 'strength', 'general_fitness', 'endurance', 'flexibility', 'healthy_lifestyle'], {
  healthy_lifestyle: 'Healthy lifestyle',
  strength: 'Strength improvement',
});
export const WORKOUT_CATEGORIES = options(['strength', 'cardio', 'hiit', 'yoga', 'pilates', 'mobility', 'sports', 'crossfit', 'calisthenics', 'other'], { hiit: 'HIIT', crossfit: 'CrossFit' });
export const MEAL_CATEGORIES = options(['breakfast', 'morning_snack', 'lunch', 'evening_snack', 'dinner', 'pre_workout', 'post_workout', 'other']);
export const ACTIVITY_LEVELS = options(['sedentary', 'light', 'moderate', 'active', 'very_active']);
export const EXPERIENCE_LEVELS = options(['beginner', 'intermediate', 'advanced']);
export const DIETARY_PREFERENCES = options(['no_preference', 'vegetarian', 'vegan', 'eggetarian', 'pescatarian', 'non_vegetarian', 'keto', 'other']);
export const GENDERS = options(['female', 'male', 'non_binary', 'prefer_not_to_say']);
export const PLAN_TYPES = options(['monthly', 'quarterly', 'half_yearly', 'yearly', 'custom'], { half_yearly: 'Half-yearly' });
export const PLAN_DAYS = { monthly: 30, quarterly: 90, half_yearly: 182, yearly: 365 };
export const PAYMENT_METHODS = options(['cash', 'upi', 'card', 'bank_transfer', 'other'], { upi: 'UPI' });
export const PAYMENT_STATUS = options(['paid', 'pending', 'refunded', 'failed']);
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const SCOPES = [
  { scope: 'workouts:read', label: 'Workout history' },
  { scope: 'weight:read', label: 'Weight history' },
  { scope: 'measurements:read', label: 'Body measurements' },
  { scope: 'nutrition:read', label: 'Nutrition logs' },
  { scope: 'goals:read', label: 'Fitness goals' },
  { scope: 'plans:read', label: 'All assigned plans' },
  { scope: 'notes:write', label: 'Add coaching notes' },
];
export const DEFAULT_SCOPES = {
  trainer: ['workouts:read', 'weight:read', 'goals:read', 'plans:read', 'notes:write'],
  nutritionist: ['nutrition:read', 'weight:read', 'goals:read', 'plans:read', 'notes:write'],
};
export const scopeLabel = (s) => SCOPES.find((x) => x.scope === s)?.label || s;

export const TIMEZONES = (() => {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return ['UTC', 'Asia/Kolkata', 'Europe/London', 'America/New_York'];
  }
})();

export const STATUS_TONE = {
  active: 'success',
  approved: 'success',
  accepted: 'success',
  confirmed: 'success',
  completed: 'success',
  paid: 'success',
  pending: 'warning',
  requested: 'warning',
  reschedule_requested: 'warning',
  more_info_requested: 'warning',
  unverified: 'neutral',
  expired: 'neutral',
  cancelled: 'neutral',
  revoked: 'neutral',
  archived: 'neutral',
  no_show: 'danger',
  rejected: 'danger',
  suspended: 'danger',
  failed: 'danger',
  refunded: 'info',
  open: 'warning',
  reviewing: 'info',
  resolved: 'success',
  dismissed: 'neutral',
  deactivated: 'neutral',
  deletion_requested: 'danger',
};
