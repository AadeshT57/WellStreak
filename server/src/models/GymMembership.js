import mongoose from 'mongoose';
import { MEMBERSHIP_STATUS, OPEN_MEMBERSHIP_STATUSES, PAYMENT_METHODS, PAYMENT_STATUS } from '../constants/index.js';
import { cleanJson, historyEntrySchema } from './shared.js';

const { Schema } = mongoose;

const paymentSchema = new Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    status: { type: String, enum: PAYMENT_STATUS, default: 'paid' },
    reference: { type: String, trim: true, maxlength: 120 },
    paidAt: { type: Date, default: Date.now },
    note: { type: String, maxlength: 500 },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

const gymMembershipSchema = new Schema(
  {
    member: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    gym: { type: Schema.Types.ObjectId, ref: 'Gym', required: true },
    plan: { type: Schema.Types.ObjectId, ref: 'MembershipPlan' },
    planSnapshot: {
      name: String,
      durationDays: Number,
      price: Number,
      currency: String,
    },
    status: { type: String, enum: MEMBERSHIP_STATUS, default: 'pending' },
    // Maintained automatically; backs the "one open membership per member+gym" unique index.
    isOpen: { type: Boolean, default: true },
    requestMessage: { type: String, maxlength: 500 },
    startDate: Date,
    endDate: Date,
    // Random public identifier embedded in signed QR pass tokens (never the database id).
    passId: { type: String, select: false },
    payments: { type: [paymentSchema], default: [] },
    history: { type: [historyEntrySchema], default: [] },
    renewalReminderSentAt: Date,
  },
  { timestamps: true },
);

gymMembershipSchema.index({ member: 1, gym: 1 }, { unique: true, partialFilterExpression: { isOpen: true } });
gymMembershipSchema.index({ gym: 1, status: 1, endDate: 1 });
gymMembershipSchema.index({ member: 1, status: 1 });
gymMembershipSchema.index({ passId: 1 }, { unique: true, partialFilterExpression: { passId: { $type: 'string' } } });
gymMembershipSchema.index({ status: 1, endDate: 1 });

gymMembershipSchema.pre('save', function syncOpen(next) {
  this.isOpen = OPEN_MEMBERSHIP_STATUSES.includes(this.status);
  next();
});

gymMembershipSchema.virtual('paymentSummary').get(function paymentSummary() {
  const paid = (this.payments || []).filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0);
  const due = this.planSnapshot?.price ?? 0;
  return { paid, due, status: paid <= 0 ? 'unpaid' : paid >= due ? 'paid' : 'partial' };
});

cleanJson(gymMembershipSchema, ['passId']);

export const GymMembership = mongoose.models.GymMembership || mongoose.model('GymMembership', gymMembershipSchema);
