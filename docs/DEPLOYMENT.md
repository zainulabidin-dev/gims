# Deploying GIMS

## Current setup: single-service Vercel

- `vercel.json` installs root + client dependencies, builds the client to
  `client/dist`, rewrites `/api/*` to `api/index.js` (the same Express app
  as local), and falls back to `index.html` for client routes.
- Production URL: https://gims-bice.vercel.app

## Production persistence (required for real data)

The hosted demo runs on the in-memory store until these environment
variables are set in the Vercel project (Production), followed by a
redeploy. Values are entered by the account owner in Vercel only — never in
chat, code or GitHub:

1. Create a free MongoDB Atlas cluster + database user, allow network
   access, and copy the connection string.
2. Set `MONGODB_URI` to that connection string.
3. Set `JWT_SECRET` to a long random value
   (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
4. Set `ADMIN_EMAIL` + `ADMIN_INITIAL_PASSWORD` (+ optional `ADMIN_NAME`)
   for the first real admin, and `SEED_DEMO_DATA=false`,
   `SEED_DEMO_ACCOUNTS=false` so no demo records/accounts are seeded.
5. Redeploy, then verify `GET /api/health` reports `store: "mongodb"`,
   `persistence: "mongodb"`, `demo: false`. Sign in as the first admin,
   change the password in Settings, then remove `ADMIN_INITIAL_PASSWORD`.

Until then the deployment is a labelled demo: records reset on cold start
and demo accounts are public. Do not enter real student/payment data.

## Local

```bash
npm install && npm install --prefix server && npm install --prefix client
npm run dev:server   # API on :4001
npm run dev:client   # Vite client
npm run verify       # lint + format + tests + build
npm run test:e2e     # Playwright main flows
```

See `server/.env.example` for every variable.
