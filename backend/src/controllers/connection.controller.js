import * as connections from '../services/connection.service.js';
import * as permissions from '../services/permission.service.js';
import { sendSuccess } from '../utils/response.js';

const id = (req) => req.validated.params.id;
const b = (req) => req.validated.body;

export async function create(req, res) {
  const data = await connections.requestConnection(req.user, b(req));
  return sendSuccess(res, { status: 201, message: 'Request sent', data });
}

export async function list(req, res) {
  const { items, meta } = await connections.listConnections(req.user, req.validated.query);
  return sendSuccess(res, { data: items, meta });
}

export async function respond(req, res) {
  const data = await connections.respond(req.user, id(req), b(req));
  return sendSuccess(res, { message: b(req).action === 'accept' ? 'Connection accepted' : 'Connection declined', data });
}

export async function remove(req, res) {
  const data = await connections.endConnection(req.user, id(req));
  return sendSuccess(res, { message: data.status === 'cancelled' ? 'Request cancelled' : 'Connection ended and data access revoked', data });
}

export const listNotes = async (req, res) => sendSuccess(res, { data: await connections.listNotes(req.user, id(req)) });
export const addNote = async (req, res) =>
  sendSuccess(res, { status: 201, message: 'Note added', data: await connections.addNote(req.user, id(req), b(req).body) });

export const listGrants = async (req, res) => sendSuccess(res, { data: await permissions.listGrants(req.user.id) });
export const upsertGrant = async (req, res) =>
  sendSuccess(res, { message: 'Sharing permissions updated', data: await permissions.upsertGrant(req.user, b(req)) });
export const revokeGrant = async (req, res) => sendSuccess(res, { message: 'Access revoked', data: await permissions.revokeGrant(req.user, id(req)) });
