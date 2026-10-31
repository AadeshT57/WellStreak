import mongoose from 'mongoose';
import { ALL_SCOPES } from '../constants/index.js';
import { cleanJson } from './shared.js';

const { Schema } = mongoose;

/** Explicit, revocable permission from a member allowing a professional to read/write scoped data. */
const dataAccessGrantSchema = new Schema(
  {
    member: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    grantee: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    granteeRole: { type: String, enum: ['trainer', 'nutritionist'], required: true },
    connection: { type: Schema.Types.ObjectId, ref: 'Connection', required: true },
    scopes: [{ type: String, enum: ALL_SCOPES }],
    status: { type: String, enum: ['active', 'revoked'], default: 'active' },
    grantedAt: { type: Date, default: Date.now },
    revokedAt: Date,
    revokedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

dataAccessGrantSchema.index({ connection: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });
dataAccessGrantSchema.index({ grantee: 1, member: 1, status: 1 });
dataAccessGrantSchema.index({ member: 1, status: 1 });

cleanJson(dataAccessGrantSchema);

export const DataAccessGrant = mongoose.models.DataAccessGrant || mongoose.model('DataAccessGrant', dataAccessGrantSchema);
