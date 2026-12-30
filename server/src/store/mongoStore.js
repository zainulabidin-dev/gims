import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { COLLECTIONS, registerModels } from '../models/index.js';
import { buildSeed, buildSeedUsers } from './seed.js';
import {
  classFromGroup,
  legacyAttendance,
  legacyCourse,
  legacyInvoice,
  legacyStudent,
  legacyTeacher,
} from './migrate.js';

/**
 * MongoDB repository (enabled by MONGODB_URI). Same interface as
 * MemoryStore: list/get/create/insertMissing/update/remove/counts per
 * domain collection, backed by the real Mongoose models in
 * src/models/index.js (fields + indexes). Documents keep the app-level
 * string `id` as `_id`; Mongoose internals are stripped on read.
 *
 * Startup is non-destructive and idempotent:
 *  1. legacy collections (gims_students, gims_teachers, gims_courses,
 *     gims_invoices, gims_attendance, plain invoices) are imported into
 *     the domain collections insert-missing by id — legacy collections
 *     are never deleted or modified;
 *  2. existing domain records missing newer fields (rollNumber, classId,
 *     fee totals, ...) are enriched in place, values never overwritten;
 *  3. demo seed + demo/env-admin users are inserted only when missing
 *     (demo data only when SEED_DEMO_DATA is enabled).
 */
export class MongoStore {
  constructor(uri) {
    this.uri = uri;
    this.mode = 'mongodb';
    this.connection = null;
    this.models = {};
    this.demo = false;
  }

  async init() {
    this.connection = mongoose.createConnection(this.uri);
    await this.connection.asPromise();
    this.models = registerModels(this.connection);
    await Promise.all(Object.values(this.models).map((model) => model.ensureIndexes()));

    await this.#migrateLegacy();
    await this.#enrichExisting();
    if (config.seedDemoData) await this.#seedMissing(buildSeed());
    await this.#seedUsers();

    const [demoStudents, demoUsers] = await Promise.all([
      this.models.students.countDocuments({ demo: true }),
      this.models.users.countDocuments({ demo: true }),
    ]);
    this.demo = demoStudents > 0 || demoUsers > 0;
    return this;
  }

  async close() {
    if (this.connection) await this.connection.close();
    this.connection = null;
  }

  async #legacyDocs(collectionName) {
    try {
      const docs = await this.connection.db.collection(collectionName).find().toArray();
      return docs.map(({ _id, ...rest }) => ({ ...rest, id: rest.id || _id }));
    } catch {
      return [];
    }
  }

  async #migrateLegacy() {
    const [students, teachers, courses, attendance] = await Promise.all([
      this.#legacyDocs('gims_students'),
      this.#legacyDocs('gims_teachers'),
      this.#legacyDocs('gims_courses'),
      this.#legacyDocs('gims_attendance'),
    ]);
    const invoices = [...(await this.#legacyDocs('gims_invoices')), ...(await this.#legacyDocs('invoices'))];

    for (const [index, doc] of students.entries()) {
      await this.insertMissing('students', legacyStudent(doc, index));
      const cls = classFromGroup(doc.classGroup, doc);
      if (cls) await this.insertMissing('classes', cls);
    }
    for (const doc of teachers) await this.insertMissing('teachers', legacyTeacher(doc));
    for (const doc of courses) {
      await this.insertMissing('courses', legacyCourse(doc));
      const cls = classFromGroup(doc.classGroup, doc);
      if (cls) await this.insertMissing('classes', cls);
    }
    for (const doc of invoices) {
      const { invoice, payment } = legacyInvoice(doc);
      await this.insertMissing('feeInvoices', invoice);
      if (payment) await this.insertMissing('feePayments', payment);
    }
    for (const doc of attendance) await this.insertMissing('attendance', legacyAttendance(doc));
  }

  /** Fill newer fields on records that predate them; never overwrite values. */
  async #enrichExisting() {
    const students = await this.list('students');
    const usedRolls = new Set(students.map((s) => s.rollNumber).filter(Boolean));
    let sequence = 1001;
    for (const student of students) {
      const patch = {};
      if (!student.rollNumber) {
        while (usedRolls.has(`GIMS-${sequence}`)) sequence += 1;
        patch.rollNumber = `GIMS-${sequence}`;
        usedRolls.add(patch.rollNumber);
        sequence += 1;
      }
      if (!student.classId && student.classGroup) {
        patch.classId = `cls-${String(student.classGroup).toLowerCase()}`;
        const cls = classFromGroup(student.classGroup, student);
        if (cls) await this.insertMissing('classes', cls);
      }
      if (student.guardianName === undefined) patch.guardianName = '';
      if (student.guardianPhone === undefined) patch.guardianPhone = '';
      if (student.address === undefined) patch.address = '';
      if (Object.keys(patch).length) await this.update('students', student.id, patch);
    }

    for (const course of await this.list('courses')) {
      const patch = {};
      if (!course.classId && course.classGroup) {
        patch.classId = `cls-${String(course.classGroup).toLowerCase()}`;
        const cls = classFromGroup(course.classGroup, course);
        if (cls) await this.insertMissing('classes', cls);
      }
      if (!course.status) patch.status = 'active';
      if (Object.keys(patch).length) await this.update('courses', course.id, patch);
    }

    for (const invoice of await this.list('feeInvoices')) {
      if (invoice.total === undefined || invoice.balance === undefined) {
        const { invoice: converted, payment } = legacyInvoice(invoice);
        await this.update('feeInvoices', invoice.id, converted);
        if (payment) await this.insertMissing('feePayments', payment);
      }
    }
  }

  async #seedMissing(seed) {
    for (const name of COLLECTIONS) {
      for (const item of seed[name] || []) await this.insertMissing(name, item);
    }
  }

  async #seedUsers() {
    const existing = await this.list('users');
    const emails = new Set(existing.map((u) => u.email));
    for (const user of buildSeedUsers()) {
      if (!emails.has(user.email)) {
        await this.insertMissing('users', user);
        emails.add(user.email);
      }
    }
  }

  #clean(doc) {
    if (!doc) return null;
    const { _id, __v, ...rest } = doc.toObject ? doc.toObject() : doc;
    return { ...rest, id: rest.id || _id };
  }

  async list(collection, filter = {}) {
    const query = Object.fromEntries(Object.entries(filter).filter(([, v]) => v !== undefined));
    const docs = await this.models[collection].find(query).lean();
    return docs.map((doc) => this.#clean(doc));
  }

  async get(collection, id) {
    return this.#clean(await this.models[collection].findById(id).lean());
  }

  async create(collection, item) {
    const doc = await this.models[collection].create({ ...item, _id: item.id });
    return this.#clean(doc);
  }

  /** Insert only when the id is absent (idempotent seeding/migration). */
  async insertMissing(collection, item) {
    try {
      const result = await this.models[collection].updateOne(
        { _id: item.id },
        { $setOnInsert: { ...item, _id: item.id } },
        { upsert: true },
      );
      return result.upsertedCount > 0;
    } catch (err) {
      // A unique field (email/rollNumber/receipt) already held by a
      // different existing record wins; seeding must never crash startup
      // or overwrite that record.
      if (err?.code === 11000) return false;
      throw err;
    }
  }

  async update(collection, id, patch) {
    const doc = await this.models[collection].findByIdAndUpdate(id, { $set: { ...patch, id } }, { new: true }).lean();
    return this.#clean(doc);
  }

  async remove(collection, id) {
    const result = await this.models[collection].findByIdAndDelete(id);
    return Boolean(result);
  }

  async counts() {
    const out = {};
    await Promise.all(
      COLLECTIONS.map(async (name) => {
        out[name] = await this.models[name].countDocuments();
      }),
    );
    return out;
  }
}
