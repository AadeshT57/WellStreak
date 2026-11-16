import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export const titleCase = (value) =>
  String(value ?? '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export function formatCurrency(amount, currency = 'INR') {
  if (amount == null) return '—';
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

export function formatNumber(value, digits = 0) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits }).format(value);
}

/** Formats a UTC timestamp in the user's selected timezone. */
export function formatDate(value, timeZone, opts = { dateStyle: 'medium' }) {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', { ...opts, timeZone: timeZone || undefined }).format(new Date(value));
  } catch {
    return new Date(value).toLocaleDateString();
  }
}

export const formatDateTime = (value, timeZone) => formatDate(value, timeZone, { dateStyle: 'medium', timeStyle: 'short' });
export const formatTime = (value, timeZone) => formatDate(value, timeZone, { timeStyle: 'short' });

/** A number of minutes as "45 min" or "2h 10m". */
export function formatMinutes(mins) {
  const total = Math.max(0, Math.round(Number(mins) || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h <= 0) return `${m} min`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** How long a gym visit lasted, from check-in to checkout (or to now, if still open). */
export function formatStay(from, to = Date.now()) {
  if (from == null || to == null) return null;
  return formatMinutes((new Date(to) - new Date(from)) / 60000);
}

export function relativeTime(value) {
  if (!value) return '';
  const diff = (new Date(value).getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const units = [
    ['year', 31_536_000],
    ['month', 2_592_000],
    ['week', 604_800],
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
  ];
  for (const [unit, secs] of units) if (abs >= secs) return rtf.format(Math.round(diff / secs), unit);
  return 'just now';
}

/** "YYYY-MM-DD" for today in a timezone (used for date inputs). */
export function todayKey(timeZone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

/** Removes empty strings / NaN so optional fields are omitted from API payloads. */
export function cleanPayload(obj) {
  if (Array.isArray(obj)) return obj.map(cleanPayload);
  if (obj && typeof obj === 'object' && !(obj instanceof Date)) {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([, v]) => v !== '' && v !== undefined && !(typeof v === 'number' && Number.isNaN(v)))
        .map(([k, v]) => [k, cleanPayload(v)]),
    );
  }
  return obj;
}
