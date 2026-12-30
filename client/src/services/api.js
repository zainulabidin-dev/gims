// Same-origin /api in production (single-service deploy); local dev talks
// to the Express server on port 4001 unless VITE_SERVER_URL overrides it.
const SERVER_URL = (import.meta.env.VITE_SERVER_URL || (import.meta.env.PROD ? '' : 'http://localhost:4001')).replace(
  /\/$/,
  '',
);

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${SERVER_URL}${path}`, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      ...options,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the GIMS server. Please try again in a moment.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/api/auth/')) {
      window.dispatchEvent(new CustomEvent('gims:unauthorized'));
    }
    const message =
      data.error ||
      data.message ||
      (Array.isArray(data.errors) ? data.errors.map((e) => e.message || e).join(' ') : '') ||
      `Request failed (${response.status}).`;
    const error = new Error(message);
    error.status = response.status;
    error.details = data.details || data.errors || null;
    throw error;
  }
  return data;
}

export const query = (params = {}) => {
  const search = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null),
  );
  const text = search.toString();
  return text ? `?${text}` : '';
};

/** Lists arrive as { data, pagination }; tolerate a bare array too. */
export function normalizeList(payload) {
  if (Array.isArray(payload)) {
    return { data: payload, pagination: { page: 1, pageSize: payload.length, total: payload.length, totalPages: 1 } };
  }
  const data = payload?.data || payload?.items || payload?.results || payload?.rows || [];
  const p = payload?.pagination || {};
  return {
    data: Array.isArray(data) ? data : [],
    pagination: {
      page: p.page ?? 1,
      pageSize: p.pageSize ?? (Array.isArray(data) ? data.length : 0),
      total: p.total ?? p.totalItems ?? (Array.isArray(data) ? data.length : 0),
      totalPages: p.totalPages ?? p.pages ?? 1,
    },
    summary: payload?.summary || null,
    raw: payload,
  };
}

/** Details arrive as the object itself or wrapped in { data }. */
export const unwrap = (payload) =>
  payload && typeof payload === 'object' && 'data' in payload && !Array.isArray(payload.data) ? payload.data : payload;

const crud = (base) => ({
  list: (params) => request(`${base}${query(params)}`),
  get: (id) => request(`${base}/${encodeURIComponent(id)}`),
  create: (body) => request(base, { method: 'POST', body }),
  update: (id, body) => request(`${base}/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  remove: (id) => request(`${base}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
});

export const api = {
  // Auth / session
  login: (body) => request('/api/auth/login', { method: 'POST', body }),
  logout: () => request('/api/auth/logout', { method: 'POST', body: {} }),
  me: () => request('/api/auth/me'),
  updateProfile: (body) => request('/api/auth/profile', { method: 'PATCH', body }),
  changePassword: (body) => request('/api/auth/change-password', { method: 'POST', body }),

  health: () => request('/api/health'),
  dashboard: () => request('/api/dashboard'),
  search: (q) => request(`/api/search${query({ q })}`),

  students: crud('/api/students'),
  teachers: crud('/api/teachers'),
  classes: crud('/api/classes'),
  courses: crud('/api/courses'),
  enrolments: crud('/api/enrolments'),
  feeInvoices: crud('/api/fee-invoices'),
  timetable: crud('/api/timetable'),
  assessments: crud('/api/assessments'),

  recordPayment: (invoiceId, body) =>
    request(`/api/fee-invoices/${encodeURIComponent(invoiceId)}/payments`, { method: 'POST', body }),
  invoicePayments: (invoiceId) => request(`/api/fee-invoices/${encodeURIComponent(invoiceId)}/payments`),

  attendance: (params) => request(`/api/attendance${query(params)}`),
  markAttendanceBulk: (body) => request('/api/attendance', { method: 'POST', body }),
  attendanceOverview: (params) => request(`/api/attendance/overview${query(params)}`),
  attendanceSummary: (params) => request(`/api/attendance/summary${query(params)}`),

  results: (params) => request(`/api/results${query(params)}`),
  saveResultsBulk: (body) => request('/api/results/bulk', { method: 'POST', body }),
  publishAssessment: (id) =>
    request(`/api/assessments/${encodeURIComponent(id)}/publish`, { method: 'POST', body: {} }),
  unpublishAssessment: (id) =>
    request(`/api/assessments/${encodeURIComponent(id)}/unpublish`, { method: 'POST', body: {} }),

  users: {
    list: (params) => request(`/api/users${query(params)}`),
    create: (body) => request('/api/users', { method: 'POST', body }),
    update: (id, body) => request(`/api/users/${encodeURIComponent(id)}`, { method: 'PUT', body }),
    resetPassword: (id, body) =>
      request(`/api/users/${encodeURIComponent(id)}/reset-password`, { method: 'POST', body }),
  },
  auditLogs: (params) => request(`/api/audit-logs${query(params)}`),

  /** Absolute URL for a server download (PDF/CSV), honouring dev origin. */
  downloadUrl: (path) => `${SERVER_URL}${path}`,
  studentsCsvUrl: (params) => `${SERVER_URL}/api/students/export.csv${query(params)}`,
  attendanceCsvUrl: (params) => `${SERVER_URL}/api/attendance/export.csv${query(params)}`,
  feesCsvUrl: (params) => `${SERVER_URL}/api/fee-invoices/export.csv${query(params)}`,
};
