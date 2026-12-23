# GIMS — College Management System

**One system for the whole college.**

GIMS is a MERN ERP dashboard built by [Zain Ul Abidin](https://zain-studio-omega.vercel.app) with React, Node.js, Express and MongoDB. Students, teachers, courses and classes, daily attendance and fee invoices live in one sandstone/navy/coral workspace — with search, filters, charts and full create/edit/delete flows.

> **Demo data:** the app ships with clearly-labelled sample records (fictional people, “Demo data” badge in the UI) so it runs demo-ready with zero setup. They are not real college data.

## Screenshots

![Desktop](docs/screenshots/desktop-main.png)

![Feature view](docs/screenshots/desktop-feature.png)

![Mobile](docs/screenshots/mobile-main.png)



## Features

- **Dashboard** — active students/teachers, courses and classes, attendance today, fees collected vs outstanding, overdue count
- **Students CRUD** — add, edit, delete; search by name/email/program/class; filter by status (active/inactive/graduated)
- **Teachers CRUD** — subjects, departments, on-leave status, search and filter
- **Courses & classes** — course code, teacher, class, room, schedule, credits and seat capacity with enrolment bars
- **Attendance** — mark present/absent/late per student for any date, save in one click, 7-day overview chart and daily summary
- **Fees** — invoices per student, mark paid, overdue detection, collection donut, paid/unpaid/overdue filters
- **Charts without a library** — hand-built CSS/SVG bars and donut
- **Validation everywhere** — client form checks mirrored by server-side validation with readable errors (duplicate emails, unknown teacher, already-paid invoice, …)
- **Premium responsive UI** — sandstone/navy/coral architectural design, accessible labels, loading/empty/error states, mobile slide-in menu
- **Runs anywhere** — in-memory store with demo seed for zero-setup demos; set `MONGODB_URI` to persist everything in MongoDB through the same repository interface

## Stack

| Layer | Tech |
| --- | --- |
| Client | React 18, Vite, hand-written CSS design system |
| Server | Node.js, Express, Mongoose (optional persistence) |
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
│       └── styles/          # sandstone/navy/coral design system
├── server/                  # Node + Express backend
│   ├── src/
│   │   ├── config/          # environment config
│   │   ├── routes/          # REST API under /api
│   │   ├── services/        # CollegeService business logic (transport-agnostic)
│   │   ├── store/           # repository layer: memoryStore + mongoStore + demo seed
│   │   ├── middleware/      # 404 + error handling
│   │   └── utils/           # validation helpers
│   └── tests/               # unit + API integration tests
└── docs/                    # architecture and deployment notes
```

The server separates transport (REST routes), business logic (`CollegeService`) and persistence (repository interface with in-memory and MongoDB implementations), so storage can change without touching college logic. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### API overview

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Health + store mode |
| `GET /api/dashboard` | Stats, attendance overview, enrolment, recent invoices, courses |
| `GET/POST /api/students`, `PUT/DELETE /api/students/:id` | Students CRUD (`?q=`, `?status=`) |
| `GET/POST /api/teachers`, `PUT/DELETE /api/teachers/:id` | Teachers CRUD (`?q=`, `?status=`) |
| `GET/POST /api/courses`, `PUT/DELETE /api/courses/:id` | Courses/classes CRUD (`?q=`) |
| `GET /api/attendance?date=YYYY-MM-DD`, `POST /api/attendance` | Day sheet + mark attendance |
| `GET /api/attendance/overview` | Last 7 recorded days summarised |
| `GET/POST /api/invoices`, `PATCH /api/invoices/:id/pay`, `DELETE /api/invoices/:id` | Fees (`?q=`, `?status=paid\|unpaid\|overdue`) |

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

Open http://localhost:5174 — the dashboard loads with demo data. Add a student, mark attendance, create an invoice and mark it paid to see every flow. In-memory mode resets to the demo seed on server restart.

Optional environment files: copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env` to change ports/origins or enable MongoDB persistence.

## Environment variables

Server (`server/.env`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4001` | HTTP port |
| `CLIENT_ORIGIN` | `http://localhost:5174` | Allowed CORS origin(s), comma-separated |
| `MONGODB_URI` | _(empty)_ | Set to persist data in MongoDB; empty = in-memory demo mode |

Client (`client/.env`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_SERVER_URL` | `http://localhost:4001` | Deployed server URL in production |

## Tests and build

```bash
npm test        # server unit + API integration tests
npm run check   # server syntax checks
npm run build   # production client build
```

## Deployment

Deployed as a single Vercel service: the React client build is served statically and the Express API runs as a serverless function (`api/index.js`) on the same origin, so the browser calls `/api` directly. Without `MONGODB_URI` it runs in seeded demo mode — demo data re-seeds on cold starts and changes may reset between invocations; set `MONGODB_URI` in Vercel project settings to persist. A split client/server deployment is also documented in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Author

Built by **Zain Ul Abidin** — Full-Stack / MERN Stack Developer.
Portfolio: https://zain-studio-omega.vercel.app

## Screenshots

Desktop and mobile screenshots and a demo video are showcased with this project on the portfolio: https://zain-studio-omega.vercel.app/projects

