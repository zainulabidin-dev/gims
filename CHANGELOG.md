# Changelog

## 2026-12-29 (Premium UI redesign — Ivory Atelier)
- Full visual redesign, function and auth preserved: warm ivory paper, deep plum ink, brass gold, sage; arched academic motif and serif display type evolved. New `client/src/hooks/useTilt.js` drives CSS 3D pointer tilt (`data-tilt` login card, stat cards, course cards) and `--px/--py` arch/gradient parallax with rAF-throttled passive listeners; disabled for `prefers-reduced-motion` and coarse pointers, and CSS reduced-motion block removes all transforms/animations. Micro-interactions: brass button shine, nav/avatar/donut 3D hover, modal 3D entrance, chart transitions. Responsive with `overflow-x: clip` and minmax grids (tables scroll inside their wrap); theme-color updated. No API, role or session changes.

## 2026-12-29 — v1.2.0 (role-based auth: admin / teacher / student)
- Authentication replicating the SlotDesk pattern: bcryptjs password hashes, signed JWT in an httpOnly `gims_session` cookie (SameSite=Lax, Secure in production, 12 h), login rate-limited to 10 attempts/15 min/IP (429), timing-safe unknown-email handling. New `server/src/services/authService.js`, `server/src/middleware/auth.js`, `server/src/routes/auth.js` (`POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`). No public registration (`/api/auth/register` is an explicit 404).
- Labelled demo accounts seeded in-memory only — `admin@gims.demo` / `demo-admin-123`, `teacher@gims.demo` / `demo-teacher-123`, `student@gims.demo` / `demo-student-123` — overridable via `DEMO_*` env vars, disable with `SEED_DEMO_ACCOUNTS=false`. `JWT_SECRET` env added (ephemeral per-process fallback with a loud warning; set it in production/Vercel or sessions die on cold start). Deterministic demo user ids so sessions survive cold starts when `JWT_SECRET` is set.
- Authorization on every data API (public surface is now only `GET /api/health` + login): admin = full CRUD + deletes + CSV export; teacher = read all + mark attendance (the only marks-type write), no deletes/fee writes/CSV; student = read-only labelled demo view, no writes/CSV (demo account is not linked to a student record, so reads are demo data, not scoped to one student — documented limitation). Anonymous = 401, wrong role = 403.
- Client: login screen/gate with tap-to-fill demo accounts, session check on load, role + account shown in topbar/sidebar, logout, write UI hidden per role (add/edit/delete/export/mark-paid admin-only; attendance marking admin/teacher, read-only note for students), expired session (401) returns to the login gate. API client sends `credentials: 'include'`; CORS now `credentials: true` with the same origin allow-list.
- Tests: new `server/tests/auth.test.js` (401 anonymous, register 404, wrong/unknown login, each role login + httpOnly cookie, student write/export 403, teacher attendance OK + delete/fee/export 403, admin CRUD/export OK, logout clears cookie, login rate limit 429); existing HTTP tests sign in as demo admin. 24/24 pass; client build + server syntax check pass. Version bumped to 1.2.0.

## 2026-12-29 — v1.1.0 (CSV export, pagination, SEO, accessibility)
- CSV export: `GET /api/students/export.csv` and `GET /api/invoices/export.csv` (honour `q`/`status` filters, never paginated, RFC 4180 quoting + spreadsheet formula-injection guard, every row labelled demo/sample data) with Export CSV buttons in the Students and Fees views.
- Pagination: opt-in `?page=&pageSize=` (max 100, validated) on students/teachers/courses/invoices list APIs returning `{ data, pagination }`; plain-array response unchanged without those params. Students/Fees UI pages 8 at a time with Previous/Next controls and page reset on search/filter change.
- SEO/OG: richer title/description, Open Graph + Twitter card meta, theme colour, favicon, JSON-LD, dashboard preview image (`client/public/og-image.png`). No canonical/og:url — no production host is fixed in this repo, so none was invented.
- Accessibility: skip-to-main-content link, `aria-expanded`/`aria-controls` on the mobile menu button, pagination landmarks/live summary, export button labels; reduced-motion now covers all transitions/animations (visible `:focus-visible` outline already existed).
- CI hardened with concurrency cancellation and a 10-minute timeout (workflow already ran install/test/check/build).
- New tests: `server/tests/exportPagination.test.js` (CSV escaping/injection guard, pagination envelope/validation, filtered demo-labelled exports, HTTP attachment headers). Version bumped to 1.1.0. Sample-data labels preserved; still no authentication. Not pushed/deployed in this change.

## 2026-12-29
- Security upgrade (Universal Master Instructions audit): API security headers, x-powered-by disabled, write-endpoint rate limiting (429), middleware tests.

## 2026-12-29 (Infra)
- Added MIT `LICENSE` and GitHub Actions CI (`.github/workflows/ci.yml`: install, test, check/build as applicable). Not pushed/deployed in this change.
