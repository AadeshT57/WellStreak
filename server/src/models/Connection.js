import mongoose from 'mongoose';
import { ALL_SCOPES, CONNECTION_STATUS, CONNECTION_TYPES, OPEN_CONNECTION_STATUSES } from '../constants/index.js';
import { cleanJson } from './shared.js';

const { Schema } = mongoose;

const noteSchema = new Schema(
  {
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
  },
  { timestamps: true },
);

/**
 * A relationship between two parties.
 *  - member_trainer / member_nutritionist: member <-> professional (both Users)
 *  - trainer_gym / nutritionist_gym: professional <-> gym (gym owned by a User)
 * Member <-> gym relationships are modelled by GymMembership, which has its own lifecycle.
 */
const connectionSchema = new Schema(
  {
    type: { type: String, enum: CONNECTION_TYPES, required: true },
    status: { type: String, enum: CONNECTION_STATUS, default: 'pending' },
    isOpen: { type: Boolean, default: true },
    initiatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    member: { type: Schema.Types.ObjectId, ref: 'User' },
    professional: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    gym: { type: Schema.Types.ObjectId, ref: 'Gym' },
    message: { type: String, maxlength: 1000 },
    // Scopes the member offered at request time; the active DataAccessGrant is authoritative.
    requestedPermissions: [{ type: String, enum: ALL_SCOPES }],
    // Snapshot of currently granted scopes, kept in sync with the DataAccessGrant in the same transaction.
    grantedPermissions: [{ type: String, enum: ALL_SCOPES }],
    acceptedAt: Date,
    rejectedAt: Date,
    cancelledAt: Date,
    revokedAt: Date,
    endedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    notes: { type: [noteSchema], default: [] },
  },
  { timestamps: true },
);

connectionSchema.index(
  { type: 1, member: 1, professional: 1 },
  { unique: true, partialFilterExpression: { isOpen: true, member: { $type: 'objectId' } } },
);
connectionSchema.index(
  { type: 1, professional: 1, gym: 1 },
  { unique: true, partialFilterExpression: { isOpen: true, gym: { $type: 'objectId' } } },
);
connectionSchema.index({ professional: 1, type: 1, status: 1 });
connectionSchema.index({ member: 1, status: 1 });
connectionSchema.index({ gym: 1, type: 1, status: 1 });

connectionSchema.pre('save', function syncOpen(next) {
  this.isOpen = OPEN_CONNECTION_STATUSES.includes(this.status);
  next();
});

cleanJson(connectionSchema);

export const Connection = mongoose.models.Connection || mongoose.model('Connection', connectionSchema);
