# GIMS — College Management System

**One system for the whole college.**

GIMS is a MERN ERP dashboard built by [Zain Ul Abidin](https://zain-studio-omega.vercel.app) with React, Node.js, Express and MongoDB. Students, teachers, courses and classes, daily attendance and fee invoices live in one ivory/plum/brass workspace — with search, filters, charts and full create/edit/delete flows.

> **Demo data:** the app ships with clearly-labelled sample records (fictional people, “Demo data” badge in the UI) so it runs demo-ready with zero setup. They are not real college data, so do not put real student or payment records in it.

## Sign-in and roles

Every data API requires sign-in; the only public endpoints are `GET /api/health` and `POST /api/auth/login`. There is **no public registration**. Passwords are bcrypt-hashed (bcryptjs) and the session is a signed JWT in an httpOnly cookie (`SameSite=Lax`, `Secure` in production, 12 hours); login is rate-limited to 10 attempts per 15 minutes per IP.

Labelled demo accounts (shown on the login screen, tap to fill):

| Role | Email | Password | Access |
| --- | --- | --- | --- |
| Admin | `admin@gims.demo` | `demo-admin-123` | Full CRUD, deletes, CSV export |
| Teacher | `teacher@gims.demo` | `demo-teacher-123` | Read everything + mark attendance; no deletes, fee writes or CSV export |
| Student | `student@gims.demo` | `demo-student-123` | Read-only demo view; no writes or CSV export |

These are public demo credentials: override them via the `DEMO_*` environment variables (or disable seeding with `SEED_DEMO_ACCOUNTS=false`) before any real deployment, and set `JWT_SECRET` in production. Honest demo limitations: accounts live in memory only and are re-seeded on restart/cold start (even when college data persists in MongoDB), and the demo student account is not linked to a student record, so student reads show the labelled demo data rather than one student's own record — a production build must store users in the database and scope student reads before real data is used.

<!-- Screenshots: add after production deploy (dashboard, students, attendance, fees, mobile view). -->

## Features

- **Role-based auth** — login gate with admin/teacher/student demo accounts, httpOnly JWT session cookie, per-role API authorization and write-UI gating (see “Sign-in and roles”)
- **Dashboard** — active students/teachers, courses and classes, attendance today, fees collected vs outstanding, overdue count
- **Students CRUD** — add, edit, delete; search by name/email/program/class; filter by status (active/inactive/graduated)
- **Teachers CRUD** — subjects, departments, on-leave status, search and filter
- **Courses & classes** — course code, teacher, class, room, schedule, credits and seat capacity with enrolment bars
- **Attendance** — mark present/absent/late per student for any date, save in one click, 7-day overview chart and daily summary
- **Fees** — invoices per student, mark paid, overdue detection, collection donut, paid/unpaid/overdue filters
- **CSV export** — download students or fee invoices as CSV from their views (or `GET /api/students/export.csv` / `GET /api/invoices/export.csv`); export honours the current search/status filter, is never paginated, and every row carries a `data_notice` column labelling it demo/sample data
- **Pagination** — Students and Fees lists page 8 at a time in the UI; every list API accepts opt-in `?page=&pageSize=` (max 100) and then returns `{ data, pagination }` instead of the plain array
- **Charts without a library** — hand-built CSS/SVG bars and donut
- **Validation everywhere** — client form checks mirrored by server-side validation with readable errors (duplicate emails, unknown teacher, already-paid invoice, …)
- **Premium responsive UI** — "Ivory Atelier" ivory/plum/brass arched design: CSS 3D pointer tilt on login/stat/course cards, arch parallax on the login screen, brass-shine micro-interactions, accessible labels, skip-to-content link, visible keyboard focus, reduced-motion support (tilt/parallax fully disabled), loading/empty/error states, mobile slide-in menu
- **SEO/social meta** — description, Open Graph/Twitter cards with dashboard preview image, theme colour, favicon and JSON-LD (no canonical/og:url until a production host is fixed)
- **Runs anywhere** — in-memory store with demo seed for zero-setup demos; set `MONGODB_URI` to persist everything in MongoDB through the same repository interface

## Stack

| Layer | Tech |
| --- | --- |
| Client | React 18, Vite, hand-written CSS design system |
| Server | Node.js, Express, Mongoose (optional persistence), bcryptjs + jsonwebtoken (auth) |
| Tests | Node built-in test runner (`node:test`) — service unit tests + HTTP integration tests |

## Architecture

```
gims/
├── client/                  # React + Vite frontend
│   └── src/
│       ├── components/      # Sidebar, StatCard, Charts, EntityForm, SearchBar, States
│       ├── views/           # Dashboard, Students, Teachers, Courses, Attendance, Fees
│       ├── hooks/           # useResource — loading/error/reload for API data
│       ├── lib/             # api client, formatting helpers
│       └── styles/          # ivory/plum/brass design system
├── server/                  # Node + Express backend
│   ├── src/
│   │   ├── config/          # environment config
│   │   ├── routes/          # REST API under /api + auth routes (login/logout/me)
│   │   ├── services/        # CollegeService business logic + AuthService (demo accounts, bcrypt)
│   │   ├── store/           # repository layer: memoryStore + mongoStore + demo seed
│   │   ├── middleware/      # session/role gates, security headers + rate limits, 404 + errors
│   │   └── utils/           # validation helpers
│   └── tests/               # unit + API integration tests
└── docs/                    # architecture and deployment notes
```

The server separates transport (REST routes), business logic (`CollegeService`) and persistence (repository interface with in-memory and MongoDB implementations), so storage can change without touching college logic. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### API overview

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Health + store mode (public) |
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Session (login is public + rate-limited; no registration endpoint) |
| `GET /api/dashboard` | Stats, attendance overview, enrolment, recent invoices, courses |
| `GET/POST /api/students`, `PUT/DELETE /api/students/:id` | Students CRUD (`?q=`, `?status=`, opt-in `?page=&pageSize=`) |
| `GET /api/students/export.csv` | Students CSV download (`?q=`, `?status=`; demo-labelled rows) |
| `GET/POST /api/teachers`, `PUT/DELETE /api/teachers/:id` | Teachers CRUD (`?q=`, `?status=`, opt-in pagination) |
| `GET/POST /api/courses`, `PUT/DELETE /api/courses/:id` | Courses/classes CRUD (`?q=`, opt-in pagination) |
| `GET /api/attendance?date=YYYY-MM-DD`, `POST /api/attendance` | Day sheet + mark attendance |
| `GET /api/attendance/overview` | Last 7 recorded days summarised |
| `GET/POST /api/invoices`, `PATCH /api/invoices/:id/pay`, `DELETE /api/invoices/:id` | Fees (`?q=`, `?status=paid\|unpaid\|overdue`, opt-in pagination) |
| `GET /api/invoices/export.csv` | Fee invoices CSV download (`?q=`, `?status=`; demo-labelled rows) |

## Local setup

Requirements: Node.js 20+.

```bash
# 1. Install everything
npm run install:all

# 2. Terminal A — start the server (http://localhost:4001)
npm run dev:server

# 3. Terminal B — start the client (http://localhost:5174)
npm run dev:client
```

Open http://localhost:5174 — sign in with a demo account (admin for every flow). Add a student, mark attendance, create an invoice and mark it paid to see every flow; sign in as teacher/student to see the restricted views. In-memory mode resets to the demo seed on server restart.

Optional environment files: copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env` to change ports/origins or enable MongoDB persistence.

## Environment variables

Server (`server/.env`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4001` | HTTP port |
| `CLIENT_ORIGIN` | `http://localhost:5174` | Allowed CORS origin(s), comma-separated |
| `MONGODB_URI` | _(empty)_ | Set to persist data in MongoDB; empty = in-memory demo mode |
| `JWT_SECRET` | _(ephemeral fallback + warning)_ | Session-cookie signing secret — **required in production** (incl. Vercel settings), else logins die on restart/cold start |
| `SEED_DEMO_ACCOUNTS` | `true` | Seed the labelled demo accounts; `false` disables sign-in until real user storage exists |
| `DEMO_ADMIN_EMAIL` / `DEMO_ADMIN_PASSWORD` | `admin@gims.demo` / `demo-admin-123` | Demo admin credentials — override before real deployment |
| `DEMO_TEACHER_EMAIL` / `DEMO_TEACHER_PASSWORD` | `teacher@gims.demo` / `demo-teacher-123` | Demo teacher credentials |
| `DEMO_STUDENT_EMAIL` / `DEMO_STUDENT_PASSWORD` | `student@gims.demo` / `demo-student-123` | Demo student credentials |

Client (`client/.env`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_SERVER_URL` | `http://localhost:4001` | Deployed server URL in production |

## Tests and build

```bash
npm test        # server unit + API integration tests (incl. auth roles, CSV export + pagination)
npm run check   # server syntax checks
npm run build   # production client build
```

## Deployment

Deployed as a single Vercel service: the React client build is served statically and the Express API runs as a serverless function (`api/index.js`) on the same origin, so the browser calls `/api` directly. Without `MONGODB_URI` it runs in seeded demo mode — demo data re-seeds on cold starts and changes may reset between invocations; set `MONGODB_URI` in Vercel project settings to persist, and set `JWT_SECRET` there too so login sessions survive cold starts. A split client/server deployment is also documented in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Author

Built by **Zain Ul Abidin** — Full-Stack / MERN Stack Developer.
Portfolio: https://zain-studio-omega.vercel.app

## Screenshots

Desktop and mobile screenshots and a demo video are showcased with this project on the portfolio: https://zain-studio-omega.vercel.app/projects

