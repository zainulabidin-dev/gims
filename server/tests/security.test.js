import test from 'node:test';
import assert from 'node:assert/strict';
import { csrfOriginCheck, securityHeaders, writeRateLimit } from '../src/middleware/security.js';

test('securityHeaders sets protective headers', () => {
  const headers = {};
  securityHeaders(
    {},
    {
      setHeader: (k, v) => {
        headers[k] = v;
      },
    },
    () => {},
  );
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['X-Frame-Options'], 'DENY');
});

test('writeRateLimit allows reads and limits writes with 429', () => {
  const mw = writeRateLimit({ max: 2 });
  let passed = 0;
  const req = (method) => ({ method, ip: '127.0.0.1' });
  const res = () => ({
    statusCode: 200,
    status(c) {
      this.statusCode = c;
      return this;
    },
    json() {
      return this;
    },
  });
  mw(req('GET'), res(), () => passed++);
  mw(req('POST'), res(), () => passed++);
  mw(req('POST'), res(), () => passed++);
  const blocked = res();
  mw(req('POST'), blocked, () => passed++);
  assert.equal(passed, 3);
  assert.equal(blocked.statusCode, 429);
});

test('csrfOriginCheck blocks cross-site cookie writes, allows same-site/allowlisted', () => {
  const mw = csrfOriginCheck({
    clientOrigins: ['http://localhost:5174'],
    hasSessionCookie: (req) => Boolean(req.headers.cookie),
  });
  const run = (req) => {
    let passed = false;
    const res = {
      statusCode: 200,
      status(c) {
        this.statusCode = c;
        return this;
      },
      json() {
        return this;
      },
    };
    mw(req, res, () => {
      passed = true;
    });
    return { passed, statusCode: res.statusCode };
  };
  const cookie = { cookie: 'gims_session=abc' };
  // Cross-site origin + session cookie on a write: blocked.
  assert.deepEqual(
    run({ method: 'POST', headers: { ...cookie, origin: 'https://evil.example', host: 'gims.example' } }),
    { passed: false, statusCode: 403 },
  );
  // Same host origin: allowed. Allowlisted dev origin: allowed.
  assert.equal(
    run({ method: 'POST', headers: { ...cookie, origin: 'https://gims.example', host: 'gims.example' } }).passed,
    true,
  );
  assert.equal(
    run({ method: 'POST', headers: { ...cookie, origin: 'http://localhost:5174', host: '127.0.0.1:4001' } }).passed,
    true,
  );
  // No Origin (curl/tests), no cookie (login), and reads pass through.
  assert.equal(run({ method: 'POST', headers: { ...cookie, host: 'gims.example' } }).passed, true);
  assert.equal(run({ method: 'POST', headers: { origin: 'https://evil.example', host: 'gims.example' } }).passed, true);
  assert.equal(
    run({ method: 'GET', headers: { ...cookie, origin: 'https://evil.example', host: 'gims.example' } }).passed,
    true,
  );
});
