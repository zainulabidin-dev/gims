import test from "node:test";
import assert from "node:assert/strict";
import { securityHeaders, writeRateLimit } from "../src/middleware/security.js";

test("securityHeaders sets protective headers", () => {
  const headers = {};
  securityHeaders({}, { setHeader: (k, v) => { headers[k] = v; } }, () => {});
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["X-Frame-Options"], "DENY");
});

test("writeRateLimit allows reads and limits writes with 429", () => {
  const mw = writeRateLimit({ max: 2 });
  let passed = 0;
  const req = (method) => ({ method, ip: "127.0.0.1" });
  const res = () => ({ statusCode: 200, status(c) { this.statusCode = c; return this; }, json() { return this; } });
  mw(req("GET"), res(), () => passed++);
  mw(req("POST"), res(), () => passed++);
  mw(req("POST"), res(), () => passed++);
  const blocked = res();
  mw(req("POST"), blocked, () => passed++);
  assert.equal(passed, 3);
  assert.equal(blocked.statusCode, 429);
});
