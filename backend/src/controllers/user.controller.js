import { buildExportWorkbook } from '../services/exportWorkbook.js';
import * as userService from '../services/user.service.js';
import { clearRefreshCookie } from '../services/token.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getMe(req, res) {
  return sendSuccess(res, { data: await userService.getMe(req.user.id) });
}

export async function updateMe(req, res) {
  return sendSuccess(res, { message: 'Profile updated', data: await userService.updateMe(req.user.id, req.validated.body) });
}

export async function getRoles(req, res) {
  return sendSuccess(res, { data: { roles: req.user.roles, selfAssignable: ['trainer', 'nutritionist'] } });
}

export async function addRole(req, res) {
  const data = await userService.addProfessionalRole(req.user.id, req.validated.body.role);
  return sendSuccess(res, { status: 201, message: 'Role added. Complete your profile and submit it for verification.', data });
}

export async function updateNotificationPreferences(req, res) {
  const data = await userService.updateNotificationPreferences(req.user.id, req.validated.body);
  return sendSuccess(res, { message: 'Notification preferences saved', data });
}

export async function deactivate(req, res) {
  await userService.deactivate(req.user.id, req.validated.body);
  clearRefreshCookie(res);
  return sendSuccess(res, { message: 'Account deactivated. Sign in again any time to reactivate it.' });
}

export async function requestDeletion(req, res) {
  await userService.requestDeletion(req.user.id, req.validated.body);
  clearRefreshCookie(res);
  return sendSuccess(res, {
    message: 'Deletion requested. Your data will be erased in 30 days unless you sign in again to cancel.',
  });
}

export async function exportData(req, res) {
  const buffer = await buildExportWorkbook(req.user.id);
  const filename = `wellstreak-export-${new Date().toISOString().slice(0, 10)}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.send(Buffer.from(buffer));
}
