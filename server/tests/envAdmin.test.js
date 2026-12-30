import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import net from 'node:net';

/**
 * First-admin-from-env + demo switches, exercised against the real server
 * process (env is read at import time, so this cannot run in-process).
 * With SEED_DEMO_ACCOUNTS=false and SEED_DEMO_DATA=false the only account
 * is the env admin and the store starts empty and non-demo.
 */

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

test('ADMIN_EMAIL/ADMIN_INITIAL_PASSWORD creates first admin; demo switches off', { timeout: 60000 }, async () => {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['src/index.js'], {
    cwd: new URL('..', import.meta.url).pathname,
    env: {
      ...process.env,
      PORT: String(port),
      MONGODB_URI: '',
      JWT_SECRET: 'env-admin-test-secret',
      SEED_DEMO_ACCOUNTS: 'false',
      SEED_DEMO_DATA: 'false',
      ADMIN_NAME: 'Env Admin',
      ADMIN_EMAIL: 'principal@example.edu',
      ADMIN_INITIAL_PASSWORD: 'env-admin-pass-123',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    let health;
    for (let i = 0; i < 60; i += 1) {
      try {
        const res = await fetch(`${base}/api/health`);
        if (res.ok) {
          health = await res.json();
          break;
        }
      } catch {
        /* server not up yet */
      }
      await new Promise((resolve) => {
        setTimeout(resolve, 250);
      });
    }
    assert.ok(health, 'server started');
    assert.equal(health.demo, false);
    assert.equal(health.counts.students, 0);
    assert.equal(health.counts.users, 1); // env admin only, no demo accounts

    const demoLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@gims.demo', password: 'demo-admin-123' }),
    });
    assert.equal(demoLogin.status, 401);

    const login = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'principal@example.edu', password: 'env-admin-pass-123' }),
    });
    assert.equal(login.status, 200);
    const body = await login.json();
    assert.equal(body.user.role, 'admin');
    assert.equal(body.user.demo, false);
    assert.equal(body.user.name, 'Env Admin');
  } finally {
    child.kill('SIGTERM');
    await Promise.race([
      new Promise((resolve) => child.once('exit', resolve)),
      new Promise((resolve) => {
        setTimeout(resolve, 5000);
      }),
    ]);
  }
});
