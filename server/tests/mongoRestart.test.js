import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

/**
 * Real MongoDB restart persistence test.
 *
 * Spawns a real `mongod` (MONGOD_BIN or PATH) on a temporary dbPath and
 * the real GIMS server against it, creates/updates a student, fee payment,
 * attendance record and result over HTTP, then restarts BOTH mongod (same
 * dbPath) and the server and verifies every record survived.
 *
 * When no mongod binary exists in the environment the test SKIPS with the
 * exact blocker — persistence is never faked. Run explicitly with:
 *   npm run test:mongo        (optionally MONGOD_BIN=/path/to/mongod)
 */

const mongodBin = process.env.MONGOD_BIN || 'mongod';
const mongodAvailable = spawnSync(mongodBin, ['--version'], { encoding: 'utf8' }).status === 0;

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function waitFor(check, label, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      if (await check()) return;
    } catch (err) {
      lastError = err;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 250);
    });
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ''}`);
}

function startMongod(dbPath, port) {
  const child = spawn(mongodBin, ['--dbpath', dbPath, '--port', String(port), '--bind_ip', '127.0.0.1', '--quiet'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', () => {});
  child.stderr.on('data', () => {});
  return child;
}

function startServer(port, mongoUri) {
  const child = spawn(process.execPath, ['src/index.js'], {
    cwd: new URL('..', import.meta.url).pathname,
    env: {
      ...process.env,
      PORT: String(port),
      MONGODB_URI: mongoUri,
      JWT_SECRET: 'mongo-restart-test-secret',
      SEED_DEMO_ACCOUNTS: 'true',
      SEED_DEMO_DATA: 'true',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => process.stderr.write(`[gims-server] ${chunk}`));
  child.stderr.on('data', (chunk) => process.stderr.write(`[gims-server] ${chunk}`));
  return child;
}

async function stop(child) {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    new Promise((resolve) => {
      setTimeout(resolve, 10000);
    }).then(() => child.kill('SIGKILL')),
  ]);
}

test(
  'MongoDB persistence survives mongod + server restart (same dbPath)',
  {
    skip: mongodAvailable
      ? false
      : `mongod binary not available (looked for "${mongodBin}"); set MONGOD_BIN to run this test`,
    timeout: 180000,
  },
  async () => {
    const dbPath = mkdtempSync(join(tmpdir(), 'gims-mongo-'));
    const mongoPort = await freePort();
    let serverPort = await freePort();
    while (serverPort === mongoPort) serverPort = await freePort();
    const mongoUri = `mongodb://127.0.0.1:${mongoPort}/gims_restart_test`;
    const base = `http://127.0.0.1:${serverPort}`;
    let mongod;
    let server;
    let cookie;

    const api = async (path, options = {}) => {
      const res = await fetch(`${base}${path}`, {
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        ...options,
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
      const body = await res.json().catch(() => ({}));
      return { status: res.status, body, headers: res.headers };
    };
    const login = async () => {
      const res = await api('/api/auth/login', {
        method: 'POST',
        body: { email: 'admin@gims.demo', password: 'demo-admin-123' },
      });
      assert.equal(res.status, 200, 'demo admin login');
      cookie = (res.headers.get('set-cookie') || '').split(';')[0];
    };
    const boot = async () => {
      mongod = startMongod(dbPath, mongoPort);
      // Wait until mongod accepts TCP before starting the server, so the
      // server's first MongoDB connection does not race mongod startup.
      await waitFor(
        () =>
          new Promise((resolve) => {
            const socket = net.connect(mongoPort, '127.0.0.1');
            socket.once('connect', () => {
              socket.destroy();
              resolve(true);
            });
            socket.once('error', () => resolve(false));
          }),
        'mongod TCP',
        60000,
      );
      server = startServer(serverPort, mongoUri);
      await waitFor(
        async () => {
          const res = await fetch(`${base}/api/health`);
          if (!res.ok) return false;
          const health = await res.json();
          return health.store === 'mongodb' && health.persistence === 'mongodb';
        },
        'GIMS server on MongoDB',
        90000,
      );
      await login();
    };

    try {
      await boot();

      // Create + update a student.
      const student = await api('/api/students', {
        method: 'POST',
        body: {
          name: 'Restart Persistence Student',
          email: 'restart.student@example.com',
          program: 'BS Computer Science',
          classGroup: 'CS-3A',
          year: 3,
          rollNumber: 'GIMS-RESTART-1',
        },
      });
      assert.equal(student.status, 201);
      const studentId = student.body.id;
      const updated = await api(`/api/students/${studentId}`, {
        method: 'PUT',
        body: { phone: '0300-5555555' },
      });
      assert.equal(updated.body.phone, '0300-5555555');

      // Fee invoice + part payment.
      const invoice = await api('/api/fee-invoices', {
        method: 'POST',
        body: { studentId, title: 'Restart fee', subtotal: 8000, dueDate: '2999-01-01' },
      });
      assert.equal(invoice.status, 201);
      const payment = await api(`/api/fee-invoices/${invoice.body.id}/payments`, {
        method: 'POST',
        body: { amount: 3000, method: 'bank', reference: 'RESTART-TXN' },
      });
      assert.equal(payment.status, 201);
      assert.equal(payment.body.invoice.balance, 5000);

      // Attendance.
      const attendance = await api('/api/attendance', {
        method: 'POST',
        body: { date: '2026-03-02', records: [{ studentId, status: 'late', note: 'Restart check' }] },
      });
      assert.equal(attendance.status, 200);

      // Assessment + result + publish.
      const assessment = await api('/api/assessments', {
        method: 'POST',
        body: { courseId: 'crs-1', title: 'Restart Quiz', totalMarks: 20, passingMarks: 8, date: '2026-03-02' },
      });
      assert.equal(assessment.status, 201);
      const bulk = await api('/api/results/bulk', {
        method: 'POST',
        body: { assessmentId: assessment.body.id, records: [{ studentId: 'std-1', marksObtained: 18 }] },
      });
      assert.equal(bulk.status, 200);
      assert.equal((await api(`/api/assessments/${assessment.body.id}/publish`, { method: 'POST' })).status, 200);

      // Restart BOTH processes; mongod reuses the same dbPath.
      await stop(server);
      await stop(mongod);
      server = undefined;
      mongod = undefined;
      cookie = undefined;
      await boot();

      const studentAfter = await api(`/api/students/${studentId}`);
      assert.equal(studentAfter.status, 200);
      assert.equal(studentAfter.body.name, 'Restart Persistence Student');
      assert.equal(studentAfter.body.phone, '0300-5555555');
      assert.equal(studentAfter.body.rollNumber, 'GIMS-RESTART-1');

      const invoiceAfter = await api(`/api/fee-invoices/${invoice.body.id}`);
      assert.equal(invoiceAfter.body.paidAmount, 3000);
      assert.equal(invoiceAfter.body.balance, 5000);
      assert.equal(invoiceAfter.body.status, 'partial');
      assert.equal(invoiceAfter.body.payments.length, 1);
      assert.equal(invoiceAfter.body.payments[0].reference, 'RESTART-TXN');

      const attendanceAfter = await api('/api/attendance?date=2026-03-02&studentId=' + studentId);
      assert.equal(attendanceAfter.body.rows[0].status, 'late');
      assert.equal(attendanceAfter.body.rows[0].note, 'Restart check');

      const resultsAfter = await api(`/api/results?assessmentId=${assessment.body.id}`);
      assert.equal(resultsAfter.body.length, 1);
      assert.equal(resultsAfter.body[0].marksObtained, 18);
      assert.equal(resultsAfter.body[0].assessmentStatus, 'published');

      // Seed did not duplicate or overwrite on the second boot.
      const students = await api('/api/students?page=1&pageSize=100');
      assert.equal(students.body.pagination.total, 13); // 12 demo + 1 created
    } finally {
      await stop(server);
      await stop(mongod);
      rmSync(dbPath, { recursive: true, force: true });
    }
  },
);
