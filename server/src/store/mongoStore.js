import mongoose from 'mongoose';
import { buildSeed, COLLECTIONS } from './seed.js';

/**
 * MongoDB repository (enabled by MONGODB_URI). Same interface as
 * MemoryStore: list/get/create/update/remove per collection.
 * Documents keep the app-level string `id`; Mongoose internals are stripped.
 * On first run an empty database is seeded with the same labelled DEMO data.
 */
export class MongoStore {
  constructor(uri) {
    this.uri = uri;
    this.models = {};
  }

  async init() {
    await mongoose.connect(this.uri);
    const schema = new mongoose.Schema(
      { _id: { type: String } },
      { strict: false, versionKey: false },
    );
    for (const name of COLLECTIONS) {
      this.models[name] = mongoose.models[`gims_${name}`] || mongoose.model(`gims_${name}`, schema, `gims_${name}`);
    }
    const seed = buildSeed();
    for (const name of COLLECTIONS) {
      const count = await this.models[name].countDocuments();
      if (count === 0 && seed[name]?.length) {
        await this.models[name].insertMany(seed[name].map((item) => ({ ...item, _id: item.id })));
      }
    }
    return this;
  }

  #clean(doc) {
    if (!doc) return null;
    const { _id, ...rest } = doc.toObject ? doc.toObject() : doc;
    return { ...rest, id: rest.id || _id };
  }

  async list(collection) {
    const docs = await this.models[collection].find().lean();
    return docs.map((doc) => this.#clean(doc));
  }

  async get(collection, id) {
    return this.#clean(await this.models[collection].findById(id).lean());
  }

  async create(collection, item) {
    const doc = await this.models[collection].create({ ...item, _id: item.id });
    return this.#clean(doc);
  }

  async update(collection, id, patch) {
    const doc = await this.models[collection]
      .findByIdAndUpdate(id, { $set: { ...patch, id } }, { new: true })
      .lean();
    return this.#clean(doc);
  }

  async remove(collection, id) {
    const result = await this.models[collection].findByIdAndDelete(id);
    return Boolean(result);
  }
}
