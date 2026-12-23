import { buildSeed, COLLECTIONS } from './seed.js';

/**
 * In-memory repository. Implements the same interface as the MongoDB
 * repository so the app runs demo-ready with zero database setup.
 * Seeded with clearly-labelled DEMO data; resets when the server restarts.
 */
export class MemoryStore {
  constructor(seed = buildSeed()) {
    this.data = {};
    for (const name of COLLECTIONS) {
      this.data[name] = new Map((seed[name] || []).map((item) => [item.id, { ...item }]));
    }
  }

  async init() {
    return this;
  }

  async list(collection) {
    return [...this.data[collection].values()].map((item) => ({ ...item }));
  }

  async get(collection, id) {
    const item = this.data[collection].get(id);
    return item ? { ...item } : null;
  }

  async create(collection, item) {
    this.data[collection].set(item.id, { ...item });
    return { ...item };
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
}
