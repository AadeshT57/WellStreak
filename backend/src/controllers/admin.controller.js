import * as admin from '../services/admin.service.js';
import { audit } from '../services/audit.service.js';
import * as settings from '../services/settings.service.js';
import { sendSuccess } from '../utils/response.js';

const p = (req) => req.validated.params;
const b = (req) => req.validated.body;
const q = (req) => req.validated.query;

const list = (fn) => async (req, res) => {
  const { items, meta } = await fn(q(req));
  return sendSuccess(res, { data: items, meta });
};

export const dashboard = async (_req, res) => sendSuccess(res, { data: await admin.dashboard() });

export const listUsers = list(admin.listUsers);
export const getUser = async (req, res) => sendSuccess(res, { data: await admin.getUser(p(req).id) });
export const setUserStatus = async (req, res) => sendSuccess(res, { message: 'User status updated', data: await admin.setUserStatus(req, p(req).id, b(req)) });

export const listGyms = list(admin.listGyms);
export const pendingGyms = async (req, res) => {
  const { items, meta } = await admin.listGyms({ ...q(req), status: 'pending' });
  return sendSuccess(res, { data: items, meta });
};
export const reviewGym = async (req, res) => sendSuccess(res, { message: 'Gym verification updated', data: await admin.reviewGym(req, p(req).id, b(req)) });

export const listVerifications = list(admin.listVerifications);
export const getVerification = async (req, res) => sendSuccess(res, { data: await admin.getVerification(p(req).id) });
export const reviewVerification = async (req, res) =>
  sendSuccess(res, { message: 'Verification updated', data: await admin.reviewVerification(req, p(req).id, b(req)) });

export const listProfessionals = async (req, res) => {
  const { items, meta } = await admin.listProfessionals(p(req).type, q(req));
  return sendSuccess(res, { data: items, meta });
};
export const setProfessionalStatus = async (req, res) =>
  sendSuccess(res, { message: 'Profile status updated', data: await admin.setProfessionalStatus(req, p(req).type, p(req).id, b(req)) });

export const listReports = list(admin.listReports);
export const updateReport = async (req, res) => sendSuccess(res, { message: 'Report updated', data: await admin.updateReport(req, p(req).id, b(req)) });

export const listAuditLogs = list(admin.listAuditLogs);

export const listSettings = async (_req, res) => sendSuccess(res, { data: await settings.getAllSettings() });
export async function updateSetting(req, res) {
  const data = await settings.updateSetting(p(req).key, b(req).value, req.user._id);
  await audit(req, 'settings.updated', { targetType: 'setting', metadata: { key: p(req).key, value: b(req).value } });
  return sendSuccess(res, { message: 'Setting saved', data });
}
