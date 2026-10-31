import axios from 'axios';
import { api, unwrap } from './api';

export const MAX_UPLOAD_MB = 5;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOC_TYPES = [...IMAGE_TYPES, 'application/pdf'];

export class UploadError extends Error {}

/**
 * Signed direct upload: get a signature from our API, upload the file straight to Cloudinary,
 * then ask our API to verify and attach the asset. The Cloudinary secret never reaches the browser.
 */
export async function uploadFile(file, { purpose, gymId, target, label, onProgress } = {}) {
  const allowed = purpose === 'verification_document' ? DOC_TYPES : IMAGE_TYPES;
  if (!allowed.includes(file.type)) throw new UploadError(`Unsupported file type. Use ${purpose === 'verification_document' ? 'JPG, PNG, WebP or PDF' : 'JPG, PNG or WebP'}.`);
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) throw new UploadError(`Files must be ${MAX_UPLOAD_MB} MB or smaller.`);

  const sig = unwrap(await api.post('/uploads/signature', { purpose, gymId, target }));
  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sig.apiKey);
  form.append('timestamp', sig.timestamp);
  form.append('signature', sig.signature);
  form.append('folder', sig.folder);
  form.append('allowed_formats', sig.allowedFormats.join(','));

  let uploaded;
  try {
    const { data } = await axios.post(sig.uploadUrl, form, {
      onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
    });
    uploaded = data;
  } catch (err) {
    throw new UploadError(err.response?.data?.error?.message || 'Upload to image storage failed.');
  }

  return unwrap(await api.post('/uploads/confirm', { purpose, gymId, target, label, publicId: uploaded.public_id }));
}
