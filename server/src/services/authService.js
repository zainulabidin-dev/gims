import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  HttpError,
  badRequest,
  conflict,
  forbidden,
  notFound,
  optionalString,
  requireEmail,
  requireEnum,
  requireString,
} from '../utils/validation.js';
import { applyListQuery } from '../utils/query.js';
import { MemoryStore } from '../store/memoryStore.js';
import { writeAudit } from './audit.js';

// Authentication + user management.
// - Users are persisted in the store (MongoDB when configured, otherwise
//   the labelled in-memory demo store) with bcrypt password hashes.
// - Demo accounts are seeded by the store only when SEED_DEMO_ACCOUNTS is
//   enabled, linked to teacher tch-1 / student std-1; the first real admin
//   can be created from ADMIN_EMAIL + ADMIN_INITIAL_PASSWORD env.
// - There is deliberately NO public registration: admins create accounts.
// - Admins manage users, but nobody can promote, demote or deactivate
//   themselves, and the last active admin cannot be removed from admin.
export const ROLES = ['admin', 'teacher', 'student'];
export const USER_STATUSES = ['active', 'inactive'];
const BCRYPT_ROUNDS = 10;

// Compared against when the email is unknown, so login timing does not
// reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('gims-dummy-password', BCRYPT_ROUNDS);

export function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}

function requirePassword(value, field = 'Password') {
  return requireString(value, field, { min: 8, max: 200 });
}

export class AuthService {
  constructor(store = new MemoryStore()) {
    this.store = store;
  }

  async getById(id) {
    if (!id) return null;
    return this.store.get('users', id);
  }

  async getByEmail(email) {
    const needle = String(email || '')
      .trim()
      .toLowerCase();
    const users = await this.store.list('users', { email: needle });
    return users[0] || null;
  }

  async login(input) {
    const email = requireEmail(input?.email);
    const password = requireString(input?.password, 'Password', { min: 1, max: 200 });
    const user = await this.getByEmail(email);
    const matches = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
    if (!user || !matches || user.status !== 'active') {
      throw new HttpError(401, 'Invalid email or password.');
    }
    return publicUser(user);
  }

  /** Own profile: name/phone only — role and links are admin-managed. */
  async updateProfile(actor, input = {}) {
    const patch = { updatedAt: new Date().toISOString() };
    if (input.name !== undefined) patch.name = requireString(input.name, 'Name');
    if (input.phone !== undefined) patch.phone = optionalString(input.phone, 'Phone', { max: 30 });
    if (Object.keys(patch).length === 1) throw badRequest('Provide a name or phone to update.');
    const updated = await this.store.update('users', actor.id, patch);
    if (!updated) throw notFound('User not found.');
    await writeAudit(this.store, actor, 'user.profile', 'users', actor.id, `${actor.email} updated their profile.`);
    return publicUser(updated);
  }

  async changePassword(actor, input = {}) {
    const current = requireString(input.currentPassword, 'Current password', { min: 1, max: 200 });
    const next = requirePassword(input.newPassword, 'New password');
    const user = await this.getById(actor.id);
    if (!user) throw notFound('User not found.');
    const matches = await bcrypt.compare(current, user.passwordHash);
    if (!matches) throw new HttpError(401, 'Current password is incorrect.');
    if (current === next) throw badRequest('New password must be different from the current password.');
    const updated = await this.store.update('users', actor.id, {
      passwordHash: await bcrypt.hash(next, BCRYPT_ROUNDS),
      updatedAt: new Date().toISOString(),
    });
    await writeAudit(this.store, actor, 'user.password', 'users', actor.id, `${actor.email} changed their password.`);
    return publicUser(updated);
  }

  // ---------- admin user management ----------
  #assertAdmin(actor) {
    if (actor?.role !== 'admin') throw forbidden('This action requires the admin role.');
  }

  async #validateLinks(role, studentId, teacherId) {
    let student = null;
    let teacher = null;
    if (studentId) {
      student = await this.store.get('students', studentId);
      if (!student) throw notFound('Student not found.');
    }
    if (teacherId) {
      teacher = await this.store.get('teachers', teacherId);
      if (!teacher) throw notFound('Teacher not found.');
    }
    if (role === 'student' && !studentId) {
      throw badRequest('A student account must be linked to a student record (studentId).');
    }
    if (role === 'teacher' && !teacherId) {
      throw badRequest('A teacher account must be linked to a teacher record (teacherId).');
    }
    return { student, teacher };
  }

  async listUsers(actor, opts = {}) {
    this.#assertAdmin(actor);
    const users = (await this.store.list('users')).map(publicUser);
    return applyListQuery(users, opts, {
      searchFields: ['name', 'email', 'role'],
      filters: { role: 'role', status: 'status' },
      sortAllowlist: ['name', 'email', 'role', 'createdAt'],
      defaultSort: 'name',
    });
  }

  async createUser(actor, input = {}) {
    this.#assertAdmin(actor);
    const name = requireString(input.name, 'Name');
    const email = requireEmail(input.email);
    const password = requirePassword(input.password);
    const role = requireEnum(input.role, 'Role', ROLES);
    const status = input.status === undefined ? 'active' : requireEnum(input.status, 'Status', USER_STATUSES);
    const studentId = input.studentId || null;
    const teacherId = input.teacherId || null;
    await this.#validateLinks(role, studentId, teacherId);
    if (await this.getByEmail(email)) throw conflict('A user with this email already exists.');
    const timestamp = new Date().toISOString();
    const user = await this.store.create('users', {
      id: randomUUID(),
      name,
      email,
      passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      role,
      studentId: role === 'student' ? studentId : null,
      teacherId: role === 'teacher' ? teacherId : null,
      status,
      phone: optionalString(input.phone, 'Phone', { max: 30 }),
      demo: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    await writeAudit(this.store, actor, 'user.create', 'users', user.id, `Created ${role} account ${email}.`);
    return publicUser(user);
  }

  async updateUser(actor, id, input = {}) {
    this.#assertAdmin(actor);
    const target = await this.getById(id);
    if (!target) throw notFound('User not found.');
    const patch = { updatedAt: new Date().toISOString() };
    if (input.name !== undefined) patch.name = requireString(input.name, 'Name');
    if (input.phone !== undefined) patch.phone = optionalString(input.phone, 'Phone', { max: 30 });
    if (input.email !== undefined) {
      patch.email = requireEmail(input.email);
      const existing = await this.getByEmail(patch.email);
      if (existing && existing.id !== id) throw conflict('A user with this email already exists.');
    }
    const nextRole = input.role === undefined ? target.role : requireEnum(input.role, 'Role', ROLES);
    const nextStatus = input.status === undefined ? target.status : requireEnum(input.status, 'Status', USER_STATUSES);

    // No self-promotion, self-demotion or self-deactivation.
    if (actor.id === id && nextRole !== target.role) {
      throw forbidden('You cannot change your own role.');
    }
    if (actor.id === id && nextStatus !== target.status) {
      throw forbidden('You cannot change your own account status.');
    }
    // The college must always keep at least one active admin.
    if (target.role === 'admin' && target.status === 'active' && (nextRole !== 'admin' || nextStatus !== 'active')) {
      const admins = (await this.store.list('users')).filter((u) => u.role === 'admin' && u.status === 'active');
      if (admins.length <= 1) throw conflict('Cannot remove the last active admin.');
    }

    const studentId = input.studentId !== undefined ? input.studentId || null : target.studentId;
    const teacherId = input.teacherId !== undefined ? input.teacherId || null : target.teacherId;
    await this.#validateLinks(nextRole, studentId, teacherId);
    patch.role = nextRole;
    patch.status = nextStatus;
    patch.studentId = nextRole === 'student' ? studentId : null;
    patch.teacherId = nextRole === 'teacher' ? teacherId : null;

    const updated = await this.store.update('users', id, patch);
    const changes = [];
    if (nextRole !== target.role) changes.push(`role ${target.role} -> ${nextRole}`);
    if (nextStatus !== target.status) changes.push(`status ${target.status} -> ${nextStatus}`);
    await writeAudit(
      this.store,
      actor,
      changes.length ? 'user.role' : 'user.update',
      'users',
      id,
      `Updated user ${target.email}${changes.length ? ` (${changes.join(', ')})` : ''}.`,
    );
    return publicUser(updated);
  }

  async resetPassword(actor, id, input = {}) {
    this.#assertAdmin(actor);
    const target = await this.getById(id);
    if (!target) throw notFound('User not found.');
    const password = requirePassword(input.password, 'New password');
    await this.store.update('users', id, {
      passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      updatedAt: new Date().toISOString(),
    });
    await writeAudit(this.store, actor, 'user.reset-password', 'users', id, `Reset password for ${target.email}.`);
    return { ok: true, id };
  }
}
