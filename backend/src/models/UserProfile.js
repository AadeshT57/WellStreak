import mongoose from 'mongoose';
import {
  ACTIVITY_LEVELS,
  DIETARY_PREFERENCES,
  EXPERIENCE_LEVELS,
  GENDERS,
  GOAL_TYPES,
  NOTIFICATION_CATEGORIES,
  WORKOUT_CATEGORIES,
} from '../constants/index.js';
import { cleanJson, imageSchema } from './shared.js';

const { Schema } = mongoose;

const channelPrefs = Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c, { type: Boolean, default: true }]));

const userProfileSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    avatar: imageSchema,
    dateOfBirth: Date,
    gender: { type: String, enum: GENDERS },
    heightCm: { type: Number, min: 50, max: 272 },
    currentWeightKg: { type: Number, min: 20, max: 400 },
    targetWeightKg: { type: Number, min: 20, max: 400 },
    fitnessGoal: { type: String, enum: GOAL_TYPES },
    activityLevel: { type: String, enum: ACTIVITY_LEVELS },
    preferredWorkoutTypes: [{ type: String, enum: WORKOUT_CATEGORIES }],
    dietaryPreference: { type: String, enum: DIETARY_PREFERENCES },
    experienceLevel: { type: String, enum: EXPERIENCE_LEVELS },
    city: { type: String, trim: true, maxlength: 80 },
    state: { type: String, trim: true, maxlength: 80 },
    timezone: { type: String, default: 'UTC' },
    // A forgotten gym visit is closed after this many hours. Members can choose 12 or 24.
    gymAutoCheckoutHours: { type: Number, enum: [6, 12, 24], default: 6 },
    onboardingCompleted: { type: Boolean, default: false },
    notificationPreferences: {
      email: channelPrefs,
      inApp: channelPrefs,
    },
  },
  { timestamps: true },
);

cleanJson(userProfileSchema);

export const UserProfile = mongoose.models.UserProfile || mongoose.model('UserProfile', userProfileSchema);
