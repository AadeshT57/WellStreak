export const ROLES = Object.freeze({
  MEMBER: 'member',
  GYM_OWNER: 'gym_owner',
  TRAINER: 'trainer',
  NUTRITIONIST: 'nutritionist',
  ADMIN: 'admin',
});
export const ALL_ROLES = Object.values(ROLES);

/** Granular administrator privileges. `admins.manage` makes an administrator a super administrator. */
export const ADMIN_PERMISSIONS = [
  'users.read',
  'users.manage',
  'gyms.review',
  'professionals.review',
  'reports.manage',
  'audit.read',
  'analytics.read',
  'settings.manage',
  'admins.manage',
];
export const ADMIN_PERMISSION_LABELS = {
  'users.read': 'View users',
  'users.manage': 'Suspend and reactivate users',
  'gyms.review': 'Review and moderate gyms',
  'professionals.review': 'Verify and moderate trainers and nutritionists',
  'reports.manage': 'Handle user reports',
  'audit.read': 'View audit logs',
  'analytics.read': 'View platform analytics',
  'settings.manage': 'Change platform settings',
  'admins.manage': 'Manage the admin team (super administrator)',
};

/** Effective permissions for a user document. Legacy bootstrapped admins without a list get everything. */
export function adminPermissionsOf(user) {
  if (!user?.roles?.includes(ROLES.ADMIN)) return [];
  return Array.isArray(user.adminPermissions) ? user.adminPermissions.filter((p) => ADMIN_PERMISSIONS.includes(p)) : [...ADMIN_PERMISSIONS];
}

export const USER_STATUS = ['active', 'suspended', 'deactivated', 'deletion_requested'];

export const PROFESSIONAL_TYPES = ['trainer', 'nutritionist'];

export const VERIFICATION_STATUS = ['unverified', 'pending', 'more_info_requested', 'approved', 'rejected', 'suspended'];

export const GYM_STATUS = ['pending', 'approved', 'rejected', 'suspended'];

export const MEMBERSHIP_STATUS = ['pending', 'active', 'expired', 'cancelled', 'suspended', 'rejected'];
export const OPEN_MEMBERSHIP_STATUSES = ['pending', 'active', 'suspended'];

export const PLAN_TYPES = { monthly: 30, quarterly: 90, half_yearly: 182, yearly: 365, custom: null };

export const PAYMENT_METHODS = ['cash', 'upi', 'card', 'bank_transfer', 'other'];
export const PAYMENT_STATUS = ['pending', 'paid', 'refunded', 'failed'];

export const CONNECTION_TYPES = ['member_trainer', 'member_nutritionist', 'trainer_gym', 'nutritionist_gym'];
export const CONNECTION_STATUS = ['pending', 'accepted', 'rejected', 'cancelled', 'revoked'];
export const OPEN_CONNECTION_STATUSES = ['pending', 'accepted'];

export const SCOPES = Object.freeze({
  WORKOUTS_READ: 'workouts:read',
  WEIGHT_READ: 'weight:read',
  MEASUREMENTS_READ: 'measurements:read',
  NUTRITION_READ: 'nutrition:read',
  GOALS_READ: 'goals:read',
  PLANS_READ: 'plans:read',
  NOTES_WRITE: 'notes:write',
});
export const ALL_SCOPES = Object.values(SCOPES);
export const SCOPE_LABELS = {
  'workouts:read': 'View workout history',
  'weight:read': 'View weight history',
  'measurements:read': 'View body measurements',
  'nutrition:read': 'View nutrition logs',
  'goals:read': 'View fitness goals',
  'plans:read': 'View assigned plans',
  'notes:write': 'Add coaching notes',
};

export const BOOKING_STATUS = ['requested', 'confirmed', 'rejected', 'reschedule_requested', 'cancelled', 'completed', 'no_show'];
export const SLOT_BLOCKING_BOOKING_STATUSES = ['requested', 'confirmed', 'reschedule_requested'];
export const BOOKING_MODES = ['in_person', 'online'];

export const GOAL_TYPES = ['weight_loss', 'muscle_gain', 'strength', 'general_fitness', 'endurance', 'flexibility', 'healthy_lifestyle'];
export const GOAL_STATUS = ['active', 'completed', 'abandoned'];

export const WORKOUT_CATEGORIES = ['strength', 'cardio', 'hiit', 'yoga', 'pilates', 'mobility', 'sports', 'crossfit', 'calisthenics', 'other'];
export const MEAL_CATEGORIES = ['breakfast', 'morning_snack', 'lunch', 'evening_snack', 'dinner', 'pre_workout', 'post_workout', 'other'];
export const ACTIVITY_LEVELS = ['sedentary', 'light', 'moderate', 'active', 'very_active'];
export const EXPERIENCE_LEVELS = ['beginner', 'intermediate', 'advanced'];
export const DIETARY_PREFERENCES = ['no_preference', 'vegetarian', 'vegan', 'eggetarian', 'pescatarian', 'non_vegetarian', 'keto', 'other'];
export const GENDERS = ['female', 'male', 'non_binary', 'prefer_not_to_say'];

export const NOTIFICATION_CATEGORIES = ['account', 'gym', 'membership', 'connection', 'booking', 'plan', 'permission', 'verification', 'system'];
// Categories that cannot be muted because they carry security or account-critical information.
export const MANDATORY_NOTIFICATION_CATEGORIES = ['account'];

export const REPORT_TARGETS = ['user', 'gym', 'trainer', 'nutritionist'];
export const REPORT_STATUS = ['open', 'reviewing', 'resolved', 'dismissed'];

export const UPLOAD_PURPOSES = ['avatar', 'gym_logo', 'gym_cover', 'gym_gallery', 'verification_document'];
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_FORMATS = ['jpg', 'jpeg', 'png', 'webp'];
export const MAX_GALLERY_IMAGES = 12;
