import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { ALLOWED_IMAGE_FORMATS, MAX_UPLOAD_BYTES } from '../constants/index.js';
import { ProfessionalVerification, UserProfile, professionalModel } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';
import { getOwnedGym } from './access.service.js';
import { getSetting } from './settings.service.js';

if (env.cloudinaryEnabled) {
  cloudinary.config({ cloud_name: env.CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET, secure: true });
}

function assertEnabled() {
  if (!env.cloudinaryEnabled) {
    throw ApiError.unavailable('Image uploads are not configured on this server. Set the CLOUDINARY_* environment variables to enable them.');
  }
}

const DOC_FORMATS = [...ALLOWED_IMAGE_FORMATS, 'pdf'];

/** Resolves the target folder and checks the caller may upload for this purpose. */
async function resolveTarget(user, { purpose, gymId, target }) {
  switch (purpose) {
    case 'avatar':
      if (target && target !== 'user' && !user.roles.includes(target)) throw ApiError.forbidden();
      return { folder: `wellstreak/avatars/${user.id}`, formats: ALLOWED_IMAGE_FORMATS };
    case 'gym_logo':
    case 'gym_cover':
    case 'gym_gallery':
      if (!gymId) throw ApiError.badRequest('gymId is required');
      await getOwnedGym(user.id, gymId);
      return { folder: `wellstreak/gyms/${gymId}/${purpose.replace('gym_', '')}`, formats: ALLOWED_IMAGE_FORMATS };
    case 'verification_document':
      if (!['trainer', 'nutritionist'].includes(target) || !user.roles.includes(target)) throw ApiError.forbidden('Add the professional role first');
      return { folder: `wellstreak/verification/${user.id}/${target}`, formats: DOC_FORMATS };
    default:
      throw ApiError.badRequest('Unknown upload purpose');
  }
}

/**
 * Signed direct-upload parameters. The browser uploads straight to Cloudinary; the API secret
 * never leaves the server and the signature pins the folder and allowed formats.
 */
export async function createSignature(user, input) {
  assertEnabled();
  const { folder, formats } = await resolveTarget(user, input);
  const timestamp = Math.round(Date.now() / 1000);
  const params = { folder, timestamp, allowed_formats: formats.join(',') };
  const signature = cloudinary.utils.api_sign_request(params, env.CLOUDINARY_API_SECRET);
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/auto/upload`,
    apiKey: env.CLOUDINARY_API_KEY,
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    timestamp,
    signature,
    folder,
    allowedFormats: formats,
    maxBytes: MAX_UPLOAD_BYTES,
  };
}

async function destroyQuietly(publicId) {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    logger.warn('Cloudinary cleanup failed', { publicId, error: err?.message });
  }
}

/**
 * Verifies an uploaded asset (folder ownership, size, format) via the Admin API before
 * persisting it. Rejected assets are deleted from Cloudinary.
 */
export async function confirmUpload(user, { purpose, publicId, gymId, target, label }) {
  assertEnabled();
  const { folder, formats } = await resolveTarget(user, { purpose, gymId, target });
  if (!publicId.startsWith(`${folder}/`)) throw ApiError.forbidden('This file does not belong to the expected upload location');

  let resource;
  try {
    resource = await cloudinary.api.resource(publicId, { resource_type: 'image' });
  } catch {
    throw ApiError.badRequest('Uploaded file not found');
  }
  if (resource.bytes > MAX_UPLOAD_BYTES || !formats.includes(String(resource.format).toLowerCase())) {
    await destroyQuietly(publicId);
    throw ApiError.badRequest(`Files must be ${formats.join(', ')} and at most ${MAX_UPLOAD_BYTES / 1024 / 1024} MB`);
  }
  const image = { url: resource.secure_url, publicId: resource.public_id };

  switch (purpose) {
    case 'avatar': {
      const Model = target && target !== 'user' ? professionalModel(target) : UserProfile;
      const doc = await Model.findOne({ user: user.id });
      if (!doc) throw ApiError.notFound('Profile not found');
      const previous = doc.avatar?.publicId;
      doc.avatar = image;
      await doc.save();
      if (previous && previous !== image.publicId) await destroyQuietly(previous);
      return { image };
    }
    case 'gym_logo':
    case 'gym_cover': {
      const gym = await getOwnedGym(user.id, gymId);
      const field = purpose === 'gym_logo' ? 'logo' : 'coverImage';
      const previous = gym[field]?.publicId;
      gym[field] = image;
      await gym.save();
      if (previous && previous !== image.publicId) await destroyQuietly(previous);
      return { image };
    }
    case 'gym_gallery': {
      const gym = await getOwnedGym(user.id, gymId);
      const max = await getSetting('maxGalleryImages');
      if (gym.gallery.length >= max) {
        await destroyQuietly(publicId);
        throw ApiError.badRequest(`A gym gallery can contain at most ${max} images`);
      }
      gym.gallery.push(image);
      await gym.save();
      return { image, gallery: gym.gallery };
    }
    case 'verification_document': {
      const verification = await ProfessionalVerification.findOneAndUpdate(
        { user: user.id, professionalType: target },
        { $push: { documents: { ...image, label: label || 'Document' } }, $setOnInsert: { status: 'pending' } },
        { upsert: true, new: true },
      );
      return { image, documents: verification.documents };
    }
    default:
      throw ApiError.badRequest('Unknown upload purpose');
  }
}

export async function removeGalleryImage(user, { gymId, publicId }) {
  const gym = await getOwnedGym(user.id, gymId);
  const before = gym.gallery.length;
  gym.gallery = gym.gallery.filter((g) => g.publicId !== publicId);
  if (gym.gallery.length === before) throw ApiError.notFound('Image not found');
  await gym.save();
  if (env.cloudinaryEnabled) await destroyQuietly(publicId);
  return gym.gallery;
}
