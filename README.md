# GIMS — College Management System

**Staff must find any student and fee record in seconds.** GIMS is a MERN
college management system by [Zain Ul Abidin](https://zain-studio-omega.vercel.app):
students, teachers, classes, courses and enrolments, attendance, fees with a
payment ledger, timetable with clash detection, assessments and results,
PDF reports, and admin / teacher / student portals with server-enforced
scoping.

Live demo: https://gims-bice.vercel.app

> **Demo data:** the hosted demo runs on clearly-labelled fictional records
> in an in-memory store (health reports `persistence: "memory-demo"`), so
> changes reset on cold start. It becomes a real persistent system when
> `MONGODB_URI` and `JWT_SECRET` are set in the deployment environment —
> see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Do not enter real student or
> payment data into the demo.

## Sign-in and roles

Every data API requires sign-in; the only public endpoints are
`GET /api/health` and `POST /api/auth/login`. There is **no public
registration** — admins create accounts. Passwords are bcrypt-hashed and the
session is a signed JWT in an httpOnly cookie; login is rate-limited.

Labelled demo accounts (tap to fill on the login screen):

| Role    | Email               | Password           | Access                                                              |
| ------- | ------------------- | ------------------ | ------------------------------------------------------------------- |
| Admin   | `admin@gims.demo`   | `demo-admin-123`   | Full management, users, audit log, all exports                      |
| Teacher | `teacher@gims.demo` | `demo-teacher-123` | Own assigned courses/classes/students, attendance, results; no fees |
| Student | `student@gims.demo` | `demo-student-123` | Own record, courses, attendance, fees, published results only       |

Scoping is enforced in the service layer on every request, not just hidden
in the UI. Demo accounts are linked to demo teacher/student records, persist
in the store, and can be disabled with `SEED_DEMO_ACCOUNTS=false`.

## Features

- **Dashboard** — role-scoped KPIs from real queries (students, teachers,
  courses, classes, attendance today, fees collected/outstanding, overdue),
  alerts, attendance trend, fee summary, upcoming classes, recent activity.
- **Global search** — Ctrl/Cmd+K finds a student, teacher, course or fee
  record in seconds, scoped to the caller.
- **Students / teachers / classes / courses** — CRUD, search by
  name/roll/email/phone/class, filters, sort, pagination, detail pages,
  enrolments with capacity and duplicate checks.
- **Attendance** — bulk marking by date/class/course, corrections recorded
  in the audit log, percentages, overview, CSV/PDF export.
- **Fees** — invoices with discount/fine, part payments with receipt
  numbers, balances and computed overdue status reconciled server-side,
  receipt and statement PDFs. Offline receipt records only — no payment
  gateway claim.
- **Timetable** — weekly views per role; teacher, room and class clashes are
  rejected with a readable 409.
- **Results** — assessments, marks entry, server-calculated percentage/
  grade/pass, draft/publish; students see published results only, with a
  result-card PDF.
- **Reports** — real PDF downloads (student profile, result card, fee
  receipt/statement, attendance summary, class list) and formula-guarded,
  demo-labelled CSV exports.
- **Design** — calm institutional dashboard in `#F7F5F0 / #1F1633 / #4C1D95
/ #B45309`, self-hosted Source Serif 4 + Source Sans 3, Lucide icons,
  sidebar/icon-rail/mobile drawer + bottom nav, tables that become cards on
  phones, loading/empty/error/success states, toasts, confirm dialogs,
  reduced-motion support.

## Stack

| Layer  | Tech                                                                 |
| ------ | -------------------------------------------------------------------- |
| Client | React 18, Vite, React Router, Lucide, hand-written CSS design system |
| Server | Node.js, Express, Mongoose domain models, bcryptjs + JWT cookie auth |
| Tests  | node:test unit/API, Playwright E2E, real-mongod restart test         |

## Docs

- [API](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) ·
  [Database](docs/DATABASE.md) · [Design system](docs/DESIGN_SYSTEM.md) ·
  [Security](docs/SECURITY.md) · [Testing](docs/TESTING.md) ·
  [Deployment](docs/DEPLOYMENT.md)

## Local setup

Requirements: Node.js 20+.

```bash
npm run install:all
npm run dev:server   # API http://localhost:4001
npm run dev:client   # client http://localhost:5174
```

Copy `server/.env.example` to `server/.env` to enable MongoDB persistence
(`MONGODB_URI`), set `JWT_SECRET`, seed a first admin
(`ADMIN_EMAIL`/`ADMIN_INITIAL_PASSWORD`), or turn demo seeding off
(`SEED_DEMO_DATA=false`, `SEED_DEMO_ACCOUNTS=false`).

## Tests and build

```bash
npm run verify    # lint + format check + server tests + client build
npm run test:e2e  # Playwright main flows
cd server && npm run test:mongo  # real mongod restart persistence
```

## Screenshots

![GIMS dashboard at 1440px](docs/screenshots/gims-1440.png)

![GIMS dashboard at 375px](docs/screenshots/gims-375.png)

## Author

Built by **Zain Ul Abidin** — Full-Stack / MERN Stack Developer.
Portfolio: https://zain-studio-omega.vercel.app
