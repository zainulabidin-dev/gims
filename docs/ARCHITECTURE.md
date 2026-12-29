# GIMS architecture

## Overview

GIMS is a two-part college ERP dashboard:

- **Client** (React + Vite) owns presentation: six views (Dashboard, Students, Teachers, Courses & Classes, Attendance, Fees) built from shared components (`Sidebar`, `StatCard`, `Charts`, `EntityForm`, `SearchBar`, `States`) and one data hook, `useResource`, which standardises loading/error/reload behaviour.
- **Server** (Express) owns the college data and every rule: validation, duplicate checks, attendance summaries, overdue detection and dashboard aggregation.

## Server layers

1. **Transport** — REST (`src/routes/api.js`): `/api/health`, `/api/dashboard`, CRUD for `/api/students`, `/api/teachers`, `/api/courses`, `/api/invoices` (plus `PATCH /api/invoices/:id/pay`), and `/api/attendance` + `/api/attendance/overview`. Routes are thin: parse, delegate, respond.
2. **Business logic** — `CollegeService` (`src/services/collegeService.js`) validates input, enforces unique emails, resolves course teachers and invoice students, upserts attendance marks, computes present percentages and fee totals. It has no Express imports, so it is unit-testable in isolation.
3. **Persistence** — a repository interface (`list`, `get`, `create`, `update`, `remove` per collection: students, teachers, courses, invoices, attendance) with two implementations:
   - `MemoryStore`: zero-setup demo mode seeded from `src/store/seed.js`; data resets on restart.
   - `MongoStore`: Mongoose collections (`gims_*`), enabled by `MONGODB_URI`; an empty database is seeded with the same demo data on first run.

## Data model

- **Student** — name, email (unique), phone, program, classGroup, year, status (`active`/`inactive`/`graduated`), enrolledAt.
- **Teacher** — name, email (unique), subject, department, phone, status (`active`/`on-leave`/`inactive`).
- **Course** — code, title, teacherId, classGroup, room, schedule, credits, capacity. API responses add `teacherName` and `enrolled` (active students in the class).
- **Attendance record** — studentId, date, status (`present`/`absent`/`late`); one record per student per day, marking upserts.
- **Invoice** — studentId, title, amount (PKR), status (`paid`/`unpaid`), dueDate, issuedAt, paidAt. API responses add `studentName`, `classGroup` and a computed `overdue` flag.

## Client state

Each view fetches through `lib/api.js` via `useResource(loader, deps)`; search text and status filters are dependencies, so lists re-query the server (search/filter happen server-side). Mutations call the API, show a notice, then `reload()`. Forms are schema-driven (`EntityForm`) with client checks that mirror server validation; server errors render inline in the form.

## Design

Sandstone/navy/coral architectural system: stone-grid background, navy sidebar, coral accents, arched brand mark, avatar and course-card tops, serif display type, uppercase eyebrows, visible focus states, `prefers-reduced-motion` support, and a slide-in sidebar on mobile. Charts are hand-built CSS/SVG (attendance bars, fee donut, enrolment bars) — no chart dependency.

## Demo data and known limits

- Seed records in `src/store/seed.js` are fictional and labelled “(Demo)” / “Demo data” in the UI; dates are generated relative to today so attendance and overdue states always demonstrate correctly.
- Authentication (v1.2.0): bcryptjs-hashed labelled demo accounts (admin/teacher/student, env-overridable, no public registration) with a signed JWT in an httpOnly cookie; every data API requires sign-in and enforces per-role permissions (admin full CRUD + CSV, teacher read + attendance, student read-only). Accounts are in-memory only and re-seed on restart; the demo student is not linked to a student record, so student reads are labelled demo data — production must persist users and scope student reads, and set `JWT_SECRET`.
- In-memory mode loses changes on restart; set `MONGODB_URI` for persistence.
- Fees are invoice tracking only — no payment gateway; “Mark paid” records an offline payment.
