import { Router } from 'express';
import { z } from 'zod';
import { UPLOAD_PURPOSES } from '../constants/index.js';
import { authenticate } from '../middleware/auth.js';
import { objectId, validate } from '../middleware/validate.js';
import * as uploads from '../services/upload.service.js';
import { sendSuccess } from '../utils/response.js';

const base = {
  purpose: z.enum(UPLOAD_PURPOSES),
  gymId: objectId.optional(),
  target: z.enum(['user', 'trainer', 'nutritionist']).optional(),
};
const signatureSchema = z.object(base).strict();
const confirmSchema = z
  .object({ ...base, publicId: z.string().trim().min(3).max(300), label: z.string().trim().max(120).optional() })
  .strict();
const galleryDeleteSchema = z.object({ gymId: objectId, publicId: z.string().trim().min(3).max(300) }).strict();

const router = Router();
router.use(authenticate);

router.post('/signature', validate({ body: signatureSchema }), async (req, res) =>
  sendSuccess(res, { data: await uploads.createSignature(req.user, req.validated.body) }),
);
router.post('/confirm', validate({ body: confirmSchema }), async (req, res) =>
  sendSuccess(res, { status: 201, message: 'Upload saved', data: await uploads.confirmUpload(req.user, req.validated.body) }),
);
router.post('/gym-gallery/remove', validate({ body: galleryDeleteSchema }), async (req, res) =>
  sendSuccess(res, { message: 'Image removed', data: await uploads.removeGalleryImage(req.user, req.validated.body) }),
);

export default router;
