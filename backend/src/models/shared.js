import mongoose from 'mongoose';

const { Schema } = mongoose;

export const imageSchema = new Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  { _id: false },
);

export const historyEntrySchema = new Schema(
  {
    action: { type: String, required: true },
    status: String,
    note: { type: String, maxlength: 1000 },
    by: { type: Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

/** Removes internal fields from JSON output. */
export function cleanJson(schema, hidden = []) {
  schema.set('toJSON', {
    virtuals: true,
    transform: (_doc, ret) => {
      delete ret.__v;
      delete ret.id;
      for (const field of hidden) delete ret[field];
      return ret;
    },
  });
}
