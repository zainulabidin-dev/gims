import { badRequest } from './validation.js';

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 20;

function parsePositiveInt(value, field, max) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || (max && number > max)) {
    throw badRequest(
      max
        ? `${field} must be a whole number between 1 and ${max}.`
        : `${field} must be a positive whole number.`,
    );
  }
  return number;
}

/**
 * Opt-in pagination for list endpoints. When neither `page` nor `pageSize`
 * (alias `limit`) is supplied the caller keeps the original plain-array
 * response, so existing clients/tests are unaffected. When either is
 * supplied the response becomes { data, pagination }.
 */
export function paginate(items, opts = {}) {
  const hasPage = opts.page !== undefined && opts.page !== '';
  const rawSize = opts.pageSize ?? opts.limit;
  const hasSize = rawSize !== undefined && rawSize !== '';
  if (!hasPage && !hasSize) return items;

  const page = hasPage ? parsePositiveInt(opts.page, 'page') : 1;
  const pageSize = hasSize
    ? parsePositiveInt(rawSize, 'pageSize', MAX_PAGE_SIZE)
    : DEFAULT_PAGE_SIZE;
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;

  return {
    data: items.slice(start, start + pageSize),
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
      hasPrev: page > 1,
      hasNext: page < totalPages,
    },
  };
}
