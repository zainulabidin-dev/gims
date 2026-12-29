// Same-origin /api in production (single-service Vercel deploy);
// local dev talks to the Express server on port 4001.
const SERVER_URL = (
  import.meta.env.VITE_SERVER_URL || (import.meta.env.PROD ? '' : 'http://localhost:4001')
).replace(/\/$/, '');

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${SERVER_URL}${path}`, {
      // Session lives in an httpOnly cookie; credentials:'include' sends it
      // on cross-origin dev calls too (same-origin in production).
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the GIMS server. Please try again in a moment.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Session expired mid-use: tell the app shell to show the login gate
    // again (the login/me calls themselves are exempt — they handle 401).
    if (response.status === 401 && !path.startsWith('/api/auth/')) {
      window.dispatchEvent(new CustomEvent('gims:unauthorized'));
    }
    const error = new Error(data.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

const query = (params = {}) => {
  const search = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== '' && value !== undefined && value !== null),
  );
  const text = search.toString();
  return text ? `?${text}` : '';
};

export const api = {
  login: (body) => request('/api/auth/login', { method: 'POST', body }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/auth/me'),
  dashboard: () => request('/api/dashboard'),
  students: (params) => request(`/api/students${query(params)}`),
  createStudent: (body) => request('/api/students', { method: 'POST', body }),
  updateStudent: (id, body) => request(`/api/students/${id}`, { method: 'PUT', body }),
  deleteStudent: (id) => request(`/api/students/${id}`, { method: 'DELETE' }),
  teachers: (params) => request(`/api/teachers${query(params)}`),
  createTeacher: (body) => request('/api/teachers', { method: 'POST', body }),
  updateTeacher: (id, body) => request(`/api/teachers/${id}`, { method: 'PUT', body }),
  deleteTeacher: (id) => request(`/api/teachers/${id}`, { method: 'DELETE' }),
  courses: (params) => request(`/api/courses${query(params)}`),
  createCourse: (body) => request('/api/courses', { method: 'POST', body }),
  updateCourse: (id, body) => request(`/api/courses/${id}`, { method: 'PUT', body }),
  deleteCourse: (id) => request(`/api/courses/${id}`, { method: 'DELETE' }),
  attendance: (date) => request(`/api/attendance${query({ date })}`),
  markAttendance: (body) => request('/api/attendance', { method: 'POST', body }),
  attendanceOverview: () => request('/api/attendance/overview'),
  invoices: (params) => request(`/api/invoices${query(params)}`),
  createInvoice: (body) => request('/api/invoices', { method: 'POST', body }),
  payInvoice: (id) => request(`/api/invoices/${id}/pay`, { method: 'PATCH' }),
  deleteInvoice: (id) => request(`/api/invoices/${id}`, { method: 'DELETE' }),
  // Download URLs (server sends Content-Disposition: attachment).
  // Filters mirror the current search/status; export is never paginated.
  exportStudentsCsvUrl: (params) => `${SERVER_URL}/api/students/export.csv${query(params)}`,
  exportInvoicesCsvUrl: (params) => `${SERVER_URL}/api/invoices/export.csv${query(params)}`,
};
