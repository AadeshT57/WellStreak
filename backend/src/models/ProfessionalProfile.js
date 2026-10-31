import mongoose from 'mongoose';
import { VERIFICATION_STATUS } from '../constants/index.js';
import { cleanJson, imageSchema } from './shared.js';

const { Schema } = mongoose;

const certificationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    issuer: { type: String, trim: true, maxlength: 150 },
    year: { type: Number, min: 1950, max: 2100 },
  },
  { _id: false },
);

/**
 * Trainer and nutritionist profiles share a structure but live in separate collections so
 * each professional identity can be verified, published and queried independently.
 */
function buildProfessionalSchema() {
  const schema = new Schema(
    {
      user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
      headline: { type: String, trim: true, maxlength: 140 },
      bio: { type: String, trim: true, maxlength: 3000 },
      avatar: imageSchema,
      qualifications: { type: [String], default: [] },
      certifications: { type: [certificationSchema], default: [] },
      specializations: { type: [String], default: [] },
      experienceYears: { type: Number, min: 0, max: 60, default: 0 },
      languages: { type: [String], default: [] },
      fee: { type: Number, min: 0, default: 0 },
      currency: { type: String, default: 'INR', maxlength: 3 },
      city: { type: String, trim: true, maxlength: 80 },
      cityKey: String,
      state: { type: String, trim: true, maxlength: 80 },
      offersOnline: { type: Boolean, default: true },
      offersInPerson: { type: Boolean, default: true },
      verificationStatus: { type: String, enum: VERIFICATION_STATUS, default: 'unverified' },
      verifiedAt: Date,
    },
    { timestamps: true },
  );
  schema.index({ verificationStatus: 1, specializations: 1 });
  schema.index({ verificationStatus: 1, cityKey: 1 });
  schema.index({ verificationStatus: 1, experienceYears: -1 });
  schema.pre('validate', function setCityKey(next) {
    this.cityKey = this.city ? this.city.trim().toLowerCase() : undefined;
    next();
  });
  cleanJson(schema);
  return schema;
}

export const TrainerProfile = mongoose.models.TrainerProfile || mongoose.model('TrainerProfile', buildProfessionalSchema());
export const NutritionistProfile =
  mongoose.models.NutritionistProfile || mongoose.model('NutritionistProfile', buildProfessionalSchema());

export const professionalModel = (type) => (type === 'trainer' ? TrainerProfile : NutritionistProfile);
