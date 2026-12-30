import mongoose from 'mongoose';

/**
 * Domain models for GIMS.
 *
 * Every collection keeps the app-level string `id` as its Mongo `_id`, so
 * the Mongo repository and the in-memory demo repository expose identical
 * records. Schemas declare the real domain fields plus indexes; `strict:
 * false` preserves any extra legacy fields already stored on a document
 * instead of silently dropping them on write.
 *
 * Collection names are the domain names: users, students, teachers,
 * classes, courses, enrolments, attendance, feeInvoices, feePayments,
 * timetableEntries, assessments, results, auditLogs.
 */

const base = {
  _id: { type: String },
  id: { type: String, required: true },
  demo: { type: Boolean, default: false },
  createdAt: { type: String },
  updatedAt: { type: String },
};
const options = { strict: false, versionKey: false };

function define(fields, indexes = []) {
  const schema = new mongoose.Schema({ ...base, ...fields }, options);
  for (const [keys, opts] of indexes) schema.index(keys, opts || {});
  return schema;
}

const str = (extra = {}) => ({ type: String, default: '', ...extra });
const num = (extra = {}) => ({ type: Number, default: 0, ...extra });

export const COLLECTIONS = [
  'users',
  'students',
  'teachers',
  'classes',
  'courses',
  'enrolments',
  'attendance',
  'feeInvoices',
  'feePayments',
  'timetableEntries',
  'assessments',
  'results',
  'auditLogs',
];

export const SCHEMAS = {
  users: define(
    {
      name: str(),
      email: str(),
      passwordHash: str(),
      role: { type: String, enum: ['admin', 'teacher', 'student'], default: 'student' },
      studentId: { type: String, default: null },
      teacherId: { type: String, default: null },
      status: { type: String, enum: ['active', 'inactive'], default: 'active' },
      phone: str(),
    },
    [[{ email: 1 }, { unique: true }], [{ role: 1, status: 1 }]],
  ),

  students: define(
    {
      rollNumber: str(),
      name: str(),
      email: str(),
      phone: str(),
      program: str(),
      classId: { type: String, default: null },
      classGroup: str(),
      year: num({ default: 1 }),
      status: { type: String, enum: ['active', 'inactive', 'graduated'], default: 'active' },
      enrolledAt: str(),
      guardianName: str(),
      guardianPhone: str(),
      address: str(),
    },
    [
      [{ rollNumber: 1 }, { unique: true, sparse: true }],
      [{ email: 1 }, { unique: true, sparse: true }],
      [{ classId: 1, status: 1 }],
      [{ classGroup: 1 }],
      [{ name: 1 }],
    ],
  ),

  teachers: define(
    {
      name: str(),
      email: str(),
      subject: str(),
      department: str(),
      phone: str(),
      qualification: str(),
      status: { type: String, enum: ['active', 'on-leave', 'inactive'], default: 'active' },
    },
    [[{ email: 1 }, { unique: true, sparse: true }], [{ department: 1 }], [{ name: 1 }]],
  ),

  classes: define(
    {
      name: str(),
      program: str(),
      section: str(),
      year: num({ default: 1 }),
      room: str(),
      classTeacherId: { type: String, default: null },
      capacity: num({ default: 40 }),
      status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    },
    [[{ name: 1, section: 1, year: 1 }], [{ program: 1 }]],
  ),

  courses: define(
    {
      code: str(),
      title: str(),
      description: str(),
      teacherId: str(),
      classId: { type: String, default: null },
      classGroup: str(),
      room: str(),
      schedule: str(),
      credits: num({ default: 3 }),
      capacity: num({ default: 40 }),
      status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    },
    [[{ code: 1, classGroup: 1 }], [{ teacherId: 1 }], [{ classId: 1 }]],
  ),

  enrolments: define(
    {
      studentId: str(),
      courseId: str(),
      status: { type: String, enum: ['active', 'completed', 'dropped'], default: 'active' },
      enrolledAt: str(),
    },
    [[{ studentId: 1, courseId: 1, status: 1 }], [{ courseId: 1, status: 1 }], [{ studentId: 1, status: 1 }]],
  ),

  attendance: define(
    {
      studentId: str(),
      date: str(),
      courseId: { type: String, default: null },
      classId: { type: String, default: null },
      status: { type: String, enum: ['present', 'absent', 'late'], default: 'present' },
      note: str(),
      markedBy: str(),
    },
    [[{ studentId: 1, date: 1, courseId: 1 }], [{ date: 1, classId: 1 }], [{ date: 1, courseId: 1 }]],
  ),

  feeInvoices: define(
    {
      studentId: str(),
      title: str(),
      subtotal: num(),
      discount: num(),
      fine: num(),
      total: num(),
      paidAmount: num(),
      balance: num(),
      // Stored base status; "overdue" is computed from dueDate at read time.
      status: { type: String, enum: ['unpaid', 'partial', 'paid', 'void'], default: 'unpaid' },
      dueDate: str(),
      issuedAt: str(),
      paidAt: { type: String, default: null },
      notes: str(),
    },
    [[{ studentId: 1, status: 1 }], [{ status: 1, dueDate: 1 }]],
  ),

  feePayments: define(
    {
      invoiceId: str(),
      studentId: str(),
      amount: num(),
      method: { type: String, enum: ['cash', 'bank', 'card', 'online', 'other'], default: 'cash' },
      reference: str(),
      receiptNumber: str(),
      paidAt: str(),
      recordedBy: str(),
    },
    [[{ invoiceId: 1, paidAt: 1 }], [{ studentId: 1 }], [{ receiptNumber: 1 }, { unique: true, sparse: true }]],
  ),

  timetableEntries: define(
    {
      courseId: str(),
      classId: { type: String, default: null },
      teacherId: str(),
      room: str(),
      dayOfWeek: { type: String, enum: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] },
      startTime: str(),
      endTime: str(),
      term: str(),
      status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    },
    [
      [{ teacherId: 1, dayOfWeek: 1, startTime: 1 }],
      [{ classId: 1, dayOfWeek: 1, startTime: 1 }],
      [{ room: 1, dayOfWeek: 1, startTime: 1 }],
      [{ courseId: 1 }],
    ],
  ),

  assessments: define(
    {
      courseId: str(),
      classId: { type: String, default: null },
      title: str(),
      type: { type: String, enum: ['quiz', 'assignment', 'midterm', 'final', 'project', 'other'], default: 'quiz' },
      totalMarks: num({ default: 100 }),
      passingMarks: num({ default: 40 }),
      date: str(),
      status: { type: String, enum: ['draft', 'published'], default: 'draft' },
    },
    [[{ courseId: 1, status: 1 }], [{ classId: 1 }]],
  ),

  results: define(
    {
      assessmentId: str(),
      studentId: str(),
      courseId: str(),
      marksObtained: num(),
      percentage: num(),
      grade: str(),
      passed: { type: Boolean, default: false },
      remarks: str(),
    },
    [[{ assessmentId: 1, studentId: 1 }, { unique: true }], [{ studentId: 1 }], [{ courseId: 1 }]],
  ),

  auditLogs: define(
    {
      actorId: str(),
      actorEmail: str(),
      actorRole: str(),
      action: str(),
      entity: str(),
      entityId: str(),
      summary: str(),
    },
    [[{ createdAt: -1 }], [{ entity: 1, entityId: 1 }], [{ actorId: 1, createdAt: -1 }]],
  ),
};

/** Register (or reuse) every domain model on a Mongoose connection. */
export function registerModels(connection) {
  const models = {};
  for (const name of COLLECTIONS) {
    models[name] = connection.models[name] || connection.model(name, SCHEMAS[name], name);
  }
  return models;
}
