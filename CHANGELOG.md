# Changelog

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
