# GIMS design system

Calm institutional dashboard: sidebar on desktop, icon rail on tablet,
drawer + bottom navigation on mobile. Strong tables that become labelled
cards on small screens; KPI cards in a compact two-column grid on phones
(never a single wasteful column).

Tokens live at the top of `client/src/styles/index.css`:

| Token                   | Value     | Use                      |
| ----------------------- | --------- | ------------------------ |
| `--color-bg`            | `#F7F5F0` | page background          |
| `--color-ink` / sidebar | `#1F1633` | text, sidebar            |
| `--color-primary`       | `#4C1D95` | primary actions, accents |
| `--color-accent`        | `#B45309` | highlights, focus ring   |

Fonts are self-hosted via Fontsource: **Source Serif 4** for headings,
**Source Sans 3** for body (16px), tables 14px, labels at least 12px,
tabular numbers for money/counts. Icons are Lucide only. Motion is
150–400ms and disabled under `prefers-reduced-motion`. Interactive targets
are at least 44px, focus is visible, modals trap focus and close on Escape,
and every view has loading skeleton, empty, error and success (toast)
states. One small demo notice appears when demo data is active.
