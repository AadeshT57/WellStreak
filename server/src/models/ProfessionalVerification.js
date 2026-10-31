import mongoose from 'mongoose';
import { PROFESSIONAL_TYPES } from '../constants/index.js';
import { cleanJson, historyEntrySchema } from './shared.js';

const { Schema } = mongoose;

const documentSchema = new Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 120 },
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  { _id: false },
);

const professionalVerificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    professionalType: { type: String, enum: PROFESSIONAL_TYPES, required: true },
    status: { type: String, enum: ['pending', 'more_info_requested', 'approved', 'rejected'], default: 'pending' },
    submissionNote: { type: String, maxlength: 2000 },
    documents: { type: [documentSchema], default: [] },
    reviewNote: { type: String, maxlength: 2000 },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    history: { type: [historyEntrySchema], default: [] },
  },
  { timestamps: true },
);

professionalVerificationSchema.index({ user: 1, professionalType: 1 }, { unique: true });
professionalVerificationSchema.index({ status: 1, createdAt: 1 });

cleanJson(professionalVerificationSchema);

export const ProfessionalVerification =
  mongoose.models.ProfessionalVerification || mongoose.model('ProfessionalVerification', professionalVerificationSchema);
