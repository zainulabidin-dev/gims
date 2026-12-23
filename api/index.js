// Vercel serverless entry point. The same Express app used by the local
// server (server/src/index.js) runs here as a single function; the React
// client build is served as static files from the same deployment, so the
// browser talks to /api on the same origin.
//
// Without MONGODB_URI the app uses the seeded in-memory demo store:
// demo data re-seeds on every cold start and changes may reset between
// invocations. Set MONGODB_URI in Vercel project settings to persist.
import { config } from '../server/src/config/env.js';
import { createStore } from '../server/src/store/index.js';
import { CollegeService } from '../server/src/services/collegeService.js';
import { createApp } from '../server/src/app.js';

let appPromise;

function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const { store, mode } = await createStore({ mongoUri: config.mongoUri });
      return createApp(new CollegeService(store), {
        mode,
        clientOrigins: config.clientOrigins,
      });
    })();
  }
  return appPromise;
}

export default async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
}
