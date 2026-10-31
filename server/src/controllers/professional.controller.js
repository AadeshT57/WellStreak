import * as plans from '../services/plan.service.js';
import * as pros from '../services/professional.service.js';
import { sendSuccess } from '../utils/response.js';

/** Builds handlers bound to a professional type ("trainer" | "nutritionist"). */
export function professionalController(type) {
  const kind = type === 'trainer' ? 'workout' : 'meal';
  const p = (req) => req.validated.params;
  const b = (req) => req.validated.body;
  const q = (req) => req.validated.query;

  return {
    async list(req, res) {
      const { items, meta } = await pros.listPublic(type, q(req));
      return sendSuccess(res, { data: items, meta });
    },
    filters: async (_req, res) => sendSuccess(res, { data: await pros.filterOptions(type) }),
    getPublic: async (req, res) => sendSuccess(res, { data: await pros.getPublic(type, p(req).id, req.user) }),
    myProfile: async (req, res) => sendSuccess(res, { data: await pros.getMyProfile(req.user.id, type) }),
    updateProfile: async (req, res) => sendSuccess(res, { message: 'Profile saved', data: await pros.updateMyProfile(req.user.id, type, b(req)) }),
    submitVerification: async (req, res) =>
      sendSuccess(res, { message: 'Submitted for verification', data: await pros.submitVerification(req.user, type, b(req)) }),
    dashboard: async (req, res) => sendSuccess(res, { data: await pros.dashboard(req.user, type) }),
    clients: async (req, res) => sendSuccess(res, { data: await pros.listClients(req.user.id, type) }),
    client: async (req, res) => sendSuccess(res, { data: await pros.getClient(req.user.id, type, p(req).id) }),
    async clientData(req, res) {
      const { items, meta } = await pros.clientData(req.user.id, type, p(req).id, p(req).resource, q(req));
      return sendSuccess(res, { data: items, meta: meta || undefined });
    },
    assignPlan: async (req, res) =>
      sendSuccess(res, { status: 201, message: 'Plan assigned', data: await plans.assignPlan(req.user, kind, p(req).id, b(req)) }),
    listTemplates: async (req, res) => sendSuccess(res, { data: await plans.listTemplates(req.user.id, kind) }),
    createTemplate: async (req, res) => sendSuccess(res, { status: 201, message: 'Plan created', data: await plans.createTemplate(req.user.id, kind, b(req)) }),
    getPlan: async (req, res) => sendSuccess(res, { data: await plans.getOwnedPlan(req.user.id, kind, p(req).id) }),
    updatePlan: async (req, res) => sendSuccess(res, { message: 'Plan updated', data: await plans.updateOwnedPlan(req.user.id, kind, p(req).id, b(req)) }),
    async deletePlan(req, res) {
      await plans.deleteTemplate(req.user.id, kind, p(req).id);
      return sendSuccess(res, { message: 'Plan deleted' });
    },
  };
}

export const memberPlans = {
  list: (kind) => async (req, res) => sendSuccess(res, { data: await plans.listMyPlans(req.user.id, kind) }),
  get: (kind) => async (req, res) => sendSuccess(res, { data: await plans.getMyPlan(req.user.id, kind, req.validated.params.id) }),
  complete: async (req, res) =>
    sendSuccess(res, { message: 'Session marked complete', data: await plans.completeWorkoutDay(req.user.id, req.validated.params.id, req.validated.body) }),
};
