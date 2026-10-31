import { withTransaction } from '../config/db.js';
import { SLOT_BLOCKING_BOOKING_STATUSES } from '../constants/index.js';
import { Availability, Booking, User, professionalModel } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { paginate } from '../utils/pagination.js';
import { dateKeyInZone, dayOfWeek, isValidTimeZone, minutesToTime, timeToMinutes, zonedTimeToUtc } from '../utils/time.js';
import { sameId } from './access.service.js';
import { notify } from './notification.service.js';

const MIN_LEAD_MS = 60 * 60_000; // bookings must start at least one hour from now
const MAX_AHEAD_DAYS = 90;
const label = (type) => (type === 'trainer' ? 'training session' : 'nutrition consultation');

/* ============================ Availability ============================ */
export async function getMyAvailability(userId, type) {
  const doc = await Availability.findOneAndUpdate(
    { user: userId, professionalType: type },
    { $setOnInsert: { user: userId, professionalType: type } },
    { upsert: true, new: true },
  ).lean();
  return doc;
}

export async function updateAvailability(userId, { type, ...body }) {
  if (!isValidTimeZone(body.timezone)) throw ApiError.badRequest('Invalid timezone', [{ field: 'timezone', message: 'Unknown timezone' }]);
  const byDay = new Map();
  for (const w of body.weekly) {
    const list = byDay.get(w.dayOfWeek) || [];
    if (list.some((o) => w.start < o.end && o.start < w.end)) throw ApiError.badRequest('Availability windows on the same day must not overlap');
    list.push(w);
    byDay.set(w.dayOfWeek, list);
  }
  return Availability.findOneAndUpdate({ user: userId, professionalType: type }, { $set: body }, { upsert: true, new: true, runValidators: true }).lean();
}

/** Slot start/end pairs (UTC) for a calendar day in the professional's timezone, before conflicts. */
function generateSlots(availability, date) {
  if (availability.blockedDates?.some((b) => b.date === date)) return [];
  const dow = dayOfWeek(date);
  const step = availability.sessionDurationMinutes + (availability.bufferMinutes || 0);
  const slots = [];
  for (const w of availability.weekly.filter((x) => x.dayOfWeek === dow)) {
    for (let m = timeToMinutes(w.start); m + availability.sessionDurationMinutes <= timeToMinutes(w.end); m += step) {
      const startAt = zonedTimeToUtc(date, minutesToTime(m), availability.timezone);
      slots.push({ startAt, endAt: new Date(startAt.getTime() + availability.sessionDurationMinutes * 60_000) });
    }
  }
  return slots;
}

async function loadBookableProfessional(professionalId, type) {
  const [user, profile, availability] = await Promise.all([
    User.findOne({ _id: professionalId, status: 'active', roles: type }).select('name').lean(),
    professionalModel(type).findOne({ user: professionalId, verificationStatus: 'approved' }).select('fee currency offersOnline offersInPerson city').lean(),
    Availability.findOne({ user: professionalId, professionalType: type }).lean(),
  ]);
  if (!user || !profile) throw ApiError.notFound('Professional not found');
  if (!availability || !availability.weekly.length) throw ApiError.badRequest('This professional has not published availability yet');
  return { user, profile, availability };
}

export async function getSlots({ professionalId, type, date }) {
  const { availability } = await loadBookableProfessional(professionalId, type);
  const candidates = generateSlots(availability, date);
  if (!candidates.length) return { timezone: availability.timezone, durationMinutes: availability.sessionDurationMinutes, slots: [] };
  const dayStart = candidates[0].startAt;
  const dayEnd = candidates[candidates.length - 1].endAt;
  const busy = await Booking.find({ professional: professionalId, blocksSlot: true, startAt: { $lt: dayEnd }, endAt: { $gt: dayStart } }).select('startAt endAt').lean();
  const earliest = Date.now() + MIN_LEAD_MS;
  const slots = candidates
    .filter((s) => s.startAt.getTime() >= earliest)
    .map((s) => ({ ...s, available: !busy.some((b) => s.startAt < b.endAt && b.startAt < s.endAt) }));
  return { timezone: availability.timezone, durationMinutes: availability.sessionDurationMinutes, slots };
}

function assertValidSlot(availability, startAt) {
  if (startAt.getTime() < Date.now() + MIN_LEAD_MS) throw ApiError.badRequest('Bookings must start at least one hour from now');
  if (startAt.getTime() > Date.now() + MAX_AHEAD_DAYS * 86_400_000) throw ApiError.badRequest(`Bookings can be made up to ${MAX_AHEAD_DAYS} days ahead`);
  const date = dateKeyInZone(startAt, availability.timezone);
  const slot = generateSlots(availability, date).find((s) => s.startAt.getTime() === startAt.getTime());
  if (!slot) throw ApiError.badRequest('The selected time is outside this professional\'s availability');
  return slot;
}

/**
 * Must run inside a transaction that has already bumped the professional's Availability.bookingVersion,
 * so concurrent writers conflict and one retries after the other commits.
 */
async function assertNoConflict(session, { professionalId, memberId, startAt, endAt, excludeId }) {
  const overlap = { blocksSlot: true, startAt: { $lt: endAt }, endAt: { $gt: startAt }, ...(excludeId && { _id: { $ne: excludeId } }) };
  const [proBusy, memberBusy] = await Promise.all([
    Booking.exists({ ...overlap, professional: professionalId }).session(session),
    Booking.exists({ ...overlap, member: memberId }).session(session),
  ]);
  if (proBusy) throw ApiError.conflict('This time slot has just been booked. Please pick another.');
  if (memberBusy) throw ApiError.conflict('You already have another appointment at this time');
}

async function lockProfessional(session, professionalId, type) {
  await Availability.updateOne({ user: professionalId, professionalType: type }, { $inc: { bookingVersion: 1 } }, { session });
}

/* ============================ Bookings ============================ */
export async function createBooking(member, { professionalId, professionalType, startAt, mode, memberNote }) {
  if (sameId(professionalId, member.id)) throw ApiError.badRequest('You cannot book a session with yourself');
  const { user: pro, profile, availability } = await loadBookableProfessional(professionalId, professionalType);
  if (mode === 'online' && !profile.offersOnline) throw ApiError.badRequest('This professional does not offer online sessions');
  if (mode === 'in_person' && !profile.offersInPerson) throw ApiError.badRequest('This professional does not offer in-person sessions');
  const slot = assertValidSlot(availability, startAt);

  let booking;
  try {
    booking = await withTransaction(async (session) => {
      await lockProfessional(session, professionalId, professionalType);
      await assertNoConflict(session, { professionalId, memberId: member.id, startAt: slot.startAt, endAt: slot.endAt });
      const [created] = await Booking.create(
        [
          {
            member: member.id,
            professional: professionalId,
            professionalType,
            startAt: slot.startAt,
            endAt: slot.endAt,
            mode,
            fee: profile.fee,
            currency: profile.currency,
            memberNote,
            status: 'requested',
            history: [{ action: 'requested', status: 'requested', by: member._id }],
          },
        ],
        { session },
      );
      return created;
    });
  } catch (err) {
    if (err?.code === 11000) throw ApiError.conflict('This time slot has just been booked. Please pick another.');
    throw err;
  }

  await notify({
    userId: pro._id,
    type: 'booking.requested',
    category: 'booking',
    title: `New ${label(professionalType)} request from ${member.name}`,
    body: slot.startAt.toISOString(),
    link: '/app/appointments',
  });
  return booking;
}

export function listBookings(userId, { as, status, from, to, upcoming, page, limit }) {
  const filter = as === 'professional' ? { professional: userId } : { member: userId };
  if (status?.length) filter.status = { $in: status };
  if (upcoming) filter.startAt = { $gte: new Date() };
  else if (from || to) filter.startAt = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  return paginate(Booking, filter, {
    page,
    limit,
    sort: upcoming ? { startAt: 1 } : { startAt: -1 },
    populate: [
      { path: 'member', select: 'name' },
      { path: 'professional', select: 'name' },
    ],
  });
}

async function loadParty(userId, id) {
  const booking = await Booking.findById(id);
  if (!booking) throw ApiError.notFound('Booking not found');
  const isPro = sameId(booking.professional, userId);
  const isMember = sameId(booking.member, userId);
  if (!isPro && !isMember) throw ApiError.notFound('Booking not found');
  return { booking, isPro, isMember };
}

export async function updateBooking(user, id, { action, startAt, reason, meetingLink, location, note }) {
  const { booking, isPro } = await loadParty(user.id, id);
  const other = isPro ? booking.member : booking.professional;
  const proOnly = () => {
    if (!isPro) throw ApiError.forbidden('Only the professional can do this');
  };
  const requireStatus = (...statuses) => {
    if (!statuses.includes(booking.status)) throw ApiError.badRequest(`This booking is ${booking.status.replace('_', ' ')}`);
  };
  let event;

  switch (action) {
    case 'confirm':
      proOnly();
      requireStatus('requested');
      booking.status = 'confirmed';
      if (meetingLink) booking.meetingLink = meetingLink;
      if (location) booking.location = location;
      event = { type: 'booking.confirmed', title: `${user.name} confirmed your ${label(booking.professionalType)}`, email: 'appointmentConfirmation' };
      break;
    case 'reject':
      proOnly();
      requireStatus('requested');
      booking.status = 'rejected';
      booking.professionalNote = reason;
      event = { type: 'booking.rejected', title: `${user.name} declined your booking request` };
      break;
    case 'complete':
    case 'no_show':
      proOnly();
      requireStatus('confirmed');
      if (booking.startAt > new Date()) throw ApiError.badRequest('This session has not started yet');
      booking.status = action === 'complete' ? 'completed' : 'no_show';
      if (note) booking.professionalNote = note;
      event = action === 'complete' ? { type: 'booking.completed', title: `Session with ${user.name} marked complete` } : null;
      break;
    case 'update_details':
      proOnly();
      requireStatus('requested', 'confirmed');
      if (meetingLink !== undefined) booking.meetingLink = meetingLink;
      if (location !== undefined) booking.location = location;
      if (note !== undefined) booking.professionalNote = note;
      event = { type: 'booking.updated', title: `${user.name} updated your appointment details` };
      break;
    case 'propose_reschedule': {
      requireStatus('requested', 'confirmed');
      const availability = await Availability.findOne({ user: booking.professional, professionalType: booking.professionalType }).lean();
      const slot = assertValidSlot(availability, startAt);
      await withTransaction(async (session) => {
        await lockProfessional(session, booking.professional, booking.professionalType);
        await assertNoConflict(session, { professionalId: booking.professional, memberId: booking.member, startAt: slot.startAt, endAt: slot.endAt, excludeId: booking._id });
      });
      booking.rescheduleProposal = { startAt: slot.startAt, endAt: slot.endAt, proposedBy: user._id, reason, previousStatus: booking.status };
      booking.status = 'reschedule_requested';
      event = { type: 'booking.reschedule_requested', title: `${user.name} proposed a new time for your appointment` };
      break;
    }
    case 'accept_reschedule':
    case 'decline_reschedule': {
      requireStatus('reschedule_requested');
      if (sameId(booking.rescheduleProposal?.proposedBy, user.id)) throw ApiError.forbidden('The other party must respond to your proposal');
      if (action === 'accept_reschedule') {
        const { startAt: s, endAt: e } = booking.rescheduleProposal;
        try {
          await withTransaction(async (session) => {
            await lockProfessional(session, booking.professional, booking.professionalType);
            await assertNoConflict(session, { professionalId: booking.professional, memberId: booking.member, startAt: s, endAt: e, excludeId: booking._id });
            booking.startAt = s;
            booking.endAt = e;
            booking.status = 'confirmed';
            booking.rescheduleProposal = undefined;
            booking.history.push({ action: 'rescheduled', status: 'confirmed', by: user._id });
            await booking.save({ session });
          });
        } catch (err) {
          if (err?.code === 11000) throw ApiError.conflict('That time is no longer available');
          throw err;
        }
        await notify({ userId: other, type: 'booking.rescheduled', category: 'booking', title: `${user.name} accepted the new appointment time`, link: '/app/appointments' });
        return booking;
      }
      booking.status = booking.rescheduleProposal?.previousStatus === 'confirmed' ? 'confirmed' : 'requested';
      booking.rescheduleProposal = undefined;
      event = { type: 'booking.reschedule_declined', title: `${user.name} declined the proposed new time` };
      break;
    }
    default:
      throw ApiError.badRequest('Unknown action');
  }

  booking.history.push({ action, status: booking.status, by: user._id, note: reason || note });
  await booking.save();

  if (event) {
    const otherUser = await User.findById(other).select('name').lean();
    await notify({
      userId: other,
      type: event.type,
      category: 'booking',
      title: event.title,
      link: '/app/appointments',
      email: event.email ? { template: event.email, data: { withName: user.name, startAt: booking.startAt, mode: booking.mode } } : undefined,
    });
    if (event.email && isPro) {
      // Confirmation email for the professional as well.
      await notify({
        userId: user.id,
        type: 'booking.confirmed_self',
        category: 'booking',
        title: `Appointment with ${otherUser?.name} confirmed`,
        link: '/app/appointments',
        email: { template: event.email, data: { withName: otherUser?.name, startAt: booking.startAt, mode: booking.mode } },
      });
    }
  }
  return booking;
}

export async function cancelBooking(user, id, { reason }) {
  const { booking, isPro } = await loadParty(user.id, id);
  if (!SLOT_BLOCKING_BOOKING_STATUSES.includes(booking.status)) throw ApiError.badRequest('This booking can no longer be cancelled');
  booking.status = 'cancelled';
  booking.cancelledBy = user._id;
  booking.cancellationReason = reason;
  booking.rescheduleProposal = undefined;
  booking.history.push({ action: 'cancelled', status: 'cancelled', by: user._id, note: reason });
  await booking.save();
  await notify({
    userId: isPro ? booking.member : booking.professional,
    type: 'booking.cancelled',
    category: 'booking',
    title: `${user.name} cancelled your appointment`,
    body: reason,
    link: '/app/appointments',
    email: { template: 'appointmentCancellation', data: { withName: user.name, startAt: booking.startAt, reason } },
  });
  return booking;
}
