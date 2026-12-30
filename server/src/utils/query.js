import { badRequest, matchesQuery } from './validation.js';
import { paginate } from './pagination.js';

/**
 * Shared list behaviour for every collection endpoint:
 *   ?q=            case-insensitive search over allowlisted fields
 *   ?<filter>=     exact-match filters declared per endpoint
 *   ?sort=&order=  sort field must be in the endpoint allowlist (400 else),
 *                  order is asc|desc (400 else)
 *   ?page=&pageSize=  opt-in pagination envelope { data, pagination };
 *                  without them the plain array shape is kept for
 *                  backward compatibility with existing clients.
 */
export function applyListQuery(
  items,
  opts = {},
  {
    searchFields = [],
    filters = {}, // query param -> item field name, or (item, value) => boolean
    sortAllowlist = ['name'],
    defaultSort = sortAllowlist[0],
    defaultOrder = 'asc',
  } = {},
) {
  let result = [...items];
  for (const [param, rule] of Object.entries(filters)) {
    const value = opts[param];
    if (value === undefined || value === '') continue;
    result =
      typeof rule === 'function'
        ? result.filter((item) => rule(item, value))
        : result.filter((item) => String(item[rule] ?? '') === String(value));
  }
  if (opts.q) result = result.filter((item) => matchesQuery(item, opts.q, searchFields));

  const sort = opts.sort === undefined || opts.sort === '' ? defaultSort : String(opts.sort);
  if (!sortAllowlist.includes(sort)) {
    throw badRequest(`sort must be one of: ${sortAllowlist.join(', ')}.`);
  }
  const order = opts.order === undefined || opts.order === '' ? defaultOrder : String(opts.order).toLowerCase();
  if (!['asc', 'desc'].includes(order)) throw badRequest('order must be asc or desc.');
  const direction = order === 'desc' ? -1 : 1;
  result.sort((a, b) => {
    const av = a[sort];
    const bv = b[sort];
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * direction;
    return String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true }) * direction;
  });
  return paginate(result, opts);
}

/** Grade bands used for every assessment result (percentage based). */
export function gradeFor(percentage, passed) {
  if (!passed) return 'F';
  if (percentage >= 90) return 'A+';
  if (percentage >= 80) return 'A';
  if (percentage >= 70) return 'B';
  if (percentage >= 60) return 'C';
  if (percentage >= 50) return 'D';
  return 'E';
}

export function calculateResult(marksObtained, totalMarks, passingMarks) {
  const percentage = totalMarks > 0 ? Math.round((marksObtained / totalMarks) * 10000) / 100 : 0;
  const passed = marksObtained >= passingMarks;
  return { percentage, passed, grade: gradeFor(percentage, passed) };
}
