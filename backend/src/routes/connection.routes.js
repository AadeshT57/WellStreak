import { Router } from 'express';
import * as ctrl from '../controllers/connection.controller.js';
import { authenticate, requireVerifiedEmail } from '../middleware/auth.js';
import { idParams, validate } from '../middleware/validate.js';
import * as v from '../validators/connection.validators.js';

export const connectionRouter = Router();
connectionRouter.use(authenticate);
connectionRouter.post('/', requireVerifiedEmail, validate({ body: v.createConnectionSchema }), ctrl.create);
connectionRouter.get('/', validate({ query: v.connectionListQuery }), ctrl.list);
connectionRouter.patch('/:id', validate({ params: idParams, body: v.respondSchema }), ctrl.respond);
connectionRouter.delete('/:id', validate({ params: idParams }), ctrl.remove);
connectionRouter.get('/:id/notes', validate({ params: idParams }), ctrl.listNotes);
connectionRouter.post('/:id/notes', validate({ params: idParams, body: v.noteSchema }), ctrl.addNote);

export const permissionRouter = Router();
permissionRouter.use(authenticate);
permissionRouter.get('/grants', ctrl.listGrants);
permissionRouter.post('/grants', validate({ body: v.grantSchema }), ctrl.upsertGrant);
permissionRouter.delete('/grants/:id', validate({ params: idParams }), ctrl.revokeGrant);
