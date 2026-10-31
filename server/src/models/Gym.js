import mongoose from 'mongoose';
import { GYM_STATUS } from '../constants/index.js';
import { cleanJson, historyEntrySchema, imageSchema } from './shared.js';

const { Schema } = mongoose;

const operatingHoursSchema = new Schema(
  {
    day: { type: Number, min: 0, max: 6, required: true },
    open: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    close: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    closed: { type: Boolean, default: false },
  },
  { _id: false },
);

const gymSchema = new Schema(
  {
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true },
    description: { type: String, trim: true, maxlength: 3000 },
    logo: imageSchema,
    coverImage: imageSchema,
    gallery: { type: [imageSchema], default: [] },
    address: {
      line1: { type: String, required: true, trim: true, maxlength: 200 },
      line2: { type: String, trim: true, maxlength: 200 },
      city: { type: String, required: true, trim: true, maxlength: 80 },
      state: { type: String, required: true, trim: true, maxlength: 80 },
      postalCode: { type: String, required: true, trim: true, maxlength: 12 },
      country: { type: String, trim: true, default: 'India', maxlength: 80 },
    },
    cityKey: { type: String, index: true },
    // Optional public business location; enables distance search when a member shares their location.
    location: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number], default: undefined },
    },
    timezone: { type: String, default: 'UTC' },
    contactPhone: { type: String, required: true, trim: true, maxlength: 20 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    operatingHours: { type: [operatingHoursSchema], default: [] },
    facilities: { type: [String], default: [] },
    workoutCategories: { type: [String], default: [] },
    status: { type: String, enum: GYM_STATUS, default: 'pending' },
    verification: {
      submittedAt: { type: Date, default: Date.now },
      reviewedAt: Date,
      reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      reviewNote: { type: String, maxlength: 2000 },
      infoRequest: { type: String, maxlength: 2000 },
      infoRequestedAt: Date,
      ownerResponse: { type: String, maxlength: 2000 },
      history: { type: [historyEntrySchema], default: [] },
    },
  },
  { timestamps: true },
);

gymSchema.index({ status: 1, cityKey: 1 });
gymSchema.index({ status: 1, facilities: 1 });
gymSchema.index({ name: 'text', description: 'text' });
gymSchema.index({ location: '2dsphere' }, { sparse: true });

gymSchema.pre('validate', function setCityKey(next) {
  if (this.address?.city) this.cityKey = this.address.city.trim().toLowerCase();
  next();
});

cleanJson(gymSchema);

export const Gym = mongoose.models.Gym || mongoose.model('Gym', gymSchema);
