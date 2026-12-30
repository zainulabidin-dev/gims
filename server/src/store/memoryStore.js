import { config } from '../config/env.js';
import { COLLECTIONS } from '../models/index.js';
import { buildSeed, buildSeedUsers } from './seed.js';

/**
 * In-memory repository — the labelled DEMO fallback used when no
 * MONGODB_URI is configured. Implements the same interface as the MongoDB
 * repository; data resets when the server restarts and health/dashboard
 * report it as demo. Seed records are inserted only when missing, so
 * re-seeding never overwrites a record changed during the session.
 */
export class MemoryStore {
  constructor(seed = null) {
    this.mode = 'memory';
    this.data = {};
    for (const name of COLLECTIONS) this.data[name] = new Map();
    const initial = seed ?? (config.seedDemoData ? buildSeed() : {});
    for (const name of COLLECTIONS) {
      for (const item of initial[name] || []) {
        if (!this.data[name].has(item.id)) this.data[name].set(item.id, { ...item });
      }
    }
    // Demo/env-admin accounts live in the store like every other user.
    const emails = new Set([...this.data.users.values()].map((u) => u.email));
    for (const user of buildSeedUsers()) {
      if (!this.data.users.has(user.id) && !emails.has(user.email)) {
        this.data.users.set(user.id, { ...user });
        emails.add(user.email);
      }
    }
    this.demo =
      [...this.data.students.values()].some((s) => s.demo) ||
      [...this.data.users.values()].some((u) => u.demo) ||
      config.seedDemoData;
  }

  async init() {
    return this;
  }

  async close() {}

  async list(collection, filter = {}) {
    const entries = Object.entries(filter).filter(([, v]) => v !== undefined);
    return [...this.data[collection].values()]
      .filter((item) => entries.every(([k, v]) => item[k] === v))
      .map((item) => ({ ...item }));
  }

  async get(collection, id) {
    const item = this.data[collection].get(id);
    return item ? { ...item } : null;
  }

  async create(collection, item) {
    if (this.data[collection].has(item.id)) {
      const err = new Error(`Duplicate id ${item.id} in ${collection}.`);
      err.code = 11000;
      throw err;
    }
    this.data[collection].set(item.id, { ...item });
    return { ...item };
  }

  /** Insert only when the id is absent (idempotent seeding/migration). */
  async insertMissing(collection, item) {
    if (this.data[collection].has(item.id)) return false;
    this.data[collection].set(item.id, { ...item });
    return true;
  }

  async update(collection, id, patch) {
    const current = this.data[collection].get(id);
    if (!current) return null;
    const updated = { ...current, ...patch, id };
    this.data[collection].set(id, updated);
    return { ...updated };
  }

  async remove(collection, id) {
    return this.data[collection].delete(id);
  }

  async counts() {
    const out = {};
    for (const name of COLLECTIONS) out[name] = this.data[name].size;
    return out;
  }
}
