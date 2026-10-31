import * as memberships from '../services/membership.service.js';
import { sendSuccess } from '../utils/response.js';

const p = (req) => req.validated.params;
const b = (req) => req.validated.body;

export async function create(req, res) {
  const { gymId, ...rest } = b(req);
  const data = await memberships.requestMembership(req.user, gymId, rest);
  return sendSuccess(res, { status: 201, message: 'Membership request sent to the gym', data });
}

export const mine = async (req, res) => sendSuccess(res, { data: await memberships.listMyMemberships(req.user.id) });
export const getOne = async (req, res) => sendSuccess(res, { data: await memberships.getMembership(req.user, p(req).id) });
export const updateStatus = async (req, res) =>
  sendSuccess(res, { message: 'Membership updated', data: await memberships.updateMembershipStatus(req.user, p(req).id, b(req)) });
export const renew = async (req, res) => sendSuccess(res, { message: 'Membership renewed', data: await memberships.renewMembership(req.user, p(req).id, b(req)) });
export const addPayment = async (req, res) =>
  sendSuccess(res, { status: 201, message: 'Payment recorded', data: await memberships.addPayment(req.user, p(req).id, b(req)) });
export const updatePayment = async (req, res) =>
  sendSuccess(res, { message: 'Payment updated', data: await memberships.updatePayment(req.user, p(req).id, p(req).paymentId, b(req)) });
export const pass = async (req, res) => sendSuccess(res, { data: await memberships.getPass(req.user.id, p(req).id) });

export async function checkIn(req, res) {
  const data = await memberships.checkIn(req.user, b(req));
  return sendSuccess(res, { status: 201, message: `Checked in ${data.member.name}`, data });
}

export async function attendanceHistory(req, res) {
  const { items, meta } = await memberships.attendanceHistory(req.user.id, req.validated.query);
  return sendSuccess(res, { data: items, meta });
}
