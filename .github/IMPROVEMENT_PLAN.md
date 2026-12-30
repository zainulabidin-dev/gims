# Improvement Plan & Architecture

## Working rules
- Preserve existing functionality, data, environment settings and deployment configuration.
- Refactor incrementally; do not reset, seed over, delete, or rename existing records.
- Keep secrets in environment variables; never commit credentials.
- Use feature-oriented modules and validate each change with lint/build/tests where available.
- Treat external APIs as integrations requiring valid credentials; clearly label demo/fallback behavior.
- Responsive QA targets: 320, 360, 375, 390, 414, 768, 820, 1024, 1280, 1440, 1920 CSS px.
- Check keyboard access, reduced motion, empty/loading/error/success states, long content and horizontal overflow.
- Preserve project-specific visual identity; avoid one generic AI-template look.

## Target structure (adapt to actual stack)
```
client/src/
  components/       # shared UI primitives
  views/             # page-level views
  features/          # domain feature modules
  hooks/             # reusable hooks
  lib/               # client utilities/API client
  styles/            # tokens, global styles, responsive rules
server/src/
  config/            # environment, DB, integrations
  middleware/        # auth, validation, errors, permissions
  models/            # persistence schemas
  routes/            # API route registration
  services/          # business logic and integrations
  store/             # repositories and persistence adapters
  utils/             # shared server helpers
server/tests/         # unit, integration and API tests
api/                 # API contracts/examples
docs/screenshots/     # verified desktop/mobile captures
.github/workflows/    # CI checks
```

For frontend-only or browser-only projects, do not invent a server. Add `features/`, `components/`, `hooks/`, `lib/`, `styles/`, tests and docs as appropriate. Move code in safe incremental steps and keep existing imports/behavior working.

## Project-specific improvement scope
### School management ERP
Student/teacher records, attendance, fees, timetable, exams, role permissions, printable reports; reorganize KPI cards and long mobile dashboard.

## Acceptance checklist
- [ ] Feature requirements mapped to existing screens/API and current behavior documented.
- [ ] Existing data and user workflows preserved.
- [ ] Architecture refactored into cohesive modules; no empty placeholder folders counted as implementation.
- [ ] Client-requested features implemented or clearly marked as requiring external credentials/provider.
- [ ] Design system and responsive layout refined for this product's own identity.
- [ ] Loading, empty, error, success, validation and permission states covered.
- [ ] Persistence verified with restart/reload and existing records retained.
- [ ] Build, tests, accessibility and responsive QA run; limitations documented.
- [ ] Screenshots and README updated only after app is actually verified.
