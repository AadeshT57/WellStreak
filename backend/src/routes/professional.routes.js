import { Router } from 'express';
import { memberPlans, professionalController } from '../controllers/professional.controller.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { idParams, validate } from '../middleware/validate.js';
import * as v from '../validators/professional.validators.js';

export function professionalRouter(type) {
  const ctrl = professionalController(type);
  const router = Router();
  const self = requireRoles(type);
  const planSchema = type === 'trainer' ? v.workoutPlanSchema : v.mealPlanSchema;
  const planUpdateSchema = type === 'trainer' ? v.workoutPlanUpdateSchema : v.mealPlanUpdateSchema;
  const assignSchema = type === 'trainer' ? v.assignWorkoutPlanSchema : v.assignMealPlanSchema;

  router.use(authenticate);

  // Discovery
  router.get('/', validate({ query: v.professionalListQuery }), ctrl.list);
  router.get('/filters', ctrl.filters);

  // Own professional profile and verification
  router.get('/profile', self, ctrl.myProfile);
  router.patch('/profile', self, validate({ body: v.professionalProfileSchema }), ctrl.updateProfile);
  router.post('/verification', self, validate({ body: v.verificationSubmitSchema }), ctrl.submitVerification);
  router.get('/dashboard', self, ctrl.dashboard);

  // Clients (connection + per-scope grants are verified in the service)
  router.get('/clients', self, ctrl.clients);
  router.get('/clients/:id', self, validate({ params: v.clientParams }), ctrl.client);
  router.post(`/clients/:id/${type === 'trainer' ? 'plans' : 'meal-plans'}`, self, validate({ params: v.clientParams, body: assignSchema }), ctrl.assignPlan);
  router.get('/clients/:id/:resource', self, validate({ params: v.clientResourceParams, query: v.clientDataQuery }), ctrl.clientData);

  // Plan library
  router.get('/plans', self, ctrl.listTemplates);
  router.post('/plans', self, validate({ body: planSchema }), ctrl.createTemplate);
  router.get('/plans/:id', self, validate({ params: idParams }), ctrl.getPlan);
  router.patch('/plans/:id', self, validate({ params: idParams, body: planUpdateSchema }), ctrl.updatePlan);
  router.delete('/plans/:id', self, validate({ params: idParams }), ctrl.deletePlan);

  // Public profile (keep last so static paths above take precedence)
  router.get('/:id', validate({ params: idParams }), ctrl.getPublic);
  return router;
}

/** Plans assigned to the signed-in member. */
export const planRouter = Router();
planRouter.use(authenticate);
planRouter.get('/workout', memberPlans.list('workout'));
planRouter.get('/workout/:id', validate({ params: idParams }), memberPlans.get('workout'));
planRouter.post('/workout/:id/complete', validate({ params: idParams, body: v.completePlanSchema }), memberPlans.complete);
planRouter.get('/meal', memberPlans.list('meal'));
planRouter.get('/meal/:id', validate({ params: idParams }), memberPlans.get('meal'));
