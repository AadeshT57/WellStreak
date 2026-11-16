import mongoose from 'mongoose';
import { BOOKING_MODES, BOOKING_STATUS, PROFESSIONAL_TYPES, SLOT_BLOCKING_BOOKING_STATUSES } from '../constants/index.js';
import { cleanJson, historyEntrySchema } from './shared.js';

const { Schema } = mongoose;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

/* ---------------- Availability ---------------- */
const availabilitySchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    professionalType: { type: String, enum: PROFESSIONAL_TYPES, required: true },
    timezone: { type: String, default: 'UTC' },
    sessionDurationMinutes: { type: Number, min: 15, max: 240, default: 60 },
    bufferMinutes: { type: Number, min: 0, max: 120, default: 0 },
    weekly: {
      type: [
        new Schema(
          {
            dayOfWeek: { type: Number, min: 0, max: 6, required: true },
            start: { type: String, match: timePattern, required: true },
            end: { type: String, match: timePattern, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    blockedDates: {
      type: [new Schema({ date: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ }, reason: { type: String, maxlength: 200 } }, { _id: false })],
      default: [],
    },
    // Bumped inside every booking transaction so concurrent bookings for the same
    // professional produce a write conflict and are serialized (double-booking guard).
    bookingVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);
availabilitySchema.index({ user: 1, professionalType: 1 }, { unique: true });
cleanJson(availabilitySchema, ['bookingVersion']);

/* ---------------- Booking ---------------- */
const bookingSchema = new Schema(
  {
    member: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    professional: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    professionalType: { type: String, enum: PROFESSIONAL_TYPES, required: true },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    mode: { type: String, enum: BOOKING_MODES, required: true },
    location: { type: String, maxlength: 300 },
    meetingLink: { type: String, maxlength: 500 },
    fee: { type: Number, min: 0, default: 0 },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: BOOKING_STATUS, default: 'requested' },
    blocksSlot: { type: Boolean, default: true },
    memberNote: { type: String, maxlength: 1000 },
    professionalNote: { type: String, maxlength: 1000 },
    rescheduleProposal: {
      startAt: Date,
      endAt: Date,
      proposedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      reason: { type: String, maxlength: 500 },
      previousStatus: { type: String, enum: ['requested', 'confirmed'] },
    },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    cancellationReason: { type: String, maxlength: 500 },
    history: { type: [historyEntrySchema], default: [] },
  },
  { timestamps: true },
);
bookingSchema.index({ professional: 1, startAt: 1 }, { unique: true, partialFilterExpression: { blocksSlot: true } });
bookingSchema.index({ professional: 1, status: 1, startAt: 1 });
bookingSchema.index({ member: 1, status: 1, startAt: 1 });
bookingSchema.pre('save', function syncBlocks(next) {
  this.blocksSlot = SLOT_BLOCKING_BOOKING_STATUSES.includes(this.status);
  next();
});
cleanJson(bookingSchema);

/* ---------------- Attendance ---------------- */
const attendanceSchema = new Schema(
  {
    membership: { type: Schema.Types.ObjectId, ref: 'GymMembership', required: true },
    member: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    gym: { type: Schema.Types.ObjectId, ref: 'Gym', required: true },
    checkedInAt: { type: Date, default: Date.now },
    // Calendar day in the gym's timezone. A member may check in more than once that day.
    dayKey: { type: String, required: true },
    checkedInBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    method: { type: String, enum: ['qr'], default: 'qr' },
    checkedOutAt: Date,
    checkedOutBy: { type: Schema.Types.ObjectId, ref: 'User' },
    // qr: scanned at the desk. self: the member tapped Check out. auto: the visit ran past their limit.
    checkOutMethod: { type: String, enum: ['qr', 'self', 'auto'] },
  },
  { timestamps: true },
);
attendanceSchema.index({ gym: 1, checkedInAt: -1 });
attendanceSchema.index({ member: 1, checkedInAt: -1 });
attendanceSchema.index({ member: 1, checkedOutAt: 1, checkedInAt: -1 });
cleanJson(attendanceSchema);

export const Availability = mongoose.models.Availability || mongoose.model('Availability', availabilitySchema);
export const Booking = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
export const Attendance = mongoose.models.Attendance || mongoose.model('Attendance', attendanceSchema);
