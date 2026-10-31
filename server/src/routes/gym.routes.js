import { Router } from 'express';
import * as ctrl from '../controllers/gym.controller.js';
import { authenticate, requireRoles, requireVerifiedEmail } from '../middleware/auth.js';
import { idParams, validate } from '../middleware/validate.js';
import { ROLES } from '../constants/index.js';
import * as v from '../validators/gym.validators.js';

const router = Router();
router.use(authenticate);
const owner = requireRoles(ROLES.GYM_OWNER);

// Discovery (any signed-in user)
router.get('/', validate({ query: v.gymListQuery }), ctrl.listGyms);
router.get('/filters', ctrl.filters);

// Registration: any verified user can register a gym; the gym_owner role is granted on creation.
router.post('/', requireVerifiedEmail, validate({ body: v.createGymSchema }), ctrl.createGym);
router.get('/mine', owner, ctrl.myGyms);

router.get('/:id', validate({ params: idParams }), ctrl.getGym);
router.patch('/:id', owner, validate({ params: idParams, body: v.updateGymSchema }), ctrl.updateGym);
router.post('/:id/resubmit', owner, validate({ params: idParams, body: v.resubmitSchema }), ctrl.resubmit);
router.get('/:id/dashboard', owner, validate({ params: idParams }), ctrl.dashboard);
router.get('/:id/members', owner, validate({ params: idParams, query: v.gymMembersQuery }), ctrl.members);
router.get('/:id/attendance', owner, validate({ params: idParams, query: v.attendanceQuery }), ctrl.attendance);

router.get('/:id/trainers', owner, validate({ params: idParams }), ctrl.trainers);
router.post('/:id/trainers/invite', owner, validate({ params: idParams, body: v.inviteProfessionalSchema }), ctrl.inviteProfessional);
router.delete('/:id/trainers/:connectionId', owner, validate({ params: v.gymConnectionParams }), ctrl.removeProfessional);

router.get('/:id/plans', owner, validate({ params: idParams }), ctrl.listPlans);
router.post('/:id/plans', owner, validate({ params: idParams, body: v.createPlanSchema }), ctrl.createPlan);
router.patch('/:id/plans/:planId', owner, validate({ params: v.planParams, body: v.updatePlanSchema }), ctrl.updatePlan);

router.post('/:id/membership-requests', requireVerifiedEmail, validate({ params: idParams, body: v.membershipRequestSchema }), ctrl.requestMembership);

export default router;
