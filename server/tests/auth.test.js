import assert from 'node:assert/strict';
import test, { before, after } from 'node:test';
import { MemoryStore } from '../src/store/memoryStore.js';
import { CollegeService } from '../src/services/collegeService.js';
import { createApp } from '../src/app.js';

let server;
let base;
const cookies = {};

before(async () => {
  const app = createApp(new CollegeService(new MemoryStore()), { mode: 'memory' });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

async function call(path, { cookie, ...options } = {}) {
  const res = await fetch(`${base}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body, headers: res.headers };
}

async function login(email, password) {
  const res = await call('/api/auth/login', { method: 'POST', body: { email, password } });
  const setCookie = res.headers.get('set-cookie') || '';
  return { ...res, setCookie, cookie: setCookie.split(';')[0] };
}

test('public surface is health + login only; data APIs are 401 anonymously', async () => {
  assert.equal((await call('/api/health')).status, 200);
  for (const path of [
    '/api/dashboard',
    '/api/students',
    '/api/teachers',
    '/api/courses',
    '/api/attendance',
    '/api/invoices',
    '/api/students/export.csv',
    '/api/auth/me',
  ]) {
    assert.equal((await call(path)).status, 401, `${path} should require sign-in`);
  }
  const write = await call('/api/students', {
    method: 'POST',
    body: { name: 'Anon Student', email: 'anon@example.com', program: 'BBA', classGroup: 'BBA-1A', year: 1 },
  });
  assert.equal(write.status, 401);
  // No public registration endpoint.
  const register = await call('/api/auth/register', {
    method: 'POST',
    body: { name: 'New User', email: 'new@example.com', password: 'demo-new-123' },
  });
  assert.equal(register.status, 404);
});

test('wrong password and unknown email both fail with the same 401', async () => {
  const wrong = await login('admin@gims.demo', 'not-the-password');
  assert.equal(wrong.status, 401);
  const unknown = await login('nobody@gims.demo', 'demo-admin-123');
  assert.equal(unknown.status, 401);
  assert.equal(wrong.body.error, unknown.body.error);
});

test('each demo role logs in with an httpOnly session cookie', async () => {
  const accounts = [
    ['admin', 'admin@gims.demo', 'demo-admin-123'],
    ['teacher', 'teacher@gims.demo', 'demo-teacher-123'],
    ['student', 'student@gims.demo', 'demo-student-123'],
  ];
  for (const [role, email, password] of accounts) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `${role} login`);
    assert.equal(res.body.user.role, role);
    assert.equal(res.body.user.email, email);
    assert.equal(res.body.user.demo, true);
    assert.equal(res.body.user.passwordHash, undefined);
    assert.match(res.setCookie, /^gims_session=/);
    assert.match(res.setCookie, /HttpOnly/i);
    assert.match(res.setCookie, /SameSite=Lax/i);
    cookies[role] = res.cookie;
    const me = await call('/api/auth/me', { cookie: res.cookie });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.role, role);
  }
});

test('student is read-only: reads pass, every write/export is 403', async () => {
  const cookie = cookies.student;
  assert.equal((await call('/api/dashboard', { cookie })).status, 200);
  assert.equal((await call('/api/students', { cookie })).status, 200);
  assert.equal((await call('/api/courses', { cookie })).status, 200);
  const attempts = [
    [
      'POST',
      '/api/students',
      { name: 'Stu Dent', email: 'stu@example.com', program: 'BBA', classGroup: 'BBA-1A', year: 1 },
    ],
    ['POST', '/api/attendance', { records: [] }],
    ['POST', '/api/invoices', {}],
    ['DELETE', '/api/students/whatever'],
    ['DELETE', '/api/invoices/whatever'],
    ['PATCH', '/api/invoices/whatever/pay'],
    ['GET', '/api/students/export.csv'],
    ['GET', '/api/invoices/export.csv'],
  ];
  for (const [method, path, body] of attempts) {
    const res = await call(path, { cookie, method, body });
    assert.equal(res.status, 403, `student ${method} ${path}`);
  }
});

test('teacher reads and marks attendance, but cannot delete or write fees/records', async () => {
  const cookie = cookies.teacher;
  assert.equal((await call('/api/students', { cookie })).status, 200);
  // Teachers have no fee access at all.
  assert.equal((await call('/api/invoices', { cookie })).status, 403);
  assert.equal((await call('/api/fee-invoices', { cookie })).status, 403);

  const day = await call('/api/attendance', { cookie });
  assert.equal(day.status, 200);
  const marked = await call('/api/attendance', {
    cookie,
    method: 'POST',
    body: {
      date: day.body.date,
      records: day.body.rows.map((row) => ({ studentId: row.studentId, status: 'present' })),
    },
  });
  assert.equal(marked.status, 200);

  const forbidden = [
    ['DELETE', '/api/students/whatever'],
    ['DELETE', '/api/teachers/whatever'],
    ['DELETE', '/api/courses/whatever'],
    ['DELETE', '/api/invoices/whatever'],
    [
      'POST',
      '/api/students',
      { name: 'Tea Cher', email: 'tea@example.com', program: 'BBA', classGroup: 'BBA-1A', year: 1 },
    ],
    ['POST', '/api/invoices', {}],
    ['PATCH', '/api/invoices/whatever/pay'],
    ['GET', '/api/students/export.csv'],
    ['GET', '/api/invoices/export.csv'],
  ];
  for (const [method, path, body] of forbidden) {
    const res = await call(path, { cookie, method, body });
    assert.equal(res.status, 403, `teacher ${method} ${path}`);
  }
});

test('admin has full CRUD, delete and CSV export', async () => {
  const cookie = cookies.admin;
  const created = await call('/api/students', {
    cookie,
    method: 'POST',
    body: { name: 'Admin Made', email: 'admin-made@example.com', program: 'BBA', classGroup: 'BBA-1A', year: 1 },
  });
  assert.equal(created.status, 201);

  const exported = await call('/api/students/export.csv', { cookie });
  assert.equal(exported.status, 200);
  assert.match(exported.headers.get('content-type'), /text\/csv/);

  const removed = await call(`/api/students/${created.body.id}`, { cookie, method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.deleted, true);
});

test('logout clears the session cookie', async () => {
  const res = await call('/api/auth/logout', { cookie: cookies.student, method: 'POST' });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('set-cookie') || '', /^gims_session=;/);
});

test('login is rate-limited after 10 attempts per IP', async () => {
  // Fresh app instance so the limiter starts empty.
  const app = createApp(new CollegeService(new MemoryStore()), { mode: 'memory' });
  const srv = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  try {
    const url = `http://127.0.0.1:${srv.address().port}/api/auth/login`;
    let last;
    for (let i = 0; i < 11; i += 1) {
      last = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@gims.demo', password: 'wrong-password' }),
      });
      await last.text();
    }
    assert.equal(last.status, 429);
  } finally {
    srv.close();
  }
});
