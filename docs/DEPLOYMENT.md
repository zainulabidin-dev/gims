# Deploying GIMS

## Single-service Vercel (current production setup)

The whole app deploys as one Vercel project from the repository root:

- `vercel.json` installs root + client dependencies, builds the client
  (`client/dist`), rewrites `/api/*` to the serverless function in
  `api/index.js`, and falls back to `index.html` for client routes.
- `api/index.js` exports the same Express app as the local server; the
  client calls `/api` on the same origin in production builds.
- Optional env var: `MONGODB_URI` for persistent data. Without it the
  seeded in-memory demo store is used — demo data re-seeds on cold starts
  and changes may reset between invocations. This is demo mode, clearly
  labelled in the UI.

Verify after deploy: open `/api/health` on the deployment URL and load the
homepage; the main data view should populate from the API.


## Recommended: Vercel client + Render/Railway server

### 1. Server (Render or Railway)

- Root directory: `server`
- Build command: `npm install`
- Start command: `npm start`
- Environment variables:
  - `CLIENT_ORIGIN` = your Vercel client URL (e.g. `https://gims.vercel.app`)
  - `MONGODB_URI` = MongoDB Atlas connection string (recommended so records persist; omit for in-memory demo)
  - `PORT` is provided by the host automatically.

Verify after deploy: open `https://<server-host>/api/health` — it should return `{"ok":true,...}`.

### 2. Client (Vercel)

- Root directory: `client`
- Framework preset: Vite
- Build command: `npm run build`, output directory: `dist`
- Environment variable:
  - `VITE_SERVER_URL` = your deployed server URL (e.g. `https://gims-server.onrender.com`)

Redeploy the client after setting `VITE_SERVER_URL` (Vite bakes env vars at build time).

### 3. Smoke test

1. Open the client URL; the dashboard should load demo stats with the “Demo data” badge.
2. Add a student, search for them, edit their class, then delete them.
3. Mark today's attendance and save; confirm the overview bar updates.
4. Create an invoice, filter by Unpaid, mark it paid; confirm the fee donut moves.
5. Refresh; confirm data persists (persistent only with `MONGODB_URI` set).

## Single-service option

Serve the built client from the Express server: run `npm run build` in `client/`, copy `client/dist` into a `public/` folder the server serves statically, and set `CLIENT_ORIGIN` to the same origin. This keeps one deployment but couples client releases to server restarts; the split deployment above is preferred for the portfolio demo.
