import mongoose from 'mongoose';
import { PLAN_TYPES } from '../constants/index.js';
import { cleanJson } from './shared.js';

const { Schema } = mongoose;

const membershipPlanSchema = new Schema(
  {
    gym: { type: Schema.Types.ObjectId, ref: 'Gym', required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000 },
    planType: { type: String, enum: Object.keys(PLAN_TYPES), required: true },
    durationDays: { type: Number, required: true, min: 1, max: 1825 },
    price: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR', maxlength: 3 },
    benefits: { type: [String], default: [] },
    facilitiesIncluded: { type: [String], default: [] },
    terms: { type: String, maxlength: 3000 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

membershipPlanSchema.index({ gym: 1, isActive: 1 });
membershipPlanSchema.index({ isActive: 1, planType: 1, price: 1 });

cleanJson(membershipPlanSchema);

export const MembershipPlan = mongoose.models.MembershipPlan || mongoose.model('MembershipPlan', membershipPlanSchema);
