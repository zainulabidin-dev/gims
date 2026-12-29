import { randomUUID } from 'node:crypto';
import {
  badRequest, conflict, matchesQuery, notFound, optionalString,
  requireDate, requireEmail, requireEnum, requireNumber, requireString, todayISO,
} from '../utils/validation.js';
import { toCsv } from '../utils/csv.js';
import { paginate } from '../utils/pagination.js';

/** Every exported row carries this so a downloaded file stays labelled. */
export const DEMO_DATA_NOTICE = 'Demo/sample data - not real college records';

export const STUDENT_STATUSES = ['active', 'inactive', 'graduated'];
export const TEACHER_STATUSES = ['active', 'on-leave', 'inactive'];
export const ATTENDANCE_STATUSES = ['present', 'absent', 'late'];
export const INVOICE_STATUSES = ['paid', 'unpaid'];

/**
 * Business logic for GIMS. Transport-agnostic (no Express imports) and
 * persistence-agnostic (works against either repository implementation),
 * so it is unit-testable in isolation.
 */
export class CollegeService {
  constructor(store) {
    this.store = store;
  }

  // ---------- generic helpers ----------
  async #list(collection, { q = '', filterField, filterValue, searchFields, sortBy = 'name' } = {}) {
    let items = await this.store.list(collection);
    if (filterField && filterValue) items = items.filter((i) => i[filterField] === filterValue);
    items = items.filter((i) => matchesQuery(i, q, searchFields));
    return items.sort((a, b) => String(a[sortBy] ?? '').localeCompare(String(b[sortBy] ?? '')));
  }

  async #getOr404(collection, id, label) {
    const item = await this.store.get(collection, id);
    if (!item) throw notFound(`${label} not found.`);
    return item;
  }

  async #assertUniqueEmail(collection, email, excludeId, label) {
    const items = await this.store.list(collection);
    if (items.some((i) => i.email === email && i.id !== excludeId)) {
      throw conflict(`A ${label} with this email already exists.`);
    }
  }

  // ---------- students ----------
  #studentInput(input, partial = false) {
    const out = {};
    const has = (k) => input[k] !== undefined;
    if (!partial || has('name')) out.name = requireString(input.name, 'Student name');
    if (!partial || has('email')) out.email = requireEmail(input.email);
    if (has('phone')) out.phone = optionalString(input.phone, 'Phone', { max: 30 });
    if (!partial || has('program')) out.program = requireString(input.program, 'Program');
    if (!partial || has('classGroup')) out.classGroup = requireString(input.classGroup, 'Class', { min: 1, max: 30 });
    if (!partial || has('year')) out.year = requireNumber(input.year, 'Year', { min: 1, max: 6 });
    if (has('status')) out.status = requireEnum(input.status, 'Status', STUDENT_STATUSES);
    else if (!partial) out.status = 'active';
    return out;
  }

  async listStudents(opts = {}) {
    const items = await this.#list('students', {
      q: opts.q, filterField: 'status', filterValue: opts.status,
      searchFields: ['name', 'email', 'program', 'classGroup'],
    });
    return paginate(items, opts);
  }

  /** CSV of all students matching the q/status filters (never paginated). */
  async exportStudentsCsv(opts = {}) {
    const students = await this.listStudents({ q: opts.q, status: opts.status });
    return toCsv(
      ['id', 'name', 'email', 'phone', 'program', 'class_group', 'year', 'status', 'enrolled_at', 'data_notice'],
      students.map((s) => [
        s.id, s.name, s.email, s.phone, s.program, s.classGroup,
        s.year, s.status, s.enrolledAt, DEMO_DATA_NOTICE,
      ]),
    );
  }

  async createStudent(input = {}) {
    const data = this.#studentInput(input);
    await this.#assertUniqueEmail('students', data.email, null, 'student');
    return this.store.create('students', { id: randomUUID(), enrolledAt: todayISO(), phone: '', ...data });
  }

  async updateStudent(id, input = {}) {
    await this.#getOr404('students', id, 'Student');
    const data = this.#studentInput(input, true);
    if (data.email) await this.#assertUniqueEmail('students', data.email, id, 'student');
    return this.store.update('students', id, data);
  }

  async deleteStudent(id) {
    await this.#getOr404('students', id, 'Student');
    await this.store.remove('students', id);
    return { deleted: true, id };
  }

  // ---------- teachers ----------
  #teacherInput(input, partial = false) {
    const out = {};
    const has = (k) => input[k] !== undefined;
    if (!partial || has('name')) out.name = requireString(input.name, 'Teacher name');
    if (!partial || has('email')) out.email = requireEmail(input.email);
    if (!partial || has('subject')) out.subject = requireString(input.subject, 'Subject');
    if (!partial || has('department')) out.department = requireString(input.department, 'Department');
    if (has('phone')) out.phone = optionalString(input.phone, 'Phone', { max: 30 });
    if (has('status')) out.status = requireEnum(input.status, 'Status', TEACHER_STATUSES);
    else if (!partial) out.status = 'active';
    return out;
  }

  async listTeachers(opts = {}) {
    const items = await this.#list('teachers', {
      q: opts.q, filterField: 'status', filterValue: opts.status,
      searchFields: ['name', 'email', 'subject', 'department'],
    });
    return paginate(items, opts);
  }

  async createTeacher(input = {}) {
    const data = this.#teacherInput(input);
    await this.#assertUniqueEmail('teachers', data.email, null, 'teacher');
    return this.store.create('teachers', { id: randomUUID(), phone: '', ...data });
  }

  async updateTeacher(id, input = {}) {
    await this.#getOr404('teachers', id, 'Teacher');
    const data = this.#teacherInput(input, true);
    if (data.email) await this.#assertUniqueEmail('teachers', data.email, id, 'teacher');
    return this.store.update('teachers', id, data);
  }

  async deleteTeacher(id) {
    await this.#getOr404('teachers', id, 'Teacher');
    await this.store.remove('teachers', id);
    return { deleted: true, id };
  }

  // ---------- courses / classes ----------
  async #courseInput(input, partial = false) {
    const out = {};
    const has = (k) => input[k] !== undefined;
    if (!partial || has('code')) out.code = requireString(input.code, 'Course code', { min: 2, max: 20 }).toUpperCase();
    if (!partial || has('title')) out.title = requireString(input.title, 'Course title');
    if (!partial || has('teacherId')) {
      out.teacherId = requireString(input.teacherId, 'Teacher', { min: 1 });
      await this.#getOr404('teachers', out.teacherId, 'Teacher');
    }
    if (!partial || has('classGroup')) out.classGroup = requireString(input.classGroup, 'Class', { min: 1, max: 30 });
    if (has('room')) out.room = optionalString(input.room, 'Room', { max: 60 });
    if (has('schedule')) out.schedule = optionalString(input.schedule, 'Schedule', { max: 60 });
    if (!partial || has('credits')) out.credits = requireNumber(input.credits ?? 3, 'Credits', { min: 1, max: 6 });
    if (!partial || has('capacity')) out.capacity = requireNumber(input.capacity ?? 40, 'Capacity', { min: 1, max: 500 });
    return out;
  }

  async #withCourseMeta(courses) {
    const [teachers, students] = await Promise.all([this.store.list('teachers'), this.store.list('students')]);
    return courses.map((course) => ({
      ...course,
      teacherName: teachers.find((t) => t.id === course.teacherId)?.name || 'Unassigned',
      enrolled: students.filter((s) => s.classGroup === course.classGroup && s.status === 'active').length,
    }));
  }

  async listCourses(opts = {}) {
    const courses = await this.#list('courses', {
      q: opts.q, filterField: 'classGroup', filterValue: opts.classGroup,
      searchFields: ['code', 'title', 'classGroup', 'room'], sortBy: 'code',
    });
    return paginate(await this.#withCourseMeta(courses), opts);
  }

  async createCourse(input = {}) {
    const data = await this.#courseInput(input);
    const existing = await this.store.list('courses');
    if (existing.some((c) => c.code === data.code && c.classGroup === data.classGroup)) {
      throw conflict(`Course ${data.code} already exists for class ${data.classGroup}.`);
    }
    const created = await this.store.create('courses', { id: randomUUID(), room: '', schedule: '', ...data });
    return (await this.#withCourseMeta([created]))[0];
  }

  async updateCourse(id, input = {}) {
    await this.#getOr404('courses', id, 'Course');
    const data = await this.#courseInput(input, true);
    const updated = await this.store.update('courses', id, data);
    return (await this.#withCourseMeta([updated]))[0];
  }

  async deleteCourse(id) {
    await this.#getOr404('courses', id, 'Course');
    await this.store.remove('courses', id);
    return { deleted: true, id };
  }

  // ---------- attendance ----------
  async getAttendance(date = todayISO()) {
    requireDate(date);
    const [students, records] = await Promise.all([this.store.list('students'), this.store.list('attendance')]);
    const byStudent = new Map(records.filter((r) => r.date === date).map((r) => [r.studentId, r.status]));
    const rows = students
      .filter((s) => s.status === 'active')
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((s) => ({
        studentId: s.id, name: s.name, classGroup: s.classGroup, program: s.program,
        status: byStudent.get(s.id) || null,
      }));
    return { date, rows, summary: summariseAttendance(rows) };
  }

  async markAttendance({ date = todayISO(), records } = {}) {
    requireDate(date);
    if (!Array.isArray(records) || records.length === 0) {
      throw badRequest('Provide at least one attendance record.');
    }
    const existing = await this.store.list('attendance');
    for (const record of records) {
      const status = requireEnum(record?.status, 'Attendance status', ATTENDANCE_STATUSES);
      await this.#getOr404('students', record?.studentId, 'Student');
      const found = existing.find((r) => r.studentId === record.studentId && r.date === date);
      if (found) await this.store.update('attendance', found.id, { status });
      else await this.store.create('attendance', { id: randomUUID(), studentId: record.studentId, date, status });
    }
    return this.getAttendance(date);
  }

  async attendanceOverview(days = 7) {
    const records = await this.store.list('attendance');
    const byDate = new Map();
    for (const record of records) {
      if (!byDate.has(record.date)) byDate.set(record.date, []);
      byDate.get(record.date).push(record);
    }
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-days)
      .map(([date, rows]) => ({ date, ...summariseAttendance(rows) }));
  }

  // ---------- fees / invoices ----------
  async #withInvoiceMeta(invoices) {
    const students = await this.store.list('students');
    const today = todayISO();
    return invoices.map((invoice) => ({
      ...invoice,
      studentName: students.find((s) => s.id === invoice.studentId)?.name || 'Unknown student',
      classGroup: students.find((s) => s.id === invoice.studentId)?.classGroup || '',
      overdue: invoice.status === 'unpaid' && invoice.dueDate < today,
    }));
  }

  async listInvoices(opts = {}) {
    let invoices = await this.store.list('invoices');
    const withMeta = await this.#withInvoiceMeta(invoices);
    invoices = withMeta.filter((i) => matchesQuery(i, opts.q || '', ['title', 'studentName', 'classGroup']));
    if (opts.status === 'overdue') invoices = invoices.filter((i) => i.overdue);
    else if (opts.status) invoices = invoices.filter((i) => i.status === opts.status);
    invoices.sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)));
    return paginate(invoices, opts);
  }

  /** CSV of all fee invoices matching the q/status filters (never paginated). */
  async exportInvoicesCsv(opts = {}) {
    const invoices = await this.listInvoices({ q: opts.q, status: opts.status });
    return toCsv(
      ['id', 'title', 'student_name', 'class_group', 'amount_pkr', 'status', 'overdue', 'due_date', 'issued_at', 'paid_at', 'data_notice'],
      invoices.map((i) => [
        i.id, i.title, i.studentName, i.classGroup, i.amount, i.status,
        i.overdue ? 'yes' : 'no', i.dueDate, i.issuedAt, i.paidAt, DEMO_DATA_NOTICE,
      ]),
    );
  }

  async createInvoice(input = {}) {
    const studentId = requireString(input.studentId, 'Student', { min: 1 });
    await this.#getOr404('students', studentId, 'Student');
    const invoice = {
      id: randomUUID(),
      studentId,
      title: requireString(input.title, 'Invoice title'),
      amount: requireNumber(input.amount, 'Amount', { min: 1 }),
      status: 'unpaid',
      dueDate: requireDate(input.dueDate, 'Due date'),
      issuedAt: todayISO(),
      paidAt: null,
    };
    const created = await this.store.create('invoices', invoice);
    return (await this.#withInvoiceMeta([created]))[0];
  }

  async payInvoice(id) {
    const invoice = await this.#getOr404('invoices', id, 'Invoice');
    if (invoice.status === 'paid') throw conflict('This invoice is already paid.');
    const updated = await this.store.update('invoices', id, { status: 'paid', paidAt: todayISO() });
    return (await this.#withInvoiceMeta([updated]))[0];
  }

  async deleteInvoice(id) {
    await this.#getOr404('invoices', id, 'Invoice');
    await this.store.remove('invoices', id);
    return { deleted: true, id };
  }

  // ---------- dashboard ----------
  async dashboard() {
    const [students, teachers, courses, invoices, overview] = await Promise.all([
      this.store.list('students'), this.store.list('teachers'), this.store.list('courses'),
      this.listInvoices(), this.attendanceOverview(7),
    ]);
    const today = overview.find((d) => d.date === todayISO()) || null;
    const collected = invoices.filter((i) => i.status === 'paid').reduce((sum, i) => sum + i.amount, 0);
    const outstanding = invoices.filter((i) => i.status === 'unpaid').reduce((sum, i) => sum + i.amount, 0);
    const byProgram = {};
    for (const s of students.filter((x) => x.status === 'active')) {
      byProgram[s.program] = (byProgram[s.program] || 0) + 1;
    }
    return {
      demo: true,
      stats: {
        students: students.filter((s) => s.status === 'active').length,
        teachers: teachers.filter((t) => t.status === 'active').length,
        courses: courses.length,
        classes: new Set(courses.map((c) => c.classGroup)).size,
        attendanceToday: today ? today.presentPercent : null,
        feesCollected: collected,
        feesOutstanding: outstanding,
        overdueInvoices: invoices.filter((i) => i.overdue).length,
      },
      attendanceOverview: overview,
      enrollmentByProgram: Object.entries(byProgram)
        .map(([program, count]) => ({ program, count }))
        .sort((a, b) => b.count - a.count),
      recentInvoices: invoices.slice(0, 5),
      courses: await this.listCourses(),
    };
  }
}

export function summariseAttendance(rows) {
  const present = rows.filter((r) => r.status === 'present').length;
  const absent = rows.filter((r) => r.status === 'absent').length;
  const late = rows.filter((r) => r.status === 'late').length;
  const marked = present + absent + late;
  return {
    present, absent, late, marked, total: rows.length,
    presentPercent: marked ? Math.round(((present + late) / marked) * 100) : 0,
  };
}
