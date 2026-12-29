import bcrypt from 'bcryptjs';
import { config } from '../config/env.js';
import { HttpError, requireEmail, requireString } from '../utils/validation.js';

// Authentication: bcrypt-hashed passwords (bcryptjs, pure JS — no native
// build step) and role-based access ("admin" / "teacher" / "student").
//
// Users live in memory ONLY, even when college data persists in MongoDB:
// the seeded demo accounts below are re-created (and re-hashed) on every
// start. That is a deliberate demo limitation, documented in the README —
// a production build moves users into the database alongside college data.
// There is deliberately NO public registration: accounts are the labelled
// demo accounts (overridable via env), nothing else.
//
// Demo account ids are deterministic (not random) so a session cookie
// issued before a serverless cold start still resolves to the same demo
// user afterwards, provided JWT_SECRET is set in the deployment.
const BCRYPT_ROUNDS = 10;

// Compared against when the email is unknown, so login timing does not
// reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('gims-dummy-password', BCRYPT_ROUNDS);

export function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}

export class AuthService {
  constructor({ seedDemoAccounts = config.seedDemoAccounts } = {}) {
    this.users = new Map(); // id -> user record (passwordHash, never plaintext)
    this.byEmail = new Map(); // lowercased email -> id
    if (seedDemoAccounts) this.#seedDemoAccounts();
  }

  // Labelled demo accounts so each role can be explored without setup.
  // Credentials are overridable via DEMO_ADMIN_* / DEMO_TEACHER_* /
  // DEMO_STUDENT_* env vars and seeding can be disabled with
  // SEED_DEMO_ACCOUNTS=false (which leaves no way to sign in until real
  // user storage exists — see README).
  #seedDemoAccounts() {
    this.#insert({
      id: 'demo-admin',
      name: 'Demo Admin',
      email: config.demoAdminEmail,
      password: config.demoAdminPassword,
      role: 'admin',
      demo: true,
    });
    this.#insert({
      id: 'demo-teacher',
      name: 'Demo Teacher',
      email: config.demoTeacherEmail,
      password: config.demoTeacherPassword,
      role: 'teacher',
      demo: true,
    });
    this.#insert({
      id: 'demo-student',
      name: 'Demo Student',
      email: config.demoStudentEmail,
      password: config.demoStudentPassword,
      role: 'student',
      demo: true,
    });
  }

  #insert({ id, name, email, password, role, demo = false }) {
    const timestamp = new Date().toISOString();
    const user = {
      id,
      name,
      email: email.trim().toLowerCase(),
      passwordHash: bcrypt.hashSync(password, BCRYPT_ROUNDS),
      role,
      demo,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.users.set(user.id, user);
    this.byEmail.set(user.email, user.id);
    return user;
  }

  getById(id) {
    return this.users.get(id) || null;
  }

  getByEmail(email) {
    const id = this.byEmail.get(String(email || '').trim().toLowerCase());
    return id ? this.users.get(id) : null;
  }

  async login(input) {
    const email = requireEmail(input?.email);
    const password = requireString(input?.password, 'Password', { min: 1, max: 200 });
    const user = this.getByEmail(email);
    const matches = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
    if (!user || !matches) {
      throw new HttpError(401, 'Invalid email or password.');
    }
    return publicUser(user);
  }
}
