import * as connections from '../services/connection.service.js';
import * as gyms from '../services/gym.service.js';
import * as memberships from '../services/membership.service.js';
import { sendSuccess } from '../utils/response.js';

const p = (req) => req.validated.params;
const b = (req) => req.validated.body;
const q = (req) => req.validated.query;

export async function createGym(req, res) {
  const gym = await gyms.createGym(req.user, b(req));
  return sendSuccess(res, { status: 201, message: 'Gym submitted for verification', data: gym });
}

export async function listGyms(req, res) {
  const { items, meta } = await gyms.listPublicGyms(q(req));
  return sendSuccess(res, { data: items, meta });
}

export const filters = async (_req, res) => sendSuccess(res, { data: await gyms.listGymCities() });
export const myGyms = async (req, res) => sendSuccess(res, { data: await gyms.listMyGyms(req.user.id) });
export const getGym = async (req, res) => sendSuccess(res, { data: await gyms.getGym(p(req).id, req.user) });
export const updateGym = async (req, res) => sendSuccess(res, { message: 'Gym updated', data: await gyms.updateGym(req.user.id, p(req).id, b(req)) });
export const resubmit = async (req, res) =>
  sendSuccess(res, { message: 'Resubmitted for verification', data: await gyms.resubmitGym(req.user.id, p(req).id, b(req).response) });
export const dashboard = async (req, res) => sendSuccess(res, { data: await gyms.gymDashboard(req.user.id, p(req).id) });

export async function members(req, res) {
  const { items, meta } = await gyms.gymMembers(req.user.id, p(req).id, q(req));
  return sendSuccess(res, { data: items, meta });
}

export async function attendance(req, res) {
  const { items, meta } = await gyms.gymAttendance(req.user.id, p(req).id, q(req));
  return sendSuccess(res, { data: items, meta });
}

export async function trainers(req, res) {
  return sendSuccess(res, { data: await gyms.gymProfessionals(req.user.id, p(req).id) });
}

export async function inviteProfessional(req, res) {
  const data = await connections.inviteProfessionalToGym(req.user, p(req).id, b(req));
  return sendSuccess(res, { status: 201, message: 'Invitation sent', data });
}

export async function removeProfessional(req, res) {
  const { id, connectionId } = p(req);
  const conn = await connections.loadGymConnection(req.user.id, id, connectionId);
  const data = await connections.endConnection(req.user, conn._id);
  return sendSuccess(res, { message: 'Association ended', data });
}

export const listPlans = async (req, res) => sendSuccess(res, { data: await gyms.listPlans(req.user.id, p(req).id) });
export const createPlan = async (req, res) =>
  sendSuccess(res, { status: 201, message: 'Plan created', data: await gyms.createPlan(req.user.id, p(req).id, b(req)) });
export const updatePlan = async (req, res) =>
  sendSuccess(res, { message: 'Plan updated', data: await gyms.updatePlan(req.user.id, p(req).id, p(req).planId, b(req)) });

export async function requestMembership(req, res) {
  const data = await memberships.requestMembership(req.user, p(req).id, b(req));
  return sendSuccess(res, { status: 201, message: 'Membership request sent to the gym', data });
}
