import mongoose from 'mongoose';
import { NOTIFICATION_CATEGORIES, REPORT_STATUS, REPORT_TARGETS } from '../constants/index.js';
import { cleanJson } from './shared.js';

const { Schema } = mongoose;
const DAY = 86_400;

/* ---------------- Notification ---------------- */
const notificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, required: true, maxlength: 60 },
    category: { type: String, enum: NOTIFICATION_CATEGORIES, required: true },
    title: { type: String, required: true, maxlength: 200 },
    body: { type: String, maxlength: 1000 },
    link: { type: String, maxlength: 300 },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);
notificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * DAY });
cleanJson(notificationSchema);

/* ---------------- RefreshTokenSession ---------------- */
const refreshTokenSessionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    // All tokens issued from the same login share a family; reuse of a rotated token revokes the family.
    family: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    // Survives a browser restart. Left unset on sessions created before the option existed.
    persistent: { type: Boolean },
    revokedAt: Date,
    replacedAt: Date,
    userAgent: { type: String, maxlength: 300 },
    lastUsedAt: Date,
  },
  { timestamps: true },
);
refreshTokenSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/* ---------------- One-time tokens ---------------- */
function oneTimeTokenSchema() {
  const schema = new Schema(
    {
      user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
      tokenHash: { type: String, required: true, unique: true },
      expiresAt: { type: Date, required: true },
      usedAt: Date,
    },
    { timestamps: true },
  );
  schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  return schema;
}

/* ---------------- AuditLog ---------------- */
const auditLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true, maxlength: 100 },
    targetType: { type: String, maxlength: 50 },
    targetId: { type: Schema.Types.ObjectId },
    metadata: { type: Schema.Types.Mixed },
    ip: { type: String, maxlength: 64 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1 });
cleanJson(auditLogSchema);

/* ---------------- Report ---------------- */
const reportSchema = new Schema(
  {
    reporter: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetType: { type: String, enum: REPORT_TARGETS, required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    reason: { type: String, enum: ['spam', 'inappropriate', 'fraud', 'misleading', 'harassment', 'other'], required: true },
    details: { type: String, maxlength: 2000 },
    status: { type: String, enum: REPORT_STATUS, default: 'open' },
    resolutionNote: { type: String, maxlength: 2000 },
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: Date,
  },
  { timestamps: true },
);
reportSchema.index({ status: 1, createdAt: -1 });
reportSchema.index({ targetType: 1, targetId: 1 });
cleanJson(reportSchema);

/* ---------------- PlatformSetting ---------------- */
const platformSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: Schema.Types.Mixed },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
cleanJson(platformSettingSchema);

/* ---------------- EmailLog (delivery tracking + retry) ---------------- */
const emailLogSchema = new Schema(
  {
    to: { type: String, required: true },
    template: { type: String, required: true },
    subject: { type: String, required: true },
    html: { type: String, select: false },
    text: { type: String, select: false },
    status: { type: String, enum: ['pending', 'sent', 'failed'], default: 'pending' },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, maxlength: 1000 },
    providerMessageId: String,
    sentAt: Date,
  },
  { timestamps: true },
);
emailLogSchema.index({ status: 1, attempts: 1, createdAt: 1 });
emailLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * DAY });

/* ---------------- RateLimitHit (shared store for serverless rate limiting) ---------------- */
const rateLimitHitSchema = new Schema({
  key: { type: String, required: true, unique: true },
  hits: { type: Number, default: 0 },
  resetAt: { type: Date, required: true },
});
rateLimitHitSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

const model = (name, schema) => mongoose.models[name] || mongoose.model(name, schema);

export const Notification = model('Notification', notificationSchema);
export const RefreshTokenSession = model('RefreshTokenSession', refreshTokenSessionSchema);
export const PasswordResetToken = model('PasswordResetToken', oneTimeTokenSchema());
export const EmailVerificationToken = model('EmailVerificationToken', oneTimeTokenSchema());
export const AuditLog = model('AuditLog', auditLogSchema);
export const Report = model('Report', reportSchema);
export const PlatformSetting = model('PlatformSetting', platformSettingSchema);
export const EmailLog = model('EmailLog', emailLogSchema);
export const RateLimitHit = model('RateLimitHit', rateLimitHitSchema);
