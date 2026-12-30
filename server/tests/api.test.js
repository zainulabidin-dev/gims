import assert from 'node:assert/strict';
import test, { before, after } from 'node:test';
import { MemoryStore } from '../src/store/memoryStore.js';
import { CollegeService } from '../src/services/collegeService.js';
import { createApp } from '../src/app.js';

let server;
let base;
let cookie;

before(async () => {
  const app = createApp(new CollegeService(new MemoryStore()), { mode: 'memory' });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  // Data APIs require sign-in; these flows run as the demo admin.
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ email: 'admin@gims.demo', password: 'demo-admin-123' }),
  });
  cookie = (login.headers.get('set-cookie') || '').split(';')[0];
});

after(() => server.close());

const call = async (path, options = {}) => {
  const res = await fetch(`${base}${path}`, {
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};

test('health and dashboard endpoints', async () => {
  const health = await call('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);
  const dash = await call('/api/dashboard');
  assert.equal(dash.status, 200);
  assert.ok(dash.body.stats.students > 0);
});

test('student create/list/delete over HTTP with validation errors', async () => {
  const created = await call('/api/students', {
    method: 'POST',
    body: { name: 'HTTP Student', email: 'http@example.com', program: 'BBA', classGroup: 'BBA-1A', year: 1 },
  });
  assert.equal(created.status, 201);
  const list = await call('/api/students?q=http@example.com');
  assert.equal(list.body.length, 1);
  const invalid = await call('/api/students', { method: 'POST', body: { name: 'X' } });
  assert.equal(invalid.status, 400);
  assert.match(invalid.body.error, /email|required/i);
  const removed = await call(`/api/students/${created.body.id}`, { method: 'DELETE' });
  assert.equal(removed.body.deleted, true);
});

test('attendance + invoice flow over HTTP, unknown route is 404', async () => {
  const attendance = await call('/api/attendance');
  assert.equal(attendance.status, 200);
  assert.ok(attendance.body.rows.length > 0);
  const overview = await call('/api/attendance/overview');
  assert.equal(overview.body.length, 5);
  const invoices = await call('/api/invoices?status=unpaid');
  // Stored base status is unpaid; past-due ones display computed "overdue".
  assert.ok(invoices.body.length > 0);
  assert.ok(invoices.body.every((i) => i.baseStatus === 'unpaid' && (i.status === 'unpaid' || i.status === 'overdue')));
  const overdue = await call('/api/fee-invoices?status=overdue');
  assert.ok(overdue.body.length > 0 && overdue.body.every((i) => i.status === 'overdue' && i.overdue));
  const missing = await call('/api/nope');
  assert.equal(missing.status, 404);
});
