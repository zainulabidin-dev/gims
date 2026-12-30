# GIMS testing

```bash
npm run verify      # lint + format check + server tests + client build
npm test            # server unit/API tests (node:test)
npm run test:e2e    # Playwright main flows (Chromium)
cd server && npm run test:mongo   # real mongod restart persistence
```

- Server tests cover auth/roles/scoping (student own-only, teacher
  assigned-only + no fees), CRUD/search/sort/pagination, enrolment capacity,
  attendance bulk + correction audit, fee part-payments/balance/overpayment,
  timetable teacher/room/class conflicts, results calculation/publish
  visibility, global-search scoping, user self-promotion denial, CSV/PDF
  content and scoping, CSRF/body-limit/invalid-JSON, seed idempotence,
  legacy migration transforms, and env-admin boot with demo switches off.
- The MongoDB restart test spawns a real `mongod` (set `MONGOD_BIN` if it is
  not on PATH) and the real server, writes a student, fee payment,
  attendance record and published result over HTTP, restarts both with the
  same dbPath, and verifies everything survived with no seed duplication.
  It skips with the exact blocker when no mongod binary exists.
- Playwright E2E drives the real UI: admin login, create/search student,
  global search, fee invoice + part payment + receipt PDF bytes, attendance
  marking, timetable conflict rejection, assessment/marks/publish, teacher
  scope denial, student own-record-only denial, logout/login. Console, page
  and request errors are collected with an exact allowlist for the deliberate
  401 session check, 403 scope probes and 409 conflict probe.
- Responsive screenshots: `node scripts/capture-screenshots.js` against a
  running preview checks 360/375/430/768/1024/1280/1440/1920px for
  horizontal overflow and captures `docs/screenshots/gims-{375,768,1440}.png`.
