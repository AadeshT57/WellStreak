import * as bookings from '../services/booking.service.js';
import { sendSuccess } from '../utils/response.js';

const id = (req) => req.validated.params.id;
const b = (req) => req.validated.body;
const q = (req) => req.validated.query;

export const myAvailability = async (req, res) => sendSuccess(res, { data: await bookings.getMyAvailability(req.user.id, q(req).type) });
export const updateAvailability = async (req, res) =>
  sendSuccess(res, { message: 'Availability saved', data: await bookings.updateAvailability(req.user.id, b(req)) });
export const slots = async (req, res) => sendSuccess(res, { data: await bookings.getSlots(q(req)) });

export async function create(req, res) {
  const data = await bookings.createBooking(req.user, b(req));
  return sendSuccess(res, { status: 201, message: 'Booking requested. You will be notified when it is confirmed.', data });
}

export async function list(req, res) {
  const { items, meta } = await bookings.listBookings(req.user.id, q(req));
  return sendSuccess(res, { data: items, meta });
}

export const update = async (req, res) => sendSuccess(res, { message: 'Booking updated', data: await bookings.updateBooking(req.user, id(req), b(req)) });
export const cancel = async (req, res) => sendSuccess(res, { message: 'Booking cancelled', data: await bookings.cancelBooking(req.user, id(req), b(req)) });
