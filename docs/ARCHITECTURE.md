# GIMS architecture

## Overview

GIMS is a college management system (MERN): a React + Vite client and an
Express server sharing one origin in production (Vercel rewrites `/api/*`
to the serverless function in `api/index.js`, which runs the same Express
app as the local server).

Client routes (React Router, lazy-loaded, shareable detail links, 404):
`/login`, `/dashboard`, `/students`, `/students/:id`, `/teachers`,
`/teachers/:id`, `/courses`, `/courses/:id`, `/classes`, `/attendance`,
`/fees`, `/fees/:id`, `/timetable`, `/results`, `/reports`, `/settings`.
List search/filter/sort/page state lives in the URL.

## Server layers

1. **Transport** — `server/src/routes/{api,auth}.js`: thin REST handlers,
   auth/role middleware, security headers, CSRF origin check, rate limits.
2. **Business logic** — `CollegeService` and `AuthService`
   (`server/src/services/`): validation, role scoping on every method,
   fee reconciliation, timetable conflict detection, result calculation,
   audit logging, CSV/PDF report generation. No Express imports.
3. **Persistence** — one repository interface with two implementations:
   MongoDB via real Mongoose domain models when `MONGODB_URI` is set, and a
   labelled in-memory demo store otherwise. See `DATABASE.md`.

## Domain

Users (admin/teacher/student, linked to teacher/student records), students,
teachers, classes, courses, enrolments (capacity + duplicate checks),
attendance (bulk marking, correction audit), fee invoices + payment ledger
(part payments, balances, computed overdue), timetable entries (teacher/
room/class conflict detection), assessments + results (server-calculated
grades, draft/publish), audit logs.

## Design

Calm institutional dashboard in the brief colours `#F7F5F0 / #1F1633 /
#4C1D95 / #B45309`, Source Serif 4 headings + Source Sans 3 body
(self-hosted), Lucide icons, sidebar/icon-rail/mobile drawer + bottom nav,
strong tables that become cards on phones. See `DESIGN_SYSTEM.md`.

## Demo honesty

Seed records are fictional and labelled demo in the UI, PDFs and CSVs.
Without `MONGODB_URI` + `JWT_SECRET` in the deployment environment the
hosted app is a demo: data resets on cold start and `/api/health` says
`persistence: "memory-demo"`. Fee payments are offline receipt records —
there is no payment gateway.
