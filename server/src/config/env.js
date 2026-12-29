import 'dotenv/config';
import { randomBytes } from 'node:crypto';

const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

// JWT signing secret. Set JWT_SECRET in every real deployment (including
// Vercel project settings). Without it we fall back to a random per-process
// secret so the demo still runs, but sessions then die on restart (and
// between serverless cold starts) — the warning makes that impossible to
// miss in the logs.
let jwtSecret = process.env.JWT_SECRET || '';
if (!jwtSecret) {
  jwtSecret = randomBytes(32).toString('hex');
  console.warn(
    'GIMS: JWT_SECRET is not set — using an ephemeral per-process secret. ' +
      'Logins will not survive a restart. Set JWT_SECRET in production.',
  );
}

const envFlag = (value, fallback) => {
  if (value === undefined || value === '') return fallback;
  return !['0', 'false', 'no', 'off'].includes(String(value).trim().toLowerCase());
};

export const config = {
  port: Number(process.env.PORT || 4001),
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5174')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  mongoUri: process.env.MONGODB_URI || '',
  isProduction,
  jwtSecret,
  // Labelled demo accounts, seeded in-memory only (see
  // services/authService.js). Override the credentials — or turn seeding
  // off entirely — via env before any real deployment; the defaults are
  // public demo credentials. There is no public registration.
  seedDemoAccounts: envFlag(process.env.SEED_DEMO_ACCOUNTS, true),
  demoAdminEmail: process.env.DEMO_ADMIN_EMAIL || 'admin@gims.demo',
  demoAdminPassword: process.env.DEMO_ADMIN_PASSWORD || 'demo-admin-123',
  demoTeacherEmail: process.env.DEMO_TEACHER_EMAIL || 'teacher@gims.demo',
  demoTeacherPassword: process.env.DEMO_TEACHER_PASSWORD || 'demo-teacher-123',
  demoStudentEmail: process.env.DEMO_STUDENT_EMAIL || 'student@gims.demo',
  demoStudentPassword: process.env.DEMO_STUDENT_PASSWORD || 'demo-student-123',
};

// On Vercel the client is served from the same deployment; allow its
// production and preview origins for API calls.
for (const host of [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_URL]) {
  if (host) config.clientOrigins.push(`https://${host}`);
}
