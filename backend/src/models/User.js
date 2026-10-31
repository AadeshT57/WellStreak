import mongoose from 'mongoose';
import { ADMIN_PERMISSIONS, ALL_ROLES, USER_STATUS } from '../constants/index.js';
import { cleanJson } from './shared.js';

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    // Absent for accounts created through Google sign-in until the user sets a password.
    passwordHash: { type: String, select: false },
    googleSub: { type: String, select: false },
    roles: {
      type: [{ type: String, enum: ALL_ROLES }],
      default: ['member'],
      validate: { validator: (v) => v.length > 0, message: 'A user must have at least one role' },
    },
    // Only meaningful with the admin role. Undefined means a bootstrapped super administrator.
    adminPermissions: { type: [{ type: String, enum: ADMIN_PERMISSIONS }], default: undefined },
    termsAcceptedAt: Date,
    status: { type: String, enum: USER_STATUS, default: 'active', index: true },
    emailVerified: { type: Boolean, default: false },
    emailVerifiedAt: Date,
    // Incremented to invalidate all outstanding access tokens (password change, logout-all, suspension).
    tokenVersion: { type: Number, default: 0, select: false },
    lastLoginAt: Date,
    passwordChangedAt: Date,
    statusReason: { type: String, maxlength: 500 },
    deletionRequestedAt: Date,
  },
  { timestamps: true },
);

userSchema.index({ roles: 1, status: 1 });
userSchema.index({ createdAt: -1 });
userSchema.index({ googleSub: 1 }, { unique: true, partialFilterExpression: { googleSub: { $type: 'string' } } });

userSchema.methods.hasRole = function hasRole(role) {
  return this.roles.includes(role);
};

cleanJson(userSchema, ['passwordHash', 'tokenVersion', 'googleSub']);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
