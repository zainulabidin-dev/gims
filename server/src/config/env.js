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
  // Labelled demo accounts, persisted in the store (MongoDB when configured,
  // otherwise the in-memory demo store) with bcrypt hashes, linked to the
  // demo teacher tch-1 / student std-1 records. Override the credentials —
  // or turn seeding off entirely — via env before any real deployment; the
  // defaults are public demo credentials. There is no public registration.
  seedDemoAccounts: envFlag(process.env.SEED_DEMO_ACCOUNTS, true),
  demoAdminEmail: process.env.DEMO_ADMIN_EMAIL || 'admin@gims.demo',
  demoAdminPassword: process.env.DEMO_ADMIN_PASSWORD || 'demo-admin-123',
  demoTeacherEmail: process.env.DEMO_TEACHER_EMAIL || 'teacher@gims.demo',
  demoTeacherPassword: process.env.DEMO_TEACHER_PASSWORD || 'demo-teacher-123',
  demoStudentEmail: process.env.DEMO_STUDENT_EMAIL || 'student@gims.demo',
  demoStudentPassword: process.env.DEMO_STUDENT_PASSWORD || 'demo-student-123',
  // Fictional demo college records (students/teachers/courses/fees/...).
  // Seeding is idempotent and never overwrites existing records. Set
  // SEED_DEMO_DATA=false for a real deployment with an empty database.
  seedDemoData: envFlag(process.env.SEED_DEMO_DATA, true),
  // First real admin, created from env only when both values are set and no
  // user with that email exists yet. Never overwritten afterwards; change
  // the password in-app and remove the env values once created.
  adminName: process.env.ADMIN_NAME || 'Administrator',
  adminEmail: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminInitialPassword: process.env.ADMIN_INITIAL_PASSWORD || '',
};

// On Vercel the client is served from the same deployment; allow its
// production and preview origins for API calls.
for (const host of [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_URL]) {
  if (host) config.clientOrigins.push(`https://${host}`);
}
