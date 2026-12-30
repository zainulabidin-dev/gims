import { randomUUID } from 'node:crypto';
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  optionalString,
  requireDate,
  requireEmail,
  requireEnum,
  requireMoney,
  requireNumber,
  requireString,
  requireTime,
  roundMoney,
  todayISO,
} from '../utils/validation.js';
import { toCsv } from '../utils/csv.js';
import { applyListQuery, calculateResult } from '../utils/query.js';
import { buildPdf } from '../utils/pdf.js';
import { writeAudit } from './audit.js';

/** Every exported row carries this so a downloaded file stays labelled. */
export const DEMO_DATA_NOTICE = 'Demo/sample data - not real college records';
export const LIVE_DATA_NOTICE = 'College records';

export const STUDENT_STATUSES = ['active', 'inactive', 'graduated'];
export const TEACHER_STATUSES = ['active', 'on-leave', 'inactive'];
export const CLASS_STATUSES = ['active', 'inactive'];
export const COURSE_STATUSES = ['active', 'inactive'];
export const ENROLMENT_STATUSES = ['active', 'completed', 'dropped'];
export const ATTENDANCE_STATUSES = ['present', 'absent', 'late'];
export const INVOICE_STATUSES = ['unpaid', 'partial', 'paid', 'overdue', 'void'];
export const PAYMENT_METHODS = ['cash', 'bank', 'card', 'online', 'other'];
export const ASSESSMENT_TYPES = ['quiz', 'assignment', 'midterm', 'final', 'project', 'other'];
export const ASSESSMENT_STATUSES = ['draft', 'published'];
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Internal/unit-test calls without an actor run as the system admin.
// HTTP routes always pass the signed-in user, and every scope check below
// is enforced here in the service layer, not only in routes.
const SYSTEM_ACTOR = { id: 'system', email: '', role: 'admin', studentId: null, teacherId: null };

const money = (value) => `PKR ${Number(value || 0).toLocaleString('en-US')}`;
const byId = (items) => new Map(items.map((item) => [item.id, item]));

/**
 * Business logic for GIMS. Transport-agnostic (no Express imports) and
 * persistence-agnostic (works against either repository implementation).
 *
 * Access model, enforced on every method:
 *   admin   — full access.
 *   teacher — own teacher record + assigned courses/classes/students,
 *             their attendance, timetable and results; no fee access.
 *   student — own student record, enrolments, courses, timetable,
 *             attendance, fees and published results only.
 */
export class CollegeService {
  constructor(store) {
    this.store = store;
  }

  get demo() {
    return Boolean(this.store.demo);
  }

  #notice() {
    return this.demo ? DEMO_DATA_NOTICE : LIVE_DATA_NOTICE;
  }

  async #audit(actor, action, entity, entityId, summary) {
    return writeAudit(this.store, actor, action, entity, entityId, summary);
  }

  async #getOr404(collection, id, label) {
    const item = id ? await this.store.get(collection, id) : null;
    if (!item) throw notFound(`${label} not found.`);
    return item;
  }

  #assertAdmin(actor) {
    if (actor.role !== 'admin') throw forbidden('This action requires the admin role.');
  }

  /**
   * Resolve what an actor may see. Teacher scope derives from assigned
   * courses (teacherId) and timetable entries; student scope from their
   * linked student record and active enrolments.
   */
  async #scope(actor) {
    const [students, teachers, classes, courses, enrolments, timetable] = await Promise.all([
      this.store.list('students'),
      this.store.list('teachers'),
      this.store.list('classes'),
      this.store.list('courses'),
      this.store.list('enrolments'),
      this.store.list('timetableEntries'),
    ]);
    const scope = {
      actor,
      students,
      teachers,
      classes,
      courses,
      enrolments,
      timetable,
      studentsById: byId(students),
      teachersById: byId(teachers),
      classesById: byId(classes),
      coursesById: byId(courses),
      courseIds: null,
      classIds: null,
      studentIds: null,
      teacherIds: null,
    };
    if (actor.role === 'teacher') {
      const myCourses = courses.filter((c) => c.teacherId === actor.teacherId);
      scope.courseIds = new Set(myCourses.map((c) => c.id));
      scope.classIds = new Set([
        ...myCourses.map((c) => c.classId).filter(Boolean),
        ...timetable
          .filter((t) => t.teacherId === actor.teacherId)
          .map((t) => t.classId)
          .filter(Boolean),
      ]);
      scope.studentIds = new Set([
        ...enrolments.filter((e) => e.status === 'active' && scope.courseIds.has(e.courseId)).map((e) => e.studentId),
        ...students.filter((s) => scope.classIds.has(s.classId)).map((s) => s.id),
      ]);
      scope.teacherIds = new Set(actor.teacherId ? [actor.teacherId] : []);
    } else if (actor.role === 'student') {
      const me = actor.studentId ? scope.studentsById.get(actor.studentId) : null;
      scope.courseIds = new Set(
        enrolments.filter((e) => e.status === 'active' && e.studentId === actor.studentId).map((e) => e.courseId),
      );
      scope.classIds = new Set(me?.classId ? [me.classId] : []);
      scope.studentIds = new Set(actor.studentId ? [actor.studentId] : []);
      scope.teacherIds = new Set(courses.filter((c) => scope.courseIds.has(c.id)).map((c) => c.teacherId));
    }
    return scope;
  }

  #canSeeStudent(scope, studentId) {
    return scope.actor.role === 'admin' || scope.studentIds.has(studentId);
  }

  #assertStudentVisible(scope, studentId) {
    if (!this.#canSeeStudent(scope, studentId)) throw forbidden('You do not have access to this student record.');
  }

  #assertTeacherVisible(scope, teacherId) {
    if (scope.actor.role !== 'admin' && !scope.teacherIds.has(teacherId)) {
      throw forbidden('You do not have access to this teacher record.');
    }
  }

  #assertCourseVisible(scope, courseId) {
    if (scope.actor.role !== 'admin' && !scope.courseIds.has(courseId)) {
      throw forbidden('You do not have access to this course.');
    }
  }

  #assertClassVisible(scope, classId) {
    if (scope.actor.role !== 'admin' && !scope.classIds.has(classId)) {
      throw forbidden('You do not have access to this class.');
    }
  }

  #assertFeeAccess(scope, studentId) {
    if (scope.actor.role === 'teacher') throw forbidden('Teachers do not have access to fee records.');
    if (scope.actor.role === 'student' && scope.actor.studentId !== studentId) {
      throw forbidden('You do not have access to this fee record.');
    }
  }

  // ---------- health / dashboard / search ----------
  async health(mode) {
    const counts = await this.store.counts();
    return {
      ok: true,
      service: 'gims-server',
      store: mode,
      persistence: mode === 'mongodb' ? 'mongodb' : 'memory-demo',
      demo: this.demo,
      counts,
      time: new Date().toISOString(),
    };
  }

  async dashboard(actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const [invoicesRaw, attendance, assessments, auditLogs] = await Promise.all([
      this.store.list('feeInvoices'),
      this.store.list('attendance'),
      this.store.list('assessments'),
      this.store.list('auditLogs'),
    ]);
    const invoices = invoicesRaw.map((i) => this.#presentInvoice(i, scope));
    const visibleInvoices =
      actor.role === 'teacher'
        ? []
        : actor.role === 'student'
          ? invoices.filter((i) => i.studentId === actor.studentId)
          : invoices;
    const feeSummary =
      actor.role === 'teacher'
        ? null
        : {
            collected: roundMoney(
              visibleInvoices.filter((i) => i.baseStatus !== 'void').reduce((sum, i) => sum + i.paidAmount, 0),
            ),
            outstanding: roundMoney(
              visibleInvoices.filter((i) => i.baseStatus !== 'void').reduce((sum, i) => sum + i.balance, 0),
            ),
            overdueInvoices: visibleInvoices.filter((i) => i.overdue).length,
            totalInvoices: visibleInvoices.length,
          };

    const scopedStudents = scope.students.filter((s) => this.#canSeeStudent(scope, s.id));
    const scopedCourses = scope.courses.filter((c) => actor.role === 'admin' || scope.courseIds.has(c.id));
    const overview = await this.attendanceOverview({ days: 7 }, actor);
    const todayEntry = overview.find((d) => d.date === todayISO()) || null;

    const byProgram = {};
    for (const s of scopedStudents.filter((x) => x.status === 'active')) {
      byProgram[s.program] = (byProgram[s.program] || 0) + 1;
    }

    const upcomingTimetable = this.#upcomingTimetable(scope, 6);
    const recentActivity = [...auditLogs]
      .filter((log) => actor.role === 'admin' || log.actorId === actor.id)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 8);

    const alerts = [];
    if (feeSummary && feeSummary.overdueInvoices > 0) {
      alerts.push({
        type: 'overdue-fees',
        message: `${feeSummary.overdueInvoices} overdue fee invoice(s) need follow-up.`,
        count: feeSummary.overdueInvoices,
      });
    }
    const lowAttendance = scopedStudents
      .filter((s) => s.status === 'active')
      .map((s) => ({ student: s, summary: summariseAttendance(attendance.filter((a) => a.studentId === s.id)) }))
      .filter(({ summary }) => summary.marked >= 3 && summary.presentPercent < 75);
    if (lowAttendance.length) {
      alerts.push({
        type: 'low-attendance',
        message: `${lowAttendance.length} student(s) below 75% attendance.`,
        count: lowAttendance.length,
        students: lowAttendance.slice(0, 5).map(({ student, summary }) => ({
          id: student.id,
          name: student.name,
          rollNumber: student.rollNumber,
          presentPercent: summary.presentPercent,
        })),
      });
    }
    const draftAssessments = assessments.filter(
      (a) => a.status === 'draft' && (actor.role === 'admin' || scope.courseIds.has(a.courseId)),
    );
    if (actor.role !== 'student' && draftAssessments.length) {
      alerts.push({
        type: 'draft-assessments',
        message: `${draftAssessments.length} draft assessment(s) not yet published.`,
        count: draftAssessments.length,
      });
    }

    const myAttendance =
      actor.role === 'student' ? summariseAttendance(attendance.filter((a) => a.studentId === actor.studentId)) : null;

    return {
      demo: this.demo,
      role: actor.role,
      stats: {
        students: scopedStudents.filter((s) => s.status === 'active').length,
        teachers:
          actor.role === 'admin' ? scope.teachers.filter((t) => t.status === 'active').length : scope.teacherIds.size,
        courses: scopedCourses.length,
        classes: actor.role === 'admin' ? scope.classes.length : scope.classIds.size,
        enrolments: scope.enrolments.filter(
          (e) =>
            e.status === 'active' &&
            (actor.role === 'admin' ||
              (actor.role === 'teacher' && scope.courseIds.has(e.courseId)) ||
              (actor.role === 'student' && e.studentId === actor.studentId)),
        ).length,
        attendanceToday: todayEntry ? todayEntry.presentPercent : null,
        attendancePercent: myAttendance ? myAttendance.presentPercent : null,
        feesCollected: feeSummary ? feeSummary.collected : null,
        feesOutstanding: feeSummary ? feeSummary.outstanding : null,
        overdueInvoices: feeSummary ? feeSummary.overdueInvoices : null,
        timetableToday: upcomingTimetable.filter((t) => t.dayOfWeek === dayName(new Date())).length,
      },
      feeSummary,
      attendanceSummary: myAttendance,
      attendanceOverview: overview,
      enrollmentByProgram: Object.entries(byProgram)
        .map(([program, count]) => ({ program, count }))
        .sort((a, b) => b.count - a.count),
      recentInvoices: [...visibleInvoices]
        .sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)))
        .slice(0, 5),
      courses: scopedCourses.map((c) => this.#presentCourse(c, scope)),
      upcomingTimetable,
      recentActivity,
      alerts,
    };
  }

  #upcomingTimetable(scope, limit = 6) {
    const order = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      order.push(dayName(date));
    }
    return scope.timetable
      .filter((t) => t.status === 'active')
      .filter(
        (t) =>
          scope.actor.role === 'admin' ||
          (scope.actor.role === 'teacher' && t.teacherId === scope.actor.teacherId) ||
          (scope.actor.role === 'student' && (scope.courseIds.has(t.courseId) || scope.classIds.has(t.classId))),
      )
      .map((t) => ({ ...this.#presentTimetable(t, scope), dayOffset: order.indexOf(t.dayOfWeek) }))
      .sort((a, b) => a.dayOffset - b.dayOffset || a.startTime.localeCompare(b.startTime))
      .slice(0, limit);
  }

  /** Global search, scoped per role. Each item: { id, label, sublabel, href }. */
  async search(actor = SYSTEM_ACTOR, q = '') {
    const scope = await this.#scope(actor);
    const needle = String(q || '')
      .trim()
      .toLowerCase();
    const empty = { students: [], teachers: [], courses: [], invoices: [] };
    if (!needle) return empty;
    const hit = (...values) =>
      values.some((v) =>
        String(v ?? '')
          .toLowerCase()
          .includes(needle),
      );

    const students = scope.students
      .filter((s) => this.#canSeeStudent(scope, s.id))
      .filter((s) => hit(s.name, s.rollNumber, s.email, s.phone, s.classGroup, s.program))
      .slice(0, 8)
      .map((s) => ({
        id: s.id,
        label: s.name,
        sublabel: `${s.rollNumber || ''} - ${s.classGroup || ''} - ${s.program || ''}`.trim(),
        href: `/students/${s.id}`,
      }));
    const teachers = scope.teachers
      .filter((t) => actor.role === 'admin' || scope.teacherIds.has(t.id))
      .filter((t) => hit(t.name, t.email, t.subject, t.department))
      .slice(0, 8)
      .map((t) => ({
        id: t.id,
        label: t.name,
        sublabel: `${t.subject} - ${t.department}`,
        href: `/teachers/${t.id}`,
      }));
    const courses = scope.courses
      .filter((c) => actor.role === 'admin' || scope.courseIds.has(c.id))
      .filter((c) => hit(c.code, c.title, c.classGroup, c.room))
      .slice(0, 8)
      .map((c) => ({
        id: c.id,
        label: `${c.code} - ${c.title}`,
        sublabel: c.classGroup || '',
        href: `/courses/${c.id}`,
      }));
    let invoices = [];
    if (actor.role !== 'teacher') {
      const raw = await this.store.list('feeInvoices');
      invoices = raw
        .map((i) => this.#presentInvoice(i, scope))
        .filter((i) => actor.role === 'admin' || i.studentId === actor.studentId)
        .filter((i) => hit(i.title, i.studentName, i.rollNumber, i.status, i.id))
        .slice(0, 8)
        .map((i) => ({
          id: i.id,
          label: i.title,
          sublabel: `${i.studentName} - ${money(i.balance)} balance - ${i.status}`,
          href: `/fees/${i.id}`,
        }));
    }
    return { students, teachers, courses, invoices };
  }

  // ---------- students ----------
  async #studentInput(input, partial = false) {
    const out = {};
    const has = (k) => input[k] !== undefined;
    let cls = null;
    if (has('classId') && input.classId) {
      cls = await this.#getOr404('classes', input.classId, 'Class');
      out.classId = cls.id;
      out.classGroup = cls.name;
      if (!has('program')) out.program = cls.program;
      if (!has('year')) out.year = cls.year;
    } else if (has('classId')) {
      out.classId = null;
    }
    if (!partial || has('name')) out.name = requireString(input.name, 'Student name');
    if (!partial || has('email')) out.email = requireEmail(input.email);
    if (has('phone')) out.phone = optionalString(input.phone, 'Phone', { max: 30 });
    if (has('rollNumber') && input.rollNumber) {
      out.rollNumber = requireString(input.rollNumber, 'Roll number', { min: 1, max: 30 });
    }
    if (!partial || has('program')) {
      if (out.program === undefined) out.program = requireString(input.program, 'Program');
    }
    if (!partial || has('classGroup')) {
      if (out.classGroup === undefined) {
        out.classGroup = input.classGroup
          ? requireString(input.classGroup, 'Class', { min: 1, max: 30 })
          : 'Unassigned';
      }
    }
    if (!partial || has('year')) {
      if (out.year === undefined) out.year = requireNumber(input.year ?? 1, 'Year', { min: 1, max: 6 });
    }
    if (has('status')) out.status = requireEnum(input.status, 'Status', STUDENT_STATUSES);
    else if (!partial) out.status = 'active';
    if (has('enrolledAt')) out.enrolledAt = requireDate(input.enrolledAt, 'Enrolled date');
    if (has('guardianName')) out.guardianName = optionalString(input.guardianName, 'Guardian name');
    if (has('guardianPhone')) out.guardianPhone = optionalString(input.guardianPhone, 'Guardian phone', { max: 30 });
    if (has('address')) out.address = optionalString(input.address, 'Address', { max: 240 });
    // Keep classId in sync when only the legacy classGroup label is given.
    if (!cls && out.classGroup && !has('classId')) {
      const classes = await this.store.list('classes');
      out.classId = classes.find((c) => c.name === out.classGroup)?.id || null;
    }
    return out;
  }

  async #assertUniqueStudentFields(data, excludeId) {
    const students = await this.store.list('students');
    if (data.email && students.some((s) => s.email === data.email && s.id !== excludeId)) {
      throw conflict('A student with this email already exists.');
    }
    if (data.rollNumber && students.some((s) => s.rollNumber === data.rollNumber && s.id !== excludeId)) {
      throw conflict('A student with this roll number already exists.');
    }
  }

  async #nextRollNumber() {
    const students = await this.store.list('students');
    const used = new Set(students.map((s) => s.rollNumber).filter(Boolean));
    let sequence = 1001 + students.length;
    while (used.has(`GIMS-${sequence}`)) sequence += 1;
    return `GIMS-${sequence}`;
  }

  async listStudents(opts = {}, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const items = scope.students.filter((s) => this.#canSeeStudent(scope, s.id));
    return applyListQuery(items, opts, {
      searchFields: ['name', 'email', 'phone', 'rollNumber', 'program', 'classGroup'],
      filters: {
        status: 'status',
        classId: 'classId',
        classGroup: 'classGroup',
        program: 'program',
        year: 'year',
      },
      sortAllowlist: ['name', 'rollNumber', 'email', 'program', 'classGroup', 'year', 'status', 'enrolledAt'],
      defaultSort: 'name',
    });
  }

  async getStudent(id, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const student = await this.#getOr404('students', id, 'Student');
    this.#assertStudentVisible(scope, id);
    const [attendance, invoicesRaw, assessments, results] = await Promise.all([
      this.store.list('attendance'),
      this.store.list('feeInvoices'),
      this.store.list('assessments'),
      this.store.list('results'),
    ]);
    const enrolments = scope.enrolments.filter((e) => e.studentId === id).map((e) => this.#presentEnrolment(e, scope));
    const publishedIds = new Set(assessments.filter((a) => a.status === 'published').map((a) => a.id));
    const visibleResults = results
      .filter((r) => r.studentId === id)
      .filter(
        (r) =>
          actor.role === 'admin' ||
          (actor.role === 'student' && publishedIds.has(r.assessmentId)) ||
          (actor.role === 'teacher' && scope.courseIds.has(r.courseId)),
      )
      .map((r) => this.#presentResult(r, scope, byId(assessments)));
    const feeSummary =
      actor.role === 'teacher'
        ? null
        : (() => {
            const invoices = invoicesRaw.filter((i) => i.studentId === id).map((i) => this.#presentInvoice(i, scope));
            return {
              totalInvoices: invoices.length,
              collected: roundMoney(
                invoices.filter((i) => i.baseStatus !== 'void').reduce((sum, i) => sum + i.paidAmount, 0),
              ),
              outstanding: roundMoney(
                invoices.filter((i) => i.baseStatus !== 'void').reduce((sum, i) => sum + i.balance, 0),
              ),
              overdueInvoices: invoices.filter((i) => i.overdue).length,
              invoices,
            };
          })();
    return {
      ...student,
      enrolments,
      courses: enrolments
        .filter((e) => e.status === 'active')
        .map((e) => scope.coursesById.get(e.courseId))
        .filter(Boolean)
        .map((c) => this.#presentCourse(c, scope)),
      attendanceSummary: summariseAttendance(attendance.filter((a) => a.studentId === id)),
      feeSummary,
      resultsSummary: {
        published: visibleResults.filter((r) => publishedIds.has(r.assessmentId)).length,
        averagePercentage: visibleResults.length
          ? Math.round((visibleResults.reduce((sum, r) => sum + r.percentage, 0) / visibleResults.length) * 100) / 100
          : null,
        results: visibleResults,
      },
    };
  }

  async createStudent(input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const data = await this.#studentInput(input);
    if (!data.rollNumber) data.rollNumber = await this.#nextRollNumber();
    await this.#assertUniqueStudentFields(data, null);
    const created = await this.store.create('students', {
      id: randomUUID(),
      enrolledAt: todayISO(),
      phone: '',
      guardianName: '',
      guardianPhone: '',
      address: '',
      demo: false,
      ...data,
    });
    await this.#audit(
      actor,
      'student.create',
      'students',
      created.id,
      `Created student ${created.name} (${created.rollNumber}).`,
    );
    return created;
  }

  async updateStudent(id, input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const existing = await this.#getOr404('students', id, 'Student');
    const data = await this.#studentInput(input, true);
    await this.#assertUniqueStudentFields(data, id);
    const updated = await this.store.update('students', id, data);
    const statusChanged = data.status && data.status !== existing.status;
    await this.#audit(
      actor,
      statusChanged ? 'student.status' : 'student.update',
      'students',
      id,
      `Updated student ${updated.name}${statusChanged ? ` (status ${existing.status} -> ${data.status})` : ''}.`,
    );
    return updated;
  }

  async deleteStudent(id, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const student = await this.#getOr404('students', id, 'Student');
    const [enrolments, invoices, attendance, results, users] = await Promise.all([
      this.store.list('enrolments', { studentId: id }),
      this.store.list('feeInvoices', { studentId: id }),
      this.store.list('attendance', { studentId: id }),
      this.store.list('results', { studentId: id }),
      this.store.list('users', { studentId: id }),
    ]);
    const blockers = [
      enrolments.length && `${enrolments.length} enrolment(s)`,
      invoices.length && `${invoices.length} fee invoice(s)`,
      attendance.length && `${attendance.length} attendance record(s)`,
      results.length && `${results.length} result(s)`,
      users.length && 'a linked user account',
    ].filter(Boolean);
    if (blockers.length) {
      throw conflict(`Cannot delete student with ${blockers.join(', ')}. Set status to inactive instead.`);
    }
    await this.store.remove('students', id);
    await this.#audit(actor, 'student.delete', 'students', id, `Deleted student ${student.name}.`);
    return { deleted: true, id };
  }

  /** CSV of students matching filters (never paginated), scoped. */
  async exportStudentsCsv(opts = {}, actor = SYSTEM_ACTOR) {
    const students = await this.listStudents(
      { q: opts.q, status: opts.status, classId: opts.classId, classGroup: opts.classGroup },
      actor,
    );
    return toCsv(
      [
        'id',
        'roll_number',
        'name',
        'email',
        'phone',
        'program',
        'class_group',
        'year',
        'status',
        'enrolled_at',
        'guardian_name',
        'guardian_phone',
        'data_notice',
      ],
      students.map((s) => [
        s.id,
        s.rollNumber,
        s.name,
        s.email,
        s.phone,
        s.program,
        s.classGroup,
        s.year,
        s.status,
        s.enrolledAt,
        s.guardianName,
        s.guardianPhone,
        this.#notice(),
      ]),
    );
  }

  // ---------- teachers ----------
  #teacherInput(input, partial = false) {
    const out = {};
    const has = (k) => input[k] !== undefined;
    if (!partial || has('name')) out.name = requireString(input.name, 'Teacher name');
    if (!partial || has('email')) out.email = requireEmail(input.email);
    if (!partial || has('subject')) out.subject = optionalString(input.subject, 'Subject', { max: 120 });
    if (!partial || has('department')) out.department = optionalString(input.department, 'Department', { max: 120 });
    if (has('phone')) out.phone = optionalString(input.phone, 'Phone', { max: 30 });
    if (has('qualification')) out.qualification = optionalString(input.qualification, 'Qualification', { max: 120 });
    if (has('status')) out.status = requireEnum(input.status, 'Status', TEACHER_STATUSES);
    else if (!partial) out.status = 'active';
    return out;
  }

  async listTeachers(opts = {}, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const items = scope.teachers
      .filter((t) => actor.role === 'admin' || scope.teacherIds.has(t.id))
      .map((t) => ({
        ...t,
        courseCount: scope.courses.filter((c) => c.teacherId === t.id).length,
      }));
    return applyListQuery(items, opts, {
      searchFields: ['name', 'email', 'subject', 'department'],
      filters: { status: 'status', department: 'department' },
      sortAllowlist: ['name', 'email', 'subject', 'department', 'status'],
      defaultSort: 'name',
    });
  }

  async getTeacher(id, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const teacher = await this.#getOr404('teachers', id, 'Teacher');
    this.#assertTeacherVisible(scope, id);
    const courses = scope.courses.filter((c) => c.teacherId === id).map((c) => this.#presentCourse(c, scope));
    const classIds = new Set(courses.map((c) => c.classId).filter(Boolean));
    return {
      ...teacher,
      courses,
      classes: scope.classes.filter((c) => classIds.has(c.id)).map((c) => this.#presentClass(c, scope)),
      timetable: scope.timetable
        .filter((t) => t.teacherId === id && t.status === 'active')
        .map((t) => this.#presentTimetable(t, scope))
        .sort(
          (a, b) => DAYS.indexOf(a.dayOfWeek) - DAYS.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime),
        ),
      studentCount: new Set(
        scope.enrolments
          .filter((e) => e.status === 'active' && courses.some((c) => c.id === e.courseId))
          .map((e) => e.studentId),
      ).size,
    };
  }

  async createTeacher(input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const data = this.#teacherInput(input);
    const teachers = await this.store.list('teachers');
    if (teachers.some((t) => t.email === data.email)) {
      throw conflict('A teacher with this email already exists.');
    }
    const created = await this.store.create('teachers', {
      id: randomUUID(),
      phone: '',
      demo: false,
      ...data,
    });
    await this.#audit(actor, 'teacher.create', 'teachers', created.id, `Created teacher ${created.name}.`);
    return created;
  }

  async updateTeacher(id, input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const existing = await this.#getOr404('teachers', id, 'Teacher');
    const data = this.#teacherInput(input, true);
    if (data.email) {
      const teachers = await this.store.list('teachers');
      if (teachers.some((t) => t.email === data.email && t.id !== id)) {
        throw conflict('A teacher with this email already exists.');
      }
    }
    const updated = await this.store.update('teachers', id, data);
    const statusChanged = data.status && data.status !== existing.status;
    await this.#audit(
      actor,
      statusChanged ? 'teacher.status' : 'teacher.update',
      'teachers',
      id,
      `Updated teacher ${updated.name}.`,
    );
    return updated;
  }

  async deleteTeacher(id, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const teacher = await this.#getOr404('teachers', id, 'Teacher');
    const [courses, timetable, users] = await Promise.all([
      this.store.list('courses', { teacherId: id }),
      this.store.list('timetableEntries', { teacherId: id }),
      this.store.list('users', { teacherId: id }),
    ]);
    if (courses.length || timetable.length || users.length) {
      throw conflict(
        'Cannot delete a teacher with assigned courses, timetable entries or a linked user account. Set status to inactive instead.',
      );
    }
    await this.store.remove('teachers', id);
    await this.#audit(actor, 'teacher.delete', 'teachers', id, `Deleted teacher ${teacher.name}.`);
    return { deleted: true, id };
  }

  // ---------- classes ----------
  #presentClass(cls, scope) {
    return {
      ...cls,
      classGroup: cls.name,
      room: cls.room || '',
      classTeacherId: cls.classTeacherId || null,
      classTeacherName: scope.teachersById.get(cls.classTeacherId)?.name || '',
      studentCount: scope.students.filter((s) => s.classId === cls.id || s.classGroup === cls.name).length,
      courseCount: scope.courses.filter((c) => c.classId === cls.id || c.classGroup === cls.name).length,
    };
  }

  async #classInput(input, partial = false) {
    const out = {};
    const has = (k) => input[k] !== undefined;
    if (!partial || has('name') || has('classGroup'))
      out.name = requireString(input.name || input.classGroup, 'Class name', { min: 1, max: 30 });
    if (!partial || has('program')) out.program = optionalString(input.program, 'Program', { max: 120 });
    if (has('section')) out.section = optionalString(input.section, 'Section', { max: 10 });
    else if (!partial) out.section = '';
    if (!partial || has('year')) out.year = requireNumber(input.year ?? 1, 'Year', { min: 1, max: 6 });
    if (!partial || has('capacity'))
      out.capacity = requireNumber(input.capacity ?? 40, 'Capacity', { min: 1, max: 500 });
    if (has('room')) out.room = optionalString(input.room, 'Room', { max: 60 });
    if (has('classTeacherId')) {
      out.classTeacherId = input.classTeacherId || null;
      if (out.classTeacherId) await this.#getOr404('teachers', out.classTeacherId, 'Class teacher');
    }
    if (has('status')) out.status = requireEnum(input.status, 'Status', CLASS_STATUSES);
    else if (!partial) out.status = 'active';
    return out;
  }

  async listClasses(opts = {}, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const items = scope.classes
      .filter((c) => actor.role === 'admin' || scope.classIds.has(c.id))
      .map((c) => this.#presentClass(c, scope));
    return applyListQuery(items, opts, {
      searchFields: ['name', 'program', 'section'],
      filters: { status: 'status', program: 'program', year: 'year' },
      sortAllowlist: ['name', 'program', 'year', 'capacity', 'status', 'studentCount'],
      defaultSort: 'name',
    });
  }

  async getClass(id, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const cls = await this.#getOr404('classes', id, 'Class');
    this.#assertClassVisible(scope, id);
    return {
      ...this.#presentClass(cls, scope),
      students: scope.students
        .filter((s) => (s.classId === id || s.classGroup === cls.name) && this.#canSeeStudent(scope, s.id))
        .sort((a, b) => String(a.rollNumber).localeCompare(String(b.rollNumber), undefined, { numeric: true })),
      courses: scope.courses
        .filter((c) => c.classId === id || c.classGroup === cls.name)
        .map((c) => this.#presentCourse(c, scope)),
      timetable: scope.timetable
        .filter((t) => t.classId === id && t.status === 'active')
        .map((t) => this.#presentTimetable(t, scope)),
    };
  }

  async createClass(input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const data = await this.#classInput(input);
    const classes = await this.store.list('classes');
    if (classes.some((c) => c.name === data.name && c.section === data.section && c.year === data.year)) {
      throw conflict(`Class ${data.name} already exists for this section and year.`);
    }
    const created = await this.store.create('classes', { id: randomUUID(), demo: false, ...data });
    await this.#audit(actor, 'class.create', 'classes', created.id, `Created class ${created.name}.`);
    const scope = await this.#scope(actor);
    return this.#presentClass(created, scope);
  }

  async updateClass(id, input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    await this.#getOr404('classes', id, 'Class');
    const data = await this.#classInput(input, true);
    const updated = await this.store.update('classes', id, data);
    await this.#audit(actor, 'class.update', 'classes', id, `Updated class ${updated.name}.`);
    const scope = await this.#scope(actor);
    return this.#presentClass(updated, scope);
  }

  async deleteClass(id, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const cls = await this.#getOr404('classes', id, 'Class');
    const [students, courses, timetable] = await Promise.all([
      this.store.list('students', { classId: id }),
      this.store.list('courses', { classId: id }),
      this.store.list('timetableEntries', { classId: id }),
    ]);
    if (students.length || courses.length || timetable.length) {
      throw conflict(
        'Cannot delete a class with students, courses or timetable entries. Set status to inactive instead.',
      );
    }
    await this.store.remove('classes', id);
    await this.#audit(actor, 'class.delete', 'classes', id, `Deleted class ${cls.name}.`);
    return { deleted: true, id };
  }

  async exportClassStudentsCsv(id, actor = SYSTEM_ACTOR) {
    const detail = await this.getClass(id, actor);
    return toCsv(
      ['roll_number', 'name', 'email', 'phone', 'program', 'class_group', 'year', 'status', 'data_notice'],
      detail.students.map((s) => [
        s.rollNumber,
        s.name,
        s.email,
        s.phone,
        s.program,
        s.classGroup,
        s.year,
        s.status,
        this.#notice(),
      ]),
    );
  }

  // ---------- courses ----------
  #presentCourse(course, scope) {
    const enrolledCount = scope.enrolments.filter((e) => e.courseId === course.id && e.status === 'active').length;
    return {
      ...course,
      name: course.title,
      description: course.description || '',
      creditHours: course.credits,
      teacherName: scope.teachersById.get(course.teacherId)?.name || 'Unassigned',
      className: scope.classesById.get(course.classId)?.name || course.classGroup || '',
      enrolledCount,
      enrolled: enrolledCount, // legacy alias
    };
  }

  async #courseInput(input, partial = false) {
    const out = {};
    const has = (k) => input[k] !== undefined;
    if (has('classId') && input.classId) {
      const cls = await this.#getOr404('classes', input.classId, 'Class');
      out.classId = cls.id;
      out.classGroup = cls.name;
    } else if (has('classId')) {
      out.classId = null;
    }
    if (!partial || has('code')) out.code = requireString(input.code, 'Course code', { min: 2, max: 20 }).toUpperCase();
    if (!partial || has('title') || has('name')) out.title = requireString(input.title || input.name, 'Course title');
    if (has('description')) out.description = optionalString(input.description, 'Description', { max: 1000 });
    if (!partial || has('teacherId')) {
      out.teacherId = requireString(input.teacherId, 'Teacher', { min: 1 });
      await this.#getOr404('teachers', out.teacherId, 'Teacher');
    }
    if (!partial || has('classGroup')) {
      if (out.classGroup === undefined) {
        out.classGroup = input.classGroup
          ? requireString(input.classGroup, 'Class', { min: 1, max: 30 })
          : 'Unassigned';
      }
    }
    if (has('room')) out.room = optionalString(input.room, 'Room', { max: 60 });
    if (has('schedule')) out.schedule = optionalString(input.schedule, 'Schedule', { max: 60 });
    if (!partial || has('credits') || has('creditHours'))
      out.credits = requireNumber(input.credits ?? input.creditHours ?? 3, 'Credits', { min: 0, max: 12 });
    if (!partial || has('capacity'))
      out.capacity = requireNumber(input.capacity ?? 40, 'Capacity', { min: 1, max: 500 });
    if (has('status')) out.status = requireEnum(input.status, 'Status', COURSE_STATUSES);
    else if (!partial) out.status = 'active';
    if (out.classGroup && out.classId === undefined) {
      const classes = await this.store.list('classes');
      out.classId = classes.find((c) => c.name === out.classGroup)?.id || null;
    }
    return out;
  }

  async listCourses(opts = {}, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const items = scope.courses
      .filter((c) => actor.role === 'admin' || scope.courseIds.has(c.id))
      .map((c) => this.#presentCourse(c, scope));
    return applyListQuery(items, opts, {
      searchFields: ['code', 'title', 'classGroup', 'room', 'teacherName'],
      filters: {
        classGroup: 'classGroup',
        classId: 'classId',
        teacherId: 'teacherId',
        status: 'status',
      },
      sortAllowlist: [
        'code',
        'title',
        'name',
        'classGroup',
        'credits',
        'creditHours',
        'capacity',
        'enrolledCount',
        'status',
      ],
      defaultSort: 'code',
    });
  }

  async getCourse(id, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const course = await this.#getOr404('courses', id, 'Course');
    this.#assertCourseVisible(scope, id);
    return {
      ...this.#presentCourse(course, scope),
      enrolments: scope.enrolments
        .filter((e) => e.courseId === id)
        .filter((e) => actor.role !== 'student' || e.studentId === actor.studentId)
        .map((e) => this.#presentEnrolment(e, scope)),
      timetable: scope.timetable
        .filter((t) => t.courseId === id && t.status === 'active')
        .map((t) => this.#presentTimetable(t, scope)),
    };
  }

  async createCourse(input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const data = await this.#courseInput(input);
    const existing = await this.store.list('courses');
    if (existing.some((c) => c.code === data.code && c.classGroup === data.classGroup)) {
      throw conflict(`Course ${data.code} already exists for class ${data.classGroup}.`);
    }
    const created = await this.store.create('courses', {
      id: randomUUID(),
      room: '',
      schedule: '',
      demo: false,
      ...data,
    });
    await this.#audit(
      actor,
      'course.create',
      'courses',
      created.id,
      `Created course ${created.code} - ${created.title}.`,
    );
    const scope = await this.#scope(actor);
    return this.#presentCourse(created, scope);
  }

  async updateCourse(id, input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const existing = await this.#getOr404('courses', id, 'Course');
    const data = await this.#courseInput(input, true);
    const code = data.code || existing.code;
    const classGroup = data.classGroup || existing.classGroup;
    const courses = await this.store.list('courses');
    if (courses.some((c) => c.id !== id && c.code === code && c.classGroup === classGroup)) {
      throw conflict(`Course ${code} already exists for class ${classGroup}.`);
    }
    if (data.capacity !== undefined) {
      const active = (await this.store.list('enrolments', { courseId: id })).filter(
        (e) => e.status === 'active',
      ).length;
      if (data.capacity < active) {
        throw conflict(`Capacity cannot be below the ${active} active enrolment(s).`);
      }
    }
    const updated = await this.store.update('courses', id, data);
    await this.#audit(actor, 'course.update', 'courses', id, `Updated course ${updated.code}.`);
    const scope = await this.#scope(actor);
    return this.#presentCourse(updated, scope);
  }

  async deleteCourse(id, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const course = await this.#getOr404('courses', id, 'Course');
    const [enrolments, timetable, assessments] = await Promise.all([
      this.store.list('enrolments', { courseId: id }),
      this.store.list('timetableEntries', { courseId: id }),
      this.store.list('assessments', { courseId: id }),
    ]);
    if (enrolments.length || timetable.length || assessments.length) {
      throw conflict(
        'Cannot delete a course with enrolments, timetable entries or assessments. Set status to inactive instead.',
      );
    }
    await this.store.remove('courses', id);
    await this.#audit(actor, 'course.delete', 'courses', id, `Deleted course ${course.code}.`);
    return { deleted: true, id };
  }

  // ---------- enrolments ----------
  #presentEnrolment(enrolment, scope) {
    const student = scope.studentsById.get(enrolment.studentId);
    const course = scope.coursesById.get(enrolment.courseId);
    return {
      ...enrolment,
      studentName: student?.name || 'Unknown student',
      rollNumber: student?.rollNumber || '',
      courseCode: course?.code || '',
      courseTitle: course?.title || '',
      courseName: course?.title || '',
      classGroup: course?.classGroup || student?.classGroup || '',
    };
  }

  async #assertEnrolmentCapacity(courseId, excludeId = null) {
    const course = await this.#getOr404('courses', courseId, 'Course');
    const active = (await this.store.list('enrolments', { courseId })).filter(
      (e) => e.status === 'active' && e.id !== excludeId,
    ).length;
    if (active >= course.capacity) {
      throw conflict(`Course ${course.code} is full (capacity ${course.capacity}).`);
    }
    return course;
  }

  async listEnrolments(opts = {}, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const items = scope.enrolments
      .filter(
        (e) =>
          actor.role === 'admin' ||
          (actor.role === 'teacher' && scope.courseIds.has(e.courseId)) ||
          (actor.role === 'student' && e.studentId === actor.studentId),
      )
      .map((e) => this.#presentEnrolment(e, scope));
    return applyListQuery(items, opts, {
      searchFields: ['studentName', 'rollNumber', 'courseCode', 'courseTitle'],
      filters: { studentId: 'studentId', courseId: 'courseId', status: 'status' },
      sortAllowlist: ['studentName', 'courseCode', 'status', 'enrolledAt'],
      defaultSort: 'studentName',
    });
  }

  async getEnrolment(id, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const enrolment = await this.#getOr404('enrolments', id, 'Enrolment');
    if (actor.role === 'teacher') this.#assertCourseVisible(scope, enrolment.courseId);
    if (actor.role === 'student' && enrolment.studentId !== actor.studentId) {
      throw forbidden('You do not have access to this enrolment.');
    }
    return this.#presentEnrolment(enrolment, scope);
  }

  async createEnrolment(input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const studentId = requireString(input.studentId, 'Student', { min: 1 });
    const courseId = requireString(input.courseId, 'Course', { min: 1 });
    const student = await this.#getOr404('students', studentId, 'Student');
    const status = input.status === undefined ? 'active' : requireEnum(input.status, 'Status', ENROLMENT_STATUSES);
    const existing = await this.store.list('enrolments', { studentId });
    if (status === 'active' && existing.some((e) => e.courseId === courseId && e.status === 'active')) {
      throw conflict('Student is already actively enrolled in this course.');
    }
    const course =
      status === 'active'
        ? await this.#assertEnrolmentCapacity(courseId)
        : await this.#getOr404('courses', courseId, 'Course');
    const created = await this.store.create('enrolments', {
      id: randomUUID(),
      studentId,
      courseId,
      status,
      enrolledAt: input.enrolledAt ? requireDate(input.enrolledAt, 'Enrolled date') : todayISO(),
      demo: false,
    });
    await this.#audit(
      actor,
      'enrolment.create',
      'enrolments',
      created.id,
      `Enrolled ${student.name} in ${course.code}.`,
    );
    const scope = await this.#scope(actor);
    return this.#presentEnrolment(created, scope);
  }

  async updateEnrolment(id, input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const existing = await this.#getOr404('enrolments', id, 'Enrolment');
    const patch = {};
    if (input.status !== undefined) {
      patch.status = requireEnum(input.status, 'Status', ENROLMENT_STATUSES);
    }
    if (input.enrolledAt !== undefined) patch.enrolledAt = requireDate(input.enrolledAt, 'Enrolled date');
    if (patch.status === 'active' && existing.status !== 'active') {
      const dupes = await this.store.list('enrolments', { studentId: existing.studentId });
      if (dupes.some((e) => e.id !== id && e.courseId === existing.courseId && e.status === 'active')) {
        throw conflict('Student is already actively enrolled in this course.');
      }
      await this.#assertEnrolmentCapacity(existing.courseId, id);
    }
    const updated = await this.store.update('enrolments', id, patch);
    await this.#audit(
      actor,
      patch.status && patch.status !== existing.status ? 'enrolment.status' : 'enrolment.update',
      'enrolments',
      id,
      `Updated enrolment ${id}${patch.status ? ` (status ${existing.status} -> ${patch.status})` : ''}.`,
    );
    const scope = await this.#scope(actor);
    return this.#presentEnrolment(updated, scope);
  }

  async deleteEnrolment(id, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    await this.#getOr404('enrolments', id, 'Enrolment');
    await this.store.remove('enrolments', id);
    await this.#audit(actor, 'enrolment.delete', 'enrolments', id, `Deleted enrolment ${id}.`);
    return { deleted: true, id };
  }

  // ---------- attendance ----------
  async getAttendance(opts = {}, actor = SYSTEM_ACTOR) {
    // Backward compatible: getAttendance('2026-01-05') still works.
    const query = typeof opts === 'string' ? { date: opts } : opts || {};
    const date = requireDate(query.date || todayISO());
    const scope = await this.#scope(actor);
    const records = (await this.store.list('attendance', { date }))
      .filter((r) => !query.courseId || r.courseId === query.courseId)
      .filter((r) => !query.classId || r.classId === query.classId);

    let students;
    if (query.studentId) {
      this.#assertStudentVisible(scope, query.studentId);
      students = [await this.#getOr404('students', query.studentId, 'Student')];
    } else if (query.courseId) {
      this.#assertCourseVisible(scope, query.courseId);
      const enrolledIds = new Set(
        scope.enrolments.filter((e) => e.courseId === query.courseId && e.status === 'active').map((e) => e.studentId),
      );
      students = scope.students.filter((s) => enrolledIds.has(s.id) && s.status === 'active');
      if (actor.role === 'student') students = students.filter((s) => s.id === actor.studentId);
    } else if (query.classId) {
      this.#assertClassVisible(scope, query.classId);
      students = scope.students.filter((s) => s.classId === query.classId && s.status === 'active');
      if (actor.role === 'student') students = students.filter((s) => s.id === actor.studentId);
      if (actor.role === 'teacher') students = students.filter((s) => scope.studentIds.has(s.id));
    } else {
      students = scope.students.filter((s) => s.status === 'active' && this.#canSeeStudent(scope, s.id));
    }

    const rows = students
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((s) => {
        const record = records.find((r) => r.studentId === s.id) || null;
        return {
          studentId: s.id,
          rollNumber: s.rollNumber || '',
          name: s.name,
          classId: s.classId,
          classGroup: s.classGroup,
          program: s.program,
          courseId: record?.courseId || query.courseId || null,
          attendanceId: record?.id || null,
          status: record?.status || null,
          note: record?.note || '',
        };
      });
    return {
      date,
      courseId: query.courseId || null,
      classId: query.classId || null,
      rows,
      summary: summariseAttendance(rows),
      demo: this.demo,
    };
  }

  async markAttendance(input = {}, actor = SYSTEM_ACTOR) {
    if (actor.role === 'student') throw forbidden('Students cannot mark attendance.');
    const date = requireDate(input.date || todayISO());
    const courseId = input.courseId || null;
    const classId = input.classId || null;
    const records = input.records || input.results;
    if (!Array.isArray(records) || records.length === 0) {
      throw badRequest('Provide at least one attendance record.');
    }
    if (records.length > 500) throw badRequest('Mark at most 500 attendance records at once.');
    const scope = await this.#scope(actor);
    if (courseId) {
      await this.#getOr404('courses', courseId, 'Course');
      this.#assertCourseVisible(scope, courseId);
    }
    if (classId) {
      await this.#getOr404('classes', classId, 'Class');
      this.#assertClassVisible(scope, classId);
    }

    // Validate everything before writing anything.
    const validated = [];
    for (const record of records) {
      const status = requireEnum(record?.status, 'Attendance status', ATTENDANCE_STATUSES);
      const student = await this.#getOr404('students', record?.studentId, 'Student');
      if (actor.role === 'teacher' && !scope.studentIds.has(student.id)) {
        throw forbidden('Teachers can only mark attendance for their assigned students.');
      }
      validated.push({
        student,
        status,
        note: record.note === undefined ? undefined : optionalString(record.note, 'Note', { max: 240 }),
      });
    }

    const existing = await this.store.list('attendance', { date });
    let created = 0;
    let corrected = 0;
    for (const { student, status, note } of validated) {
      const found =
        existing.find(
          (r) =>
            r.studentId === student.id &&
            (courseId ? r.courseId === courseId : true) &&
            (classId ? r.classId === classId || !r.classId : true),
        ) || existing.find((r) => r.studentId === student.id);
      if (found) {
        const patch = {
          status,
          courseId: courseId ?? found.courseId ?? null,
          classId: classId ?? found.classId ?? student.classId ?? null,
          markedBy: actor.id,
        };
        if (note !== undefined) patch.note = note;
        if (found.status !== status) {
          corrected += 1;
          await this.#audit(
            actor,
            'attendance.correction',
            'attendance',
            found.id,
            `Corrected attendance for ${student.name} on ${date}: ${found.status} -> ${status}.`,
          );
        }
        await this.store.update('attendance', found.id, patch);
      } else {
        const record = await this.store.create('attendance', {
          id: randomUUID(),
          studentId: student.id,
          date,
          courseId,
          classId: classId || student.classId || null,
          status,
          note: note || '',
          markedBy: actor.id,
          demo: false,
        });
        existing.push(record);
        created += 1;
      }
    }
    await this.#audit(
      actor,
      'attendance.mark',
      'attendance',
      date,
      `Marked attendance for ${validated.length} student(s) on ${date} (${created} new, ${corrected} corrected).`,
    );
    return this.getAttendance({ date, courseId: courseId || undefined, classId: classId || undefined }, actor);
  }

  async attendanceOverview(opts = {}, actor = SYSTEM_ACTOR) {
    const days = typeof opts === 'number' ? opts : Number(opts.days || 7);
    const scope = await this.#scope(actor);
    const records = (await this.store.list('attendance'))
      .filter((r) => this.#canSeeStudent(scope, r.studentId))
      .filter((r) => !opts.courseId || r.courseId === opts.courseId)
      .filter((r) => !opts.classId || r.classId === opts.classId)
      .filter((r) => !opts.studentId || r.studentId === opts.studentId);
    if (opts.studentId) this.#assertStudentVisible(scope, opts.studentId);
    const byDate = new Map();
    for (const record of records) {
      if (!byDate.has(record.date)) byDate.set(record.date, []);
      byDate.get(record.date).push(record);
    }
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-Math.max(1, Math.min(days || 7, 90)))
      .map(([date, rows]) => ({ date, ...summariseAttendance(rows) }));
  }

  async attendanceSummary(opts = {}, actor = SYSTEM_ACTOR) {
    const studentId = opts.studentId || (actor.role === 'student' ? actor.studentId : null);
    if (!studentId) throw badRequest('studentId is required.');
    const scope = await this.#scope(actor);
    this.#assertStudentVisible(scope, studentId);
    const student = await this.#getOr404('students', studentId, 'Student');
    const records = await this.store.list('attendance', { studentId });
    const byCourse = {};
    for (const record of records) {
      const key = record.courseId || 'general';
      if (!byCourse[key]) byCourse[key] = [];
      byCourse[key].push(record);
    }
    return {
      studentId,
      studentName: student.name,
      rollNumber: student.rollNumber || '',
      ...summariseAttendance(records),
      byCourse: Object.entries(byCourse).map(([courseId, rows]) => ({
        courseId: courseId === 'general' ? null : courseId,
        courseCode: scope.coursesById.get(courseId)?.code || '',
        ...summariseAttendance(rows),
      })),
      recent: [...records].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14),
    };
  }

  async exportAttendanceCsv(opts = {}, actor = SYSTEM_ACTOR) {
    if (actor.role === 'student') throw forbidden('Students cannot export attendance.');
    const scope = await this.#scope(actor);
    const records = (await this.store.list('attendance'))
      .filter((r) => this.#canSeeStudent(scope, r.studentId))
      .filter((r) => !opts.date || r.date === opts.date)
      .filter((r) => !opts.courseId || r.courseId === opts.courseId)
      .filter((r) => !opts.classId || r.classId === opts.classId)
      .sort((a, b) => a.date.localeCompare(b.date));
    return toCsv(
      ['date', 'roll_number', 'student_name', 'class_group', 'course_code', 'status', 'note', 'data_notice'],
      records.map((r) => {
        const student = scope.studentsById.get(r.studentId);
        return [
          r.date,
          student?.rollNumber || '',
          student?.name || r.studentId,
          student?.classGroup || '',
          scope.coursesById.get(r.courseId)?.code || '',
          r.status,
          r.note || '',
          this.#notice(),
        ];
      }),
    );
  }

  // ---------- fees ----------
  #presentInvoice(invoice, scope) {
    const student = scope.studentsById.get(invoice.studentId);
    const total = roundMoney(invoice.total ?? invoice.amount ?? 0);
    const paidAmount = roundMoney(invoice.paidAmount ?? (invoice.status === 'paid' ? total : 0));
    const balance = roundMoney(invoice.balance ?? Math.max(0, total - paidAmount));
    const baseStatus =
      invoice.status === 'void' ? 'void' : balance <= 0 && total > 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
    const overdue =
      (baseStatus === 'unpaid' || baseStatus === 'partial') && invoice.dueDate && invoice.dueDate < todayISO();
    return {
      ...invoice,
      subtotal: roundMoney(invoice.subtotal ?? total),
      discount: roundMoney(invoice.discount ?? 0),
      fine: roundMoney(invoice.fine ?? 0),
      total,
      amount: total, // legacy alias
      paidAmount,
      balance,
      baseStatus,
      status: overdue ? 'overdue' : baseStatus,
      overdue,
      studentName: student?.name || 'Unknown student',
      rollNumber: student?.rollNumber || '',
      classGroup: student?.classGroup || '',
      classId: student?.classId || null,
    };
  }

  #reconcileInvoice({ subtotal, discount, fine, paidAmount, voided }) {
    const total = roundMoney(subtotal - discount + fine);
    if (total <= 0) throw badRequest('Invoice total must be greater than zero after discount and fine.');
    if (paidAmount > total) throw conflict('Invoice total cannot be less than the amount already paid.');
    const balance = roundMoney(total - paidAmount);
    const status = voided ? 'void' : balance <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
    return { total, balance, status };
  }

  async listFeeInvoices(opts = {}, actor = SYSTEM_ACTOR) {
    if (actor.role === 'teacher') throw forbidden('Teachers do not have access to fee records.');
    const scope = await this.#scope(actor);
    const items = (await this.store.list('feeInvoices'))
      .map((i) => this.#presentInvoice(i, scope))
      .filter((i) => actor.role === 'admin' || i.studentId === actor.studentId);
    return applyListQuery(items, opts, {
      searchFields: ['title', 'studentName', 'rollNumber', 'classGroup', 'status'],
      filters: {
        studentId: 'studentId',
        status: (item, value) => (value === 'overdue' ? item.overdue : item.baseStatus === value),
      },
      sortAllowlist: ['issuedAt', 'dueDate', 'total', 'balance', 'status', 'studentName', 'title'],
      defaultSort: 'issuedAt',
      defaultOrder: 'desc',
    });
  }

  // Legacy alias (older clients/tests).
  async listInvoices(opts = {}, actor = SYSTEM_ACTOR) {
    return this.listFeeInvoices(opts, actor);
  }

  async getFeeInvoice(id, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const invoice = await this.#getOr404('feeInvoices', id, 'Fee invoice');
    this.#assertFeeAccess(scope, invoice.studentId);
    const payments = await this.listFeePayments(id, actor);
    return { ...this.#presentInvoice(invoice, scope), payments };
  }

  async createFeeInvoice(input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const studentId = requireString(input.studentId, 'Student', { min: 1 });
    const student = await this.#getOr404('students', studentId, 'Student');
    const subtotal = requireMoney(input.subtotal ?? input.amount, 'Amount', { min: 0.01 });
    const discount = input.discount === undefined ? 0 : requireMoney(input.discount, 'Discount');
    const fine = input.fine === undefined ? 0 : requireMoney(input.fine, 'Fine');
    const paidAmount = input.paidAmount === undefined ? 0 : requireMoney(input.paidAmount, 'Paid amount');
    const { total, balance, status } = this.#reconcileInvoice({
      subtotal,
      discount,
      fine,
      paidAmount,
      voided: false,
    });
    const invoice = await this.store.create('feeInvoices', {
      id: randomUUID(),
      studentId,
      title: requireString(input.title, 'Invoice title'),
      subtotal,
      discount,
      fine,
      total,
      amount: total,
      paidAmount,
      balance,
      status,
      dueDate: requireDate(input.dueDate, 'Due date'),
      issuedAt: input.issuedAt ? requireDate(input.issuedAt, 'Issued date') : todayISO(),
      paidAt: status === 'paid' ? todayISO() : null,
      notes: optionalString(input.notes, 'Notes', { max: 500 }),
      demo: false,
    });
    if (paidAmount > 0) {
      await this.#recordPayment(
        invoice,
        {
          amount: paidAmount,
          method: input.paymentMethod || 'other',
          reference: input.paymentReference || 'Initial payment',
          paidAt: input.paidAt || todayISO(),
        },
        actor,
      );
    }
    await this.#audit(
      actor,
      'fee.create',
      'feeInvoices',
      invoice.id,
      `Created fee invoice "${invoice.title}" (${money(total)}) for ${student.name}.`,
    );
    const scope = await this.#scope(actor);
    return this.#presentInvoice(await this.store.get('feeInvoices', invoice.id), scope);
  }

  async createInvoice(input = {}, actor = SYSTEM_ACTOR) {
    return this.createFeeInvoice(input, actor);
  }

  async updateFeeInvoice(id, input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const existing = await this.#getOr404('feeInvoices', id, 'Fee invoice');
    const patch = {};
    if (input.title !== undefined) patch.title = requireString(input.title, 'Invoice title');
    if (input.dueDate !== undefined) patch.dueDate = requireDate(input.dueDate, 'Due date');
    if (input.issuedAt !== undefined) patch.issuedAt = requireDate(input.issuedAt, 'Issued date');
    if (input.notes !== undefined) patch.notes = optionalString(input.notes, 'Notes', { max: 500 });
    if (input.studentId !== undefined && input.studentId !== existing.studentId) {
      throw badRequest('An invoice cannot be moved to another student. Void it and create a new one.');
    }
    const subtotal =
      input.subtotal !== undefined || input.amount !== undefined
        ? requireMoney(input.subtotal ?? input.amount, 'Amount', { min: 0.01 })
        : roundMoney(existing.subtotal ?? existing.total ?? existing.amount ?? 0);
    const discount =
      input.discount !== undefined ? requireMoney(input.discount, 'Discount') : roundMoney(existing.discount ?? 0);
    const fine = input.fine !== undefined ? requireMoney(input.fine, 'Fine') : roundMoney(existing.fine ?? 0);
    let voided = existing.status === 'void';
    if (input.status !== undefined) {
      const requested = requireEnum(input.status, 'Status', INVOICE_STATUSES);
      if (requested === 'paid' && roundMoney(existing.balance ?? 0) > 0) {
        throw badRequest('Record a payment to mark this invoice paid; status is reconciled from payments.');
      }
      if (requested === 'overdue' || requested === 'partial') {
        throw badRequest(`Status "${requested}" is computed from due date and payments and cannot be set directly.`);
      }
      voided = requested === 'void';
    }
    const paidAmount = roundMoney(existing.paidAmount ?? 0);
    const reconciled = this.#reconcileInvoice({ subtotal, discount, fine, paidAmount, voided });
    Object.assign(patch, {
      subtotal,
      discount,
      fine,
      total: reconciled.total,
      amount: reconciled.total,
      balance: reconciled.balance,
      status: reconciled.status,
      paidAt: reconciled.status === 'paid' ? existing.paidAt || todayISO() : existing.paidAt || null,
    });
    const updated = await this.store.update('feeInvoices', id, patch);
    await this.#audit(
      actor,
      voided && existing.status !== 'void' ? 'fee.void' : 'fee.update',
      'feeInvoices',
      id,
      `Updated fee invoice "${updated.title}" (${money(updated.total)}, status ${updated.status}).`,
    );
    const scope = await this.#scope(actor);
    return this.#presentInvoice(updated, scope);
  }

  async deleteFeeInvoice(id, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const invoice = await this.#getOr404('feeInvoices', id, 'Fee invoice');
    const payments = await this.store.list('feePayments', { invoiceId: id });
    if (payments.length) {
      throw conflict('Cannot delete an invoice with recorded payments. Void it instead.');
    }
    await this.store.remove('feeInvoices', id);
    await this.#audit(actor, 'fee.delete', 'feeInvoices', id, `Deleted fee invoice "${invoice.title}".`);
    return { deleted: true, id };
  }

  async deleteInvoice(id, actor = SYSTEM_ACTOR) {
    return this.deleteFeeInvoice(id, actor);
  }

  async #recordPayment(invoice, { amount, method, reference, paidAt }, actor) {
    const payments = await this.store.list('feePayments');
    const used = new Set(payments.map((p) => p.receiptNumber));
    let receiptNumber;
    do {
      receiptNumber = `RCPT-${todayISO().replaceAll('-', '')}-${randomUUID().slice(0, 6).toUpperCase()}`;
    } while (used.has(receiptNumber));
    return this.store.create('feePayments', {
      id: randomUUID(),
      invoiceId: invoice.id,
      studentId: invoice.studentId,
      amount: roundMoney(amount),
      method,
      reference: reference || '',
      receiptNumber,
      paidAt,
      recordedBy: actor.id,
      demo: false,
    });
  }

  async listFeePayments(invoiceId, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const invoice = await this.#getOr404('feeInvoices', invoiceId, 'Fee invoice');
    this.#assertFeeAccess(scope, invoice.studentId);
    const payments = await this.store.list('feePayments', { invoiceId });
    return payments.sort((a, b) => String(a.paidAt).localeCompare(String(b.paidAt)));
  }

  async addFeePayment(invoiceId, input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const invoice = await this.#getOr404('feeInvoices', invoiceId, 'Fee invoice');
    if (invoice.status === 'void') throw conflict('Cannot record a payment against a void invoice.');
    const amount = requireMoney(input.amount, 'Payment amount', { min: 0.01 });
    const method = input.method === undefined ? 'cash' : requireEnum(input.method, 'Payment method', PAYMENT_METHODS);
    const balance = roundMoney(
      invoice.balance ?? Math.max(0, (invoice.total ?? invoice.amount ?? 0) - (invoice.paidAmount ?? 0)),
    );
    if (balance <= 0) throw conflict('This invoice is already paid.');
    if (amount > balance) {
      throw conflict(`Payment of ${money(amount)} exceeds the outstanding balance of ${money(balance)}.`);
    }
    const payment = await this.#recordPayment(
      invoice,
      {
        amount,
        method,
        reference: optionalString(input.reference, 'Reference', { max: 120 }),
        paidAt: input.paidAt ? requireDate(input.paidAt, 'Paid date') : todayISO(),
      },
      actor,
    );
    const paidAmount = roundMoney((invoice.paidAmount ?? 0) + amount);
    const reconciled = this.#reconcileInvoice({
      subtotal: roundMoney(invoice.subtotal ?? invoice.total ?? invoice.amount ?? 0),
      discount: roundMoney(invoice.discount ?? 0),
      fine: roundMoney(invoice.fine ?? 0),
      paidAmount,
      voided: false,
    });
    const updated = await this.store.update('feeInvoices', invoiceId, {
      paidAmount,
      total: reconciled.total,
      amount: reconciled.total,
      balance: reconciled.balance,
      status: reconciled.status,
      paidAt: reconciled.status === 'paid' ? payment.paidAt : invoice.paidAt || null,
    });
    await this.#audit(
      actor,
      'fee.payment',
      'feeInvoices',
      invoiceId,
      `Recorded ${money(amount)} payment (${payment.receiptNumber}) for "${invoice.title}"; balance ${money(reconciled.balance)}.`,
    );
    const scope = await this.#scope(actor);
    return { payment, invoice: this.#presentInvoice(updated, scope) };
  }

  /** Legacy one-click pay: settles the full outstanding balance. */
  async payInvoice(id, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const invoice = await this.#getOr404('feeInvoices', id, 'Invoice');
    if (invoice.status === 'void') throw conflict('This invoice is void.');
    const balance = roundMoney(
      invoice.balance ?? Math.max(0, (invoice.total ?? invoice.amount ?? 0) - (invoice.paidAmount ?? 0)),
    );
    if (balance <= 0) throw conflict('This invoice is already paid.');
    const { invoice: updated } = await this.addFeePayment(id, { amount: balance, method: 'other' }, actor);
    return updated;
  }

  async exportFeeInvoicesCsv(opts = {}, actor = SYSTEM_ACTOR) {
    const invoices = await this.listFeeInvoices({ q: opts.q, status: opts.status, studentId: opts.studentId }, actor);
    return toCsv(
      [
        'id',
        'title',
        'roll_number',
        'student_name',
        'class_group',
        'subtotal_pkr',
        'discount_pkr',
        'fine_pkr',
        'total_pkr',
        'paid_pkr',
        'balance_pkr',
        'status',
        'overdue',
        'due_date',
        'issued_at',
        'paid_at',
        'data_notice',
      ],
      invoices.map((i) => [
        i.id,
        i.title,
        i.rollNumber,
        i.studentName,
        i.classGroup,
        i.subtotal,
        i.discount,
        i.fine,
        i.total,
        i.paidAmount,
        i.balance,
        i.status,
        i.overdue ? 'yes' : 'no',
        i.dueDate,
        i.issuedAt,
        i.paidAt,
        this.#notice(),
      ]),
    );
  }

  async exportInvoicesCsv(opts = {}, actor = SYSTEM_ACTOR) {
    return this.exportFeeInvoicesCsv(opts, actor);
  }

  // ---------- timetable ----------
  #presentTimetable(entry, scope) {
    const course = scope.coursesById.get(entry.courseId);
    return {
      ...entry,
      courseCode: course?.code || '',
      courseTitle: course?.title || '',
      courseName: course?.title || '',
      classGroup: scope.classesById.get(entry.classId)?.name || course?.classGroup || '',
      teacherName: scope.teachersById.get(entry.teacherId)?.name || 'Unassigned',
      className: scope.classesById.get(entry.classId)?.name || course?.classGroup || '',
    };
  }

  #normalizeDay(value) {
    const text = requireString(value, 'Day of week', { min: 3, max: 9 }).toLowerCase();
    const day = DAYS.find((d) => d.toLowerCase() === text.slice(0, 3));
    if (!day) throw badRequest(`Day of week must be one of: ${DAYS.join(', ')}.`);
    return day;
  }

  async #timetableInput(input, partial = false, existing = null) {
    const out = {};
    const has = (k) => input[k] !== undefined;
    let course = existing ? await this.store.get('courses', existing.courseId) : null;
    if (!partial || has('courseId')) {
      out.courseId = requireString(input.courseId, 'Course', { min: 1 });
      course = await this.#getOr404('courses', out.courseId, 'Course');
    }
    if (has('classId') && input.classId) {
      const cls = await this.#getOr404('classes', input.classId, 'Class');
      out.classId = cls.id;
    } else if (!partial) {
      out.classId = course?.classId || null;
    }
    if (!partial || has('teacherId')) {
      out.teacherId = input.teacherId ? requireString(input.teacherId, 'Teacher', { min: 1 }) : course?.teacherId;
      if (!out.teacherId) throw badRequest('Teacher is required.');
      await this.#getOr404('teachers', out.teacherId, 'Teacher');
    }
    if (!partial || has('room')) {
      out.room = input.room !== undefined ? optionalString(input.room, 'Room', { max: 60 }) : course?.room || '';
    }
    if (!partial || has('dayOfWeek')) out.dayOfWeek = this.#normalizeDay(input.dayOfWeek);
    if (!partial || has('startTime')) out.startTime = requireTime(input.startTime, 'Start time');
    if (!partial || has('endTime')) out.endTime = requireTime(input.endTime, 'End time');
    const start = out.startTime || existing?.startTime;
    const end = out.endTime || existing?.endTime;
    if (start && end && end <= start) throw badRequest('End time must be after start time.');
    if (has('term')) out.term = optionalString(input.term, 'Term', { max: 60 });
    else if (!partial) out.term = 'Current term';
    if (has('status')) out.status = requireEnum(input.status, 'Status', CLASS_STATUSES);
    else if (!partial) out.status = 'active';
    return out;
  }

  async #assertNoTimetableConflict(candidate, excludeId = null) {
    if (candidate.status !== 'active') return;
    const entries = await this.store.list('timetableEntries');
    const overlaps = (entry) =>
      entry.dayOfWeek === candidate.dayOfWeek &&
      candidate.startTime < entry.endTime &&
      entry.startTime < candidate.endTime;
    for (const entry of entries) {
      if (entry.id === excludeId || entry.status !== 'active' || !overlaps(entry)) continue;
      const when = `${candidate.dayOfWeek} ${candidate.startTime}-${candidate.endTime}`;
      if (entry.teacherId === candidate.teacherId) {
        throw conflict(`Timetable conflict: teacher is already scheduled on ${when}.`);
      }
      if (candidate.room && entry.room && entry.room.trim().toLowerCase() === candidate.room.trim().toLowerCase()) {
        throw conflict(`Timetable conflict: room "${candidate.room}" is already booked on ${when}.`);
      }
      if (candidate.classId && entry.classId === candidate.classId) {
        throw conflict(`Timetable conflict: class is already scheduled on ${when}.`);
      }
    }
  }

  async listTimetable(opts = {}, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    if (actor.role === 'teacher' && opts.teacherId && opts.teacherId !== actor.teacherId) {
      throw forbidden('Teachers can only view their own timetable.');
    }
    if (actor.role === 'student' && opts.studentId && opts.studentId !== actor.studentId) {
      throw forbidden('Students can only view their own timetable.');
    }
    let items = scope.timetable.filter(
      (t) =>
        actor.role === 'admin' ||
        (actor.role === 'teacher' && t.teacherId === actor.teacherId) ||
        (actor.role === 'student' && (scope.courseIds.has(t.courseId) || scope.classIds.has(t.classId))),
    );
    if (opts.studentId) {
      const studentCourseIds = new Set(
        scope.enrolments.filter((e) => e.studentId === opts.studentId && e.status === 'active').map((e) => e.courseId),
      );
      const student = scope.studentsById.get(opts.studentId);
      items = items.filter((t) => studentCourseIds.has(t.courseId) || (student && t.classId === student.classId));
    }
    const presented = items.map((t) => this.#presentTimetable(t, scope));
    return applyListQuery(presented, opts, {
      searchFields: ['courseCode', 'courseTitle', 'teacherName', 'className', 'room'],
      filters: {
        teacherId: 'teacherId',
        classId: 'classId',
        courseId: 'courseId',
        dayOfWeek: (item, value) => item.dayOfWeek === this.#normalizeDay(value),
        status: 'status',
      },
      sortAllowlist: ['dayOfWeek', 'startTime', 'courseCode', 'teacherName', 'className'],
      defaultSort: 'startTime',
    });
  }

  async getTimetableEntry(id, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const entry = await this.#getOr404('timetableEntries', id, 'Timetable entry');
    if (actor.role === 'teacher' && entry.teacherId !== actor.teacherId) {
      throw forbidden('You do not have access to this timetable entry.');
    }
    if (actor.role === 'student' && !scope.courseIds.has(entry.courseId) && !scope.classIds.has(entry.classId)) {
      throw forbidden('You do not have access to this timetable entry.');
    }
    return this.#presentTimetable(entry, scope);
  }

  async createTimetableEntry(input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const data = await this.#timetableInput(input);
    await this.#assertNoTimetableConflict(data);
    const created = await this.store.create('timetableEntries', {
      id: randomUUID(),
      demo: false,
      ...data,
    });
    await this.#audit(
      actor,
      'timetable.create',
      'timetableEntries',
      created.id,
      `Scheduled ${created.dayOfWeek} ${created.startTime}-${created.endTime} in ${created.room || 'no room'}.`,
    );
    const scope = await this.#scope(actor);
    return this.#presentTimetable(created, scope);
  }

  async updateTimetableEntry(id, input = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const existing = await this.#getOr404('timetableEntries', id, 'Timetable entry');
    const data = await this.#timetableInput(input, true, existing);
    await this.#assertNoTimetableConflict({ ...existing, ...data }, id);
    const updated = await this.store.update('timetableEntries', id, data);
    await this.#audit(
      actor,
      'timetable.update',
      'timetableEntries',
      id,
      `Updated timetable entry ${updated.dayOfWeek} ${updated.startTime}-${updated.endTime}.`,
    );
    const scope = await this.#scope(actor);
    return this.#presentTimetable(updated, scope);
  }

  async deleteTimetableEntry(id, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    await this.#getOr404('timetableEntries', id, 'Timetable entry');
    await this.store.remove('timetableEntries', id);
    await this.#audit(actor, 'timetable.delete', 'timetableEntries', id, `Deleted timetable entry ${id}.`);
    return { deleted: true, id };
  }

  // ---------- assessments & results ----------
  #presentAssessment(assessment, scope, results = []) {
    const course = scope.coursesById.get(assessment.courseId);
    return {
      ...assessment,
      courseCode: course?.code || '',
      courseTitle: course?.title || '',
      courseName: course?.title || '',
      assessmentDate: assessment.date,
      classGroup: scope.classesById.get(assessment.classId)?.name || course?.classGroup || '',
      published: assessment.status === 'published',
      className: scope.classesById.get(assessment.classId)?.name || course?.classGroup || '',
      resultCount: results.filter((r) => r.assessmentId === assessment.id).length,
    };
  }

  #presentResult(result, scope, assessmentsById) {
    const assessment = assessmentsById.get(result.assessmentId);
    const student = scope.studentsById.get(result.studentId);
    return {
      ...result,
      studentName: student?.name || 'Unknown student',
      rollNumber: student?.rollNumber || '',
      assessmentTitle: assessment?.title || '',
      assessmentDate: assessment?.date || null,
      courseName: scope.coursesById.get(result.courseId)?.title || '',
      assessmentStatus: assessment?.status || '',
      courseCode: scope.coursesById.get(result.courseId)?.code || '',
      totalMarks: assessment?.totalMarks ?? null,
      passingMarks: assessment?.passingMarks ?? null,
    };
  }

  #assertAssessmentWrite(scope, courseId) {
    if (scope.actor.role === 'admin') return;
    if (scope.actor.role === 'teacher' && scope.courseIds.has(courseId)) return;
    throw forbidden('Only an admin or the assigned teacher can manage this assessment.');
  }

  async #assessmentInput(input, partial = false, existing = null) {
    const out = {};
    const has = (k) => input[k] !== undefined;
    let course = existing ? await this.store.get('courses', existing.courseId) : null;
    if (!partial || has('courseId')) {
      out.courseId = requireString(input.courseId, 'Course', { min: 1 });
      course = await this.#getOr404('courses', out.courseId, 'Course');
    }
    if (has('classId') && input.classId) {
      const cls = await this.#getOr404('classes', input.classId, 'Class');
      out.classId = cls.id;
    } else if (!partial) {
      out.classId = course?.classId || null;
    }
    if (!partial || has('title')) out.title = requireString(input.title, 'Assessment title');
    if (!partial || has('type')) {
      out.type = requireEnum(input.type || 'quiz', 'Assessment type', ASSESSMENT_TYPES);
    }
    if (!partial || has('totalMarks')) {
      out.totalMarks = requireNumber(input.totalMarks ?? 100, 'Total marks', { min: 1, max: 1000 });
    }
    if (!partial || has('passingMarks')) {
      out.passingMarks = requireNumber(input.passingMarks ?? 40, 'Passing marks', { min: 0, max: 1000 });
    }
    const total = out.totalMarks ?? existing?.totalMarks;
    const passing = out.passingMarks ?? existing?.passingMarks;
    if (total !== undefined && passing !== undefined && passing > total) {
      throw badRequest('Passing marks cannot exceed total marks.');
    }
    if (!partial || has('date') || has('assessmentDate'))
      out.date = requireDate(input.date || input.assessmentDate || todayISO(), 'Assessment date');
    if (has('status')) out.status = requireEnum(input.status, 'Status', ASSESSMENT_STATUSES);
    else if (!partial) out.status = 'draft';
    return out;
  }

  async listAssessments(opts = {}, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const results = await this.store.list('results');
    const items = (await this.store.list('assessments'))
      .filter(
        (a) =>
          actor.role === 'admin' ||
          (actor.role === 'teacher' && scope.courseIds.has(a.courseId)) ||
          (actor.role === 'student' && a.status === 'published' && scope.courseIds.has(a.courseId)),
      )
      .map((a) => this.#presentAssessment(a, scope, results));
    return applyListQuery(items, opts, {
      searchFields: ['title', 'courseCode', 'courseTitle', 'type'],
      filters: { courseId: 'courseId', classId: 'classId', status: 'status', type: 'type' },
      sortAllowlist: ['date', 'assessmentDate', 'title', 'courseCode', 'totalMarks', 'status'],
      defaultSort: 'date',
      defaultOrder: 'desc',
    });
  }

  async getAssessment(id, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const assessment = await this.#getOr404('assessments', id, 'Assessment');
    if (actor.role === 'teacher') this.#assertCourseVisible(scope, assessment.courseId);
    if (actor.role === 'student' && (assessment.status !== 'published' || !scope.courseIds.has(assessment.courseId))) {
      throw forbidden('You do not have access to this assessment.');
    }
    const results = await this.listResults({ assessmentId: id }, actor);
    return { ...this.#presentAssessment(assessment, scope, results), results };
  }

  async createAssessment(input = {}, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const data = await this.#assessmentInput(input);
    this.#assertAssessmentWrite(scope, data.courseId);
    const created = await this.store.create('assessments', {
      id: randomUUID(),
      demo: false,
      ...data,
    });
    await this.#audit(
      actor,
      'assessment.create',
      'assessments',
      created.id,
      `Created ${created.status} assessment "${created.title}".`,
    );
    return this.#presentAssessment(created, scope, []);
  }

  async updateAssessment(id, input = {}, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const existing = await this.#getOr404('assessments', id, 'Assessment');
    this.#assertAssessmentWrite(scope, existing.courseId);
    const data = await this.#assessmentInput(input, true, existing);
    if (data.courseId && data.courseId !== existing.courseId) {
      this.#assertAssessmentWrite(scope, data.courseId);
    }
    const updated = await this.store.update('assessments', id, data);
    // Recalculate stored results if the marking scheme changed.
    if (data.totalMarks !== undefined || data.passingMarks !== undefined) {
      const results = await this.store.list('results', { assessmentId: id });
      for (const result of results) {
        await this.store.update(
          'results',
          result.id,
          calculateResult(result.marksObtained, updated.totalMarks, updated.passingMarks),
        );
      }
    }
    await this.#audit(actor, 'assessment.update', 'assessments', id, `Updated assessment "${updated.title}".`);
    const results = await this.store.list('results');
    return this.#presentAssessment(updated, scope, results);
  }

  async deleteAssessment(id, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const existing = await this.#getOr404('assessments', id, 'Assessment');
    this.#assertAssessmentWrite(scope, existing.courseId);
    const results = await this.store.list('results', { assessmentId: id });
    if (existing.status === 'published' && results.length) {
      throw conflict('Cannot delete a published assessment with results. Unpublish it first.');
    }
    for (const result of results) await this.store.remove('results', result.id);
    await this.store.remove('assessments', id);
    await this.#audit(
      actor,
      'assessment.delete',
      'assessments',
      id,
      `Deleted assessment "${existing.title}" and ${results.length} result(s).`,
    );
    return { deleted: true, id };
  }

  async publishAssessment(id, actor = SYSTEM_ACTOR, publish = true) {
    const scope = await this.#scope(actor);
    const existing = await this.#getOr404('assessments', id, 'Assessment');
    this.#assertAssessmentWrite(scope, existing.courseId);
    const status = publish ? 'published' : 'draft';
    const updated = await this.store.update('assessments', id, { status });
    await this.#audit(
      actor,
      publish ? 'results.publish' : 'results.unpublish',
      'assessments',
      id,
      `${publish ? 'Published' : 'Unpublished'} results for "${existing.title}".`,
    );
    const results = await this.store.list('results');
    return this.#presentAssessment(updated, scope, results);
  }

  async listResults(opts = {}, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const assessments = await this.store.list('assessments');
    const assessmentsById = byId(assessments);
    if (opts.studentId) this.#assertStudentVisible(scope, opts.studentId);
    if (opts.courseId && actor.role === 'teacher') this.#assertCourseVisible(scope, opts.courseId);
    const items = (await this.store.list('results'))
      .filter((r) => {
        const assessment = assessmentsById.get(r.assessmentId);
        if (actor.role === 'admin') return true;
        if (actor.role === 'teacher') return scope.courseIds.has(r.courseId);
        return r.studentId === actor.studentId && assessment?.status === 'published';
      })
      .map((r) => this.#presentResult(r, scope, assessmentsById));
    return applyListQuery(items, opts, {
      searchFields: ['studentName', 'rollNumber', 'assessmentTitle', 'courseCode', 'grade'],
      filters: { assessmentId: 'assessmentId', studentId: 'studentId', courseId: 'courseId' },
      sortAllowlist: ['studentName', 'marksObtained', 'percentage', 'grade', 'assessmentTitle'],
      defaultSort: 'studentName',
    });
  }

  async bulkResults(input = {}, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    const assessmentId = requireString(input.assessmentId, 'Assessment', { min: 1 });
    const assessment = await this.#getOr404('assessments', assessmentId, 'Assessment');
    this.#assertAssessmentWrite(scope, assessment.courseId);
    const records = input.records || input.results;
    if (!Array.isArray(records) || records.length === 0) {
      throw badRequest('Provide at least one result record.');
    }
    if (records.length > 500) throw badRequest('Enter at most 500 results at once.');

    const enrolledIds = new Set(
      scope.enrolments
        .filter((e) => e.courseId === assessment.courseId && e.status === 'active')
        .map((e) => e.studentId),
    );
    const validated = [];
    for (const record of records) {
      const student = await this.#getOr404('students', record?.studentId, 'Student');
      if (!enrolledIds.has(student.id) && student.classId !== assessment.classId) {
        throw badRequest(`${student.name} is not enrolled in this course.`);
      }
      const marksObtained = requireNumber(record.marksObtained, 'Marks obtained', {
        min: 0,
        max: assessment.totalMarks,
      });
      validated.push({
        student,
        marksObtained,
        remarks: record.remarks === undefined ? undefined : optionalString(record.remarks, 'Remarks', { max: 240 }),
      });
    }

    const existing = await this.store.list('results', { assessmentId });
    const saved = [];
    for (const { student, marksObtained, remarks } of validated) {
      const calculated = calculateResult(marksObtained, assessment.totalMarks, assessment.passingMarks);
      const found = existing.find((r) => r.studentId === student.id);
      if (found) {
        const patch = { marksObtained, ...calculated, courseId: assessment.courseId };
        if (remarks !== undefined) patch.remarks = remarks;
        saved.push(await this.store.update('results', found.id, patch));
      } else {
        saved.push(
          await this.store.create('results', {
            id: randomUUID(),
            assessmentId,
            studentId: student.id,
            courseId: assessment.courseId,
            marksObtained,
            ...calculated,
            remarks: remarks || '',
            demo: false,
          }),
        );
      }
    }
    await this.#audit(
      actor,
      'results.enter',
      'assessments',
      assessmentId,
      `Entered ${saved.length} result(s) for "${assessment.title}" (${assessment.status}).`,
    );
    const assessmentsById = byId(await this.store.list('assessments'));
    return {
      assessment: this.#presentAssessment(assessment, scope, saved),
      results: saved.map((r) => this.#presentResult(r, scope, assessmentsById)),
    };
  }

  async exportResultsCsv(opts = {}, actor = SYSTEM_ACTOR) {
    const results = await this.listResults(
      { assessmentId: opts.assessmentId, studentId: opts.studentId, courseId: opts.courseId },
      actor,
    );
    return toCsv(
      [
        'roll_number',
        'student_name',
        'course_code',
        'assessment',
        'marks_obtained',
        'total_marks',
        'percentage',
        'grade',
        'passed',
        'status',
        'data_notice',
      ],
      results.map((r) => [
        r.rollNumber,
        r.studentName,
        r.courseCode,
        r.assessmentTitle,
        r.marksObtained,
        r.totalMarks,
        r.percentage,
        r.grade,
        r.passed ? 'yes' : 'no',
        r.assessmentStatus,
        this.#notice(),
      ]),
    );
  }

  // ---------- audit ----------
  async listAuditLogs(opts = {}, actor = SYSTEM_ACTOR) {
    this.#assertAdmin(actor);
    const items = await this.store.list('auditLogs');
    return applyListQuery(items, opts, {
      searchFields: ['actorEmail', 'action', 'entity', 'summary'],
      filters: { entity: 'entity', action: 'action', actorId: 'actorId', entityId: 'entityId' },
      sortAllowlist: ['createdAt', 'action', 'entity', 'actorEmail'],
      defaultSort: 'createdAt',
      defaultOrder: 'desc',
    });
  }

  // ---------- PDF reports ----------
  #reportLines(title, sections) {
    const lines = [
      'GIMS - College Management System',
      ...(this.demo ? [DEMO_DATA_NOTICE.toUpperCase()] : []),
      `Generated: ${todayISO()}`,
      '',
    ];
    for (const [heading, rows] of sections) {
      lines.push(`## ${heading}`, ...rows, '');
    }
    return { filename: `${title}.pdf`, content: buildPdf({ title: 'GIMS Report', lines }) };
  }

  async reportStudentPdf(id, actor = SYSTEM_ACTOR) {
    const student = await this.getStudent(id, actor);
    const sections = [
      [
        'Student profile',
        [
          `Name: ${student.name}`,
          `Roll number: ${student.rollNumber || '-'}`,
          `Email: ${student.email}`,
          `Phone: ${student.phone || '-'}`,
          `Program: ${student.program}`,
          `Class: ${student.classGroup} (Year ${student.year})`,
          `Status: ${student.status}`,
          `Enrolled: ${student.enrolledAt || '-'}`,
          `Guardian: ${student.guardianName || '-'} ${student.guardianPhone || ''}`.trim(),
        ],
      ],
      [
        'Enrolments',
        student.enrolments.length
          ? student.enrolments.map((e) => `${e.courseCode} - ${e.courseTitle} (${e.status})`)
          : ['No enrolments recorded.'],
      ],
      [
        'Attendance',
        [
          `Present: ${student.attendanceSummary.present}  Absent: ${student.attendanceSummary.absent}  Late: ${student.attendanceSummary.late}`,
          `Attendance: ${student.attendanceSummary.presentPercent}% of ${student.attendanceSummary.marked} marked day(s)`,
        ],
      ],
    ];
    if (student.feeSummary) {
      sections.push([
        'Fees',
        [
          `Invoices: ${student.feeSummary.totalInvoices}`,
          `Collected: ${money(student.feeSummary.collected)}`,
          `Outstanding: ${money(student.feeSummary.outstanding)}`,
          `Overdue invoices: ${student.feeSummary.overdueInvoices}`,
        ],
      ]);
    }
    sections.push([
      'Published results',
      student.resultsSummary.results.length
        ? student.resultsSummary.results.map(
            (r) =>
              `${r.courseCode} ${r.assessmentTitle}: ${r.marksObtained}/${r.totalMarks} (${r.percentage}%, grade ${r.grade})`,
          )
        : ['No published results yet.'],
    ]);
    return this.#reportLines(`gims-student-${student.rollNumber || id}`, sections);
  }

  async reportFeeReceiptPdf(invoiceId, actor = SYSTEM_ACTOR) {
    const invoice = await this.getFeeInvoice(invoiceId, actor);
    const sections = [
      [
        'Fee receipt',
        [
          `Invoice: ${invoice.title} (${invoice.id})`,
          `Student: ${invoice.studentName} (${invoice.rollNumber || '-'})`,
          `Class: ${invoice.classGroup || '-'}`,
          `Issued: ${invoice.issuedAt}  Due: ${invoice.dueDate}`,
          `Subtotal: ${money(invoice.subtotal)}  Discount: ${money(invoice.discount)}  Fine: ${money(invoice.fine)}`,
          `Total: ${money(invoice.total)}`,
          `Paid: ${money(invoice.paidAmount)}  Balance: ${money(invoice.balance)}`,
          `Status: ${invoice.status}`,
        ],
      ],
      [
        'Payments',
        invoice.payments.length
          ? invoice.payments.map(
              (p) =>
                `${p.receiptNumber} - ${p.paidAt} - ${money(p.amount)} via ${p.method}${p.reference ? ` (${p.reference})` : ''}`,
            )
          : ['No payments recorded yet.'],
      ],
    ];
    return this.#reportLines(`gims-receipt-${invoiceId}`, sections);
  }

  async reportFeeStatementPdf(studentId, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    this.#assertFeeAccess(scope, studentId);
    const student = await this.#getOr404('students', studentId, 'Student');
    const invoices = await this.listFeeInvoices({ studentId }, actor);
    const sections = [
      [
        'Fee statement',
        [
          `Student: ${student.name} (${student.rollNumber || '-'})`,
          `Class: ${student.classGroup || '-'}  Program: ${student.program}`,
          `Collected: ${money(invoices.filter((i) => i.baseStatus !== 'void').reduce((s, i) => s + i.paidAmount, 0))}`,
          `Outstanding: ${money(invoices.filter((i) => i.baseStatus !== 'void').reduce((s, i) => s + i.balance, 0))}`,
        ],
      ],
      [
        'Invoices',
        invoices.length
          ? invoices.map(
              (i) =>
                `${i.issuedAt} - ${i.title}: total ${money(i.total)}, paid ${money(i.paidAmount)}, balance ${money(i.balance)} (${i.status}, due ${i.dueDate})`,
            )
          : ['No fee invoices recorded.'],
      ],
    ];
    return this.#reportLines(`gims-fee-statement-${student.rollNumber || studentId}`, sections);
  }

  async reportAttendancePdf(opts = {}, actor = SYSTEM_ACTOR) {
    const { date, rows, summary } = await this.getAttendance(opts, actor);
    const sections = [
      [
        `Attendance - ${date}`,
        [
          `Present: ${summary.present}  Absent: ${summary.absent}  Late: ${summary.late}  Unmarked: ${summary.total - summary.marked}`,
          `Attendance: ${summary.presentPercent}%`,
        ],
      ],
      [
        'Students',
        rows.length
          ? rows.map((r) => `${r.rollNumber || '-'} - ${r.name} (${r.classGroup}): ${r.status || 'unmarked'}`)
          : ['No students in scope for this date.'],
      ],
    ];
    return this.#reportLines(`gims-attendance-${date}`, sections);
  }

  async reportResultCardPdf(studentId, actor = SYSTEM_ACTOR) {
    const scope = await this.#scope(actor);
    this.#assertStudentVisible(scope, studentId);
    const student = await this.#getOr404('students', studentId, 'Student');
    const results = (await this.listResults({ studentId }, actor)).filter((r) => r.assessmentStatus === 'published');
    const average = results.length
      ? Math.round((results.reduce((sum, r) => sum + r.percentage, 0) / results.length) * 100) / 100
      : null;
    const sections = [
      [
        'Result card',
        [
          `Student: ${student.name} (${student.rollNumber || '-'})`,
          `Class: ${student.classGroup || '-'}  Program: ${student.program}`,
          average === null
            ? 'No published results yet.'
            : `Average: ${average}% across ${results.length} published assessment(s)`,
        ],
      ],
      [
        'Published results',
        results.length
          ? results.map(
              (r) =>
                `${r.courseCode} - ${r.assessmentTitle}: ${r.marksObtained}/${r.totalMarks} (${r.percentage}%, grade ${r.grade}, ${r.passed ? 'pass' : 'fail'})`,
            )
          : ['No published results yet.'],
      ],
    ];
    return this.#reportLines(`gims-result-card-${student.rollNumber || studentId}`, sections);
  }

  async reportClassStudentsPdf(classId, actor = SYSTEM_ACTOR) {
    const detail = await this.getClass(classId, actor);
    const sections = [
      [
        `Class list - ${detail.name}`,
        [
          `Program: ${detail.program}  Year: ${detail.year}  Section: ${detail.section || '-'}`,
          `Students: ${detail.studentCount}  Capacity: ${detail.capacity}`,
        ],
      ],
      [
        'Students',
        detail.students.length
          ? detail.students.map((s, i) => `${i + 1}. ${s.rollNumber || '-'} - ${s.name} (${s.status}) - ${s.email}`)
          : ['No students in this class.'],
      ],
    ];
    return this.#reportLines(`gims-class-${detail.name}-students`, sections);
  }
}

export function dayName(date) {
  return DAYS[(date.getDay() + 6) % 7];
}

export function summariseAttendance(rows) {
  const present = rows.filter((r) => r.status === 'present').length;
  const absent = rows.filter((r) => r.status === 'absent').length;
  const late = rows.filter((r) => r.status === 'late').length;
  const marked = present + absent + late;
  return {
    present,
    absent,
    late,
    marked,
    total: rows.length,
    presentPercent: marked ? Math.round(((present + late) / marked) * 100) : 0,
  };
}
