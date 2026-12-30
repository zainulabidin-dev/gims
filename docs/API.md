# GIMS API

Base path `/api`. JSON everywhere except CSV/PDF downloads. Errors are
`{ "error": "message" }` with 400 validation, 401 signed out, 403 wrong
role/scope, 404 missing, 409 conflict (duplicate, capacity, timetable clash,
overpayment, referenced delete), 413 oversized body, 429 rate limited.

Public: `GET /api/health`, `POST /api/auth/login`. Everything else needs the
httpOnly `gims_session` cookie. There is no public registration.

## Auth and users

- `POST /api/auth/login` `{email, password}` → `{user}` + session cookie
- `POST /api/auth/logout`, `GET /api/auth/me`
- `PATCH /api/auth/profile` `{name, email}`
- `POST /api/auth/change-password` `{currentPassword, newPassword}`
- Admin only: `GET/POST /api/users`, `GET/PUT/DELETE /api/users/:id`,
  `POST /api/users/:id/reset-password`. Self-promotion, self-demotion and
  self-deactivation are rejected; the last admin cannot be removed.

## Dashboard and search

- `GET /api/dashboard` — role-scoped KPIs, attendance overview, fee summary
  (null for teachers), upcoming timetable, recent activity, alerts.
- `GET /api/search?q=` — `{students, teachers, courses, invoices}`, each item
  `{id, label, sublabel, href}`, scoped to the caller. Teachers get no invoices.

## Records

CRUD (`GET` list/detail, `POST`, `PUT`, `DELETE`) for `/api/students`,
`/api/teachers`, `/api/classes`, `/api/courses`, `/api/enrolments`,
`/api/fee-invoices`, `/api/timetable`, `/api/assessments`.
Legacy aliases: `/api/invoices` (list/create/detail/update/delete,
`PATCH /api/invoices/:id/pay`, payments, export).

Lists accept `q`, endpoint filters, allowlisted `sort` + `order=asc|desc`,
and opt-in `page`/`pageSize` (max 100) returning `{data, pagination}`;
without paging params a plain array is returned.

Scoping is enforced server-side: admin sees everything; a teacher sees only
their own record, assigned courses/classes/students, attendance, timetable
and results, and no fees; a student sees only their own record, enrolments,
courses, timetable, attendance, fees and published results.

## Attendance

- `GET /api/attendance?date=&classId=&courseId=&studentId=` — roster rows
  with saved status (null when unmarked) plus a summary.
- `POST /api/attendance` `{date, classId?, courseId?, records:[{studentId,
status, note?}]}` — bulk mark; changing a saved status writes an audit
  correction entry.
- `GET /api/attendance/overview?days=`, `GET /api/attendance/summary?studentId=`
- `GET /api/attendance/export.csv` (admin/teacher, scoped)

## Fees

Invoices carry `subtotal`, `discount`, `fine`, computed `total`, `paidAmount`,
`balance`, stored `baseStatus` and computed `status` (`overdue` when past due
with a balance). `POST /api/fee-invoices/:id/payments`
`{amount, method: cash|bank|card|online|other, paidAt?, reference?}` records a
part or full payment with a receipt number; overpayment and paying a void
invoice are 409. No payment gateway is involved — payments are recorded
offline receipts. `GET /api/fee-invoices/export.csv` is admin-only.

## Timetable and results

Timetable create/update rejects teacher, room and class overlaps on the same
day with 409 and a readable message. Assessments are draft until published;
`POST /api/results/bulk` `{assessmentId, records:[{studentId, marksObtained}]}`
(alias key `results` accepted) calculates percentage, grade and pass/fail on
the server. Students only ever see published results.
`POST /api/assessments/:id/publish` and `/unpublish` toggle visibility.

## Reports (real PDF bytes, demo-labelled when demo data)

- `GET /api/reports/students/:id/profile.pdf`
- `GET /api/reports/students/:id/result-card.pdf`
- `GET /api/reports/fee-invoices/:id/receipt.pdf`
- `GET /api/reports/students/:id/fee-statement.pdf`
- `GET /api/reports/attendance.pdf?date=&classId=&courseId=`
- `GET /api/reports/classes/:id/students.pdf`

CSV: `/api/students/export.csv` (admin), `/api/fee-invoices/export.csv`
(admin), `/api/attendance/export.csv`, `/api/results/export.csv`,
`/api/classes/:id/students.csv`. Cells are formula-injection guarded and a
`data_notice` column labels demo/sample data.

## Audit

`GET /api/audit-logs` (admin) lists create/update/delete/status/payment/
attendance-correction/result-publish/user changes with actor and summary.
