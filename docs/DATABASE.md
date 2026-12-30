# GIMS database

Two repository implementations share one interface
(`list/get/create/insertMissing/update/remove/counts` per collection):

- **MongoDB** when `MONGODB_URI` is set — real Mongoose models in
  `server/src/models/index.js`, one collection per domain entity:
  `users`, `students`, `teachers`, `classes`, `courses`, `enrolments`,
  `attendance`, `feeInvoices`, `feePayments`, `timetableEntries`,
  `assessments`, `results`, `auditLogs`. The app-level string `id` is stored
  as `_id` and also as `id`, so both stores return identical records.
  Indexes cover unique email/roll number, class/course/teacher lookups,
  attendance by student/date/course, invoice status/due date, timetable
  day/teacher/room/class, and results by assessment/student.
- **In-memory demo** otherwise — seeded fictional records, clearly labelled,
  reset on restart/cold start. `/api/health` reports
  `persistence: "memory-demo"` in this mode and `"mongodb"` when persistent.

Startup against MongoDB is non-destructive and idempotent:

1. Legacy collections (`gims_students`, `gims_teachers`, `gims_courses`,
   `gims_invoices`, `gims_attendance`, plain `invoices`) are imported into
   the domain collections insert-missing by id. Legacy collections are never
   deleted or modified.
2. Existing records missing newer fields (roll number, class link, fee
   totals) are enriched in place; existing values are never overwritten.
3. Demo seed and demo/first-admin users are inserted only when missing.
   `SEED_DEMO_DATA=false` and `SEED_DEMO_ACCOUNTS=false` turn seeding off
   for a real deployment; the first admin comes from `ADMIN_EMAIL` +
   `ADMIN_INITIAL_PASSWORD` and is never overwritten afterwards.

Restart persistence is covered by `server/tests/mongoRestart.test.js`
(`npm run test:mongo` with a real `mongod`): student, fee payment,
attendance and published result created over HTTP survive restarting both
mongod (same dbPath) and the server, with no seed duplication.
