import { z } from 'zod';
import { PlatformSetting } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';

/** Whitelisted platform settings with validation and defaults. */
export const SETTING_DEFINITIONS = {
  registrationOpen: { schema: z.boolean(), default: true, public: true, label: 'Allow new registrations' },
  announcementBanner: { schema: z.string().trim().max(300), default: '', public: true, label: 'Announcement banner text' },
  maxGalleryImages: { schema: z.number().int().min(1).max(30), default: 12, public: false, label: 'Max gym gallery images' },
  membershipReminderDays: { schema: z.number().int().min(1).max(30), default: 7, public: false, label: 'Days before expiry to send renewal reminders' },
  deletionGraceDays: { schema: z.number().int().min(7).max(90), default: 30, public: false, label: 'Days before a deletion request is executed' },
};

export async function getSetting(key) {
  const def = SETTING_DEFINITIONS[key];
  if (!def) throw new Error(`Unknown setting ${key}`);
  const doc = await PlatformSetting.findOne({ key }).lean();
  return doc ? doc.value : def.default;
}

export async function getAllSettings({ publicOnly = false } = {}) {
  const docs = await PlatformSetting.find({ key: { $in: Object.keys(SETTING_DEFINITIONS) } }).lean();
  const stored = new Map(docs.map((d) => [d.key, d]));
  return Object.entries(SETTING_DEFINITIONS)
    .filter(([, def]) => !publicOnly || def.public)
    .map(([key, def]) => ({
      key,
      label: def.label,
      value: stored.has(key) ? stored.get(key).value : def.default,
      updatedAt: stored.get(key)?.updatedAt ?? null,
    }));
}

export async function updateSetting(key, value, actorId) {
  const def = SETTING_DEFINITIONS[key];
  if (!def) throw ApiError.notFound('Unknown setting');
  const parsed = def.schema.safeParse(value);
  if (!parsed.success) throw ApiError.badRequest('Invalid setting value', parsed.error.issues.map((i) => ({ field: 'value', message: i.message })));
  return PlatformSetting.findOneAndUpdate({ key }, { $set: { value: parsed.data, updatedBy: actorId } }, { upsert: true, new: true }).lean();
}
