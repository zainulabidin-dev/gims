/** Shared validation helpers. Every failure is an HttpError with a readable message. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (message) => new HttpError(400, message);
export const unauthorized = (message = 'Sign in required.') => new HttpError(401, message);
export const forbidden = (message = 'You do not have access to this record.') => new HttpError(403, message);
export const notFound = (message) => new HttpError(404, message);
export const conflict = (message) => new HttpError(409, message);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function requireString(value, field, { min = 2, max = 120 } = {}) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min) throw badRequest(`${field} is required (at least ${min} characters).`);
  if (text.length > max) throw badRequest(`${field} must be at most ${max} characters.`);
  return text;
}

export function optionalString(value, field, { max = 160 } = {}) {
  if (value === undefined || value === null || value === '') return '';
  return requireString(value, field, { min: 1, max });
}

export function requireEmail(value) {
  const email = requireString(value, 'Email', { max: 160 }).toLowerCase();
  if (!EMAIL_RE.test(email)) throw badRequest('Enter a valid email address.');
  return email;
}

export function requireEnum(value, field, allowed) {
  if (!allowed.includes(value)) {
    throw badRequest(`${field} must be one of: ${allowed.join(', ')}.`);
  }
  return value;
}

export function requireNumber(value, field, { min = 0, max = 10_000_000 } = {}) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw badRequest(`${field} must be a number between ${min} and ${max}.`);
  }
  return number;
}

export function optionalNumber(value, field, opts = {}) {
  if (value === undefined || value === null || value === '') return undefined;
  return requireNumber(value, field, opts);
}

/** Money is stored rounded to 2 decimal places so balances reconcile exactly. */
export const roundMoney = (value) => Math.round(Number(value) * 100) / 100;

export function requireMoney(value, field, { min = 0, max = 100_000_000 } = {}) {
  return roundMoney(requireNumber(value, field, { min, max }));
}

export function requireDate(value, field = 'Date') {
  const date = requireString(value, field, { min: 10, max: 10 });
  if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) {
    throw badRequest(`${field} must be a valid date (YYYY-MM-DD).`);
  }
  return date;
}

export function optionalDate(value, field = 'Date') {
  if (value === undefined || value === null || value === '') return undefined;
  return requireDate(value, field);
}

/** "HH:MM" 24-hour time, returned unchanged; compare lexicographically. */
export function requireTime(value, field = 'Time') {
  const time = requireString(value, field, { min: 5, max: 5 });
  if (!TIME_RE.test(time)) throw badRequest(`${field} must be a valid time (HH:MM, 24-hour).`);
  return time;
}

export const todayISO = () => new Date().toISOString().slice(0, 10);
export const nowISO = () => new Date().toISOString();

export function matchesQuery(item, query, fields) {
  if (!query) return true;
  const needle = String(query).trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) =>
    String(item[field] ?? '')
      .toLowerCase()
      .includes(needle),
  );
}
