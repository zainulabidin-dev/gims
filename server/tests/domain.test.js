import assert from 'node:assert/strict';
import test, { before, after } from 'node:test';
import { MemoryStore } from '../src/store/memoryStore.js';
import { CollegeService } from '../src/services/collegeService.js';
import { createApp } from '../src/app.js';
import { buildSeed, COLLECTIONS } from '../src/store/seed.js';
import { legacyInvoice, legacyStudent } from '../src/store/migrate.js';
import { SCHEMAS } from '../src/models/index.js';

let server;
let base;
const cookies = {};

before(async () => {
  const app = createApp(new CollegeService(new MemoryStore()), { mode: 'memory' });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  for (const [role, email, password] of [
    ['admin', 'admin@gims.demo', 'demo-admin-123'],
    ['teacher', 'teacher@gims.demo', 'demo-teacher-123'],
    ['student', 'student@gims.demo', 'demo-student-123'],
  ]) {
    const res = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(res.status, 200, `${role} login`);
    const body = await res.json();
    if (role === 'teacher') assert.equal(body.user.teacherId, 'tch-1');
    if (role === 'student') assert.equal(body.user.studentId, 'std-1');
    cookies[role] = (res.headers.get('set-cookie') || '').split(';')[0];
  }
});

after(() => server.close());

async function call(path, { role = 'admin', cookie, headers = {}, raw, ...options } = {}) {
  const res = await fetch(`${base}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie ?? cookies[role],
      ...headers,
    },
    ...options,
    body: raw ?? (options.body ? JSON.stringify(options.body) : undefined),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body, headers: res.headers, text };
}

test('health reports store, persistence, demo flag and counts honestly', async () => {
  const health = await call('/api/health', { cookie: '' });
  assert.equal(health.status, 200);
  assert.equal(health.body.store, 'memory');
  assert.equal(health.body.persistence, 'memory-demo');
  assert.equal(health.body.demo, true);
  assert.equal(health.body.counts.students, 12);
  assert.equal(health.body.counts.users, 3);
  assert.ok(health.body.counts.feePayments > 0);
  assert.ok(health.body.counts.timetableEntries > 0);
});

test('student portal is scoped to own records only', async () => {
  const students = await call('/api/students', { role: 'student' });
  assert.deepEqual(
    students.body.map((s) => s.id),
    ['std-1'],
  );
  assert.equal((await call('/api/students/std-2', { role: 'student' })).status, 403);
  const own = await call('/api/students/std-1', { role: 'student' });
  assert.equal(own.status, 200);
  assert.ok(own.body.enrolments.length >= 1);
  assert.ok(own.body.feeSummary);
  assert.ok(own.body.attendanceSummary.marked > 0);

  assert.deepEqual(
    (await call('/api/teachers', { role: 'student' })).body.map((t) => t.id),
    ['tch-1'],
  );
  assert.deepEqual(
    (await call('/api/courses', { role: 'student' })).body.map((c) => c.id),
    ['crs-1'],
  );
  assert.deepEqual(
    (await call('/api/classes', { role: 'student' })).body.map((c) => c.id),
    ['cls-cs-3a'],
  );
  assert.ok((await call('/api/enrolments', { role: 'student' })).body.every((e) => e.studentId === 'std-1'));
  assert.ok(
    (await call('/api/timetable', { role: 'student' })).body.every(
      (t) => t.courseId === 'crs-1' || t.classId === 'cls-cs-3a',
    ),
  );
  assert.equal((await call('/api/timetable?studentId=std-2', { role: 'student' })).status, 403);

  const attendance = await call('/api/attendance', { role: 'student' });
  assert.deepEqual(
    attendance.body.rows.map((r) => r.studentId),
    ['std-1'],
  );
  assert.equal((await call('/api/attendance/summary?studentId=std-2', { role: 'student' })).status, 403);
  assert.equal((await call('/api/attendance/summary', { role: 'student' })).body.studentId, 'std-1');

  const fees = await call('/api/fee-invoices', { role: 'student' });
  assert.ok(fees.body.length > 0 && fees.body.every((i) => i.studentId === 'std-1'));
  assert.equal((await call('/api/fee-invoices/inv-2', { role: 'student' })).status, 403);

  const results = await call('/api/results', { role: 'student' });
  assert.ok(results.body.length > 0);
  assert.ok(results.body.every((r) => r.studentId === 'std-1' && r.assessmentStatus === 'published'));
  assert.equal((await call('/api/assessments/asm-2', { role: 'student' })).status, 403); // draft

  const search = await call('/api/search?q=Zainab', { role: 'student' });
  assert.deepEqual(search.body.students, []);
  const ownSearch = await call('/api/search?q=GIMS-1001', { role: 'student' });
  assert.equal(ownSearch.body.students[0].href, '/students/std-1');

  const dash = await call('/api/dashboard', { role: 'student' });
  assert.equal(dash.body.stats.students, 1);
  assert.equal(dash.body.feeSummary.totalInvoices, fees.body.length);
  assert.equal((await call('/api/users', { role: 'student' })).status, 403);
  assert.equal((await call('/api/audit-logs', { role: 'student' })).status, 403);
});

test('teacher portal is scoped to assigned courses/classes/students, no fees', async () => {
  const students = await call('/api/students', { role: 'teacher' });
  assert.deepEqual(students.body.map((s) => s.id).sort(), ['std-1', 'std-12', 'std-2', 'std-3', 'std-9']);
  assert.equal((await call('/api/students/std-4', { role: 'teacher' })).status, 403);
  const detail = await call('/api/students/std-1', { role: 'teacher' });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.feeSummary, null); // no fee access even in detail

  assert.deepEqual(
    (await call('/api/teachers', { role: 'teacher' })).body.map((t) => t.id),
    ['tch-1'],
  );
  assert.deepEqual((await call('/api/courses', { role: 'teacher' })).body.map((c) => c.id).sort(), ['crs-1', 'crs-2']);
  assert.equal((await call('/api/fee-invoices', { role: 'teacher' })).status, 403);
  assert.equal((await call('/api/fee-invoices/inv-1', { role: 'teacher' })).status, 403);
  assert.equal((await call('/api/reports/fee-invoices/inv-1/receipt.pdf', { role: 'teacher' })).status, 403);

  const attendance = await call('/api/attendance', { role: 'teacher' });
  assert.ok(attendance.body.rows.every((r) => ['std-1', 'std-12', 'std-2', 'std-3', 'std-9'].includes(r.studentId)));
  const unassigned = await call('/api/attendance', {
    role: 'teacher',
    method: 'POST',
    body: { records: [{ studentId: 'std-4', status: 'present' }] },
  });
  assert.equal(unassigned.status, 403);

  const results = await call('/api/results', { role: 'teacher' });
  assert.ok(results.body.every((r) => ['crs-1', 'crs-2'].includes(r.courseId)));
  const search = await call('/api/search?q=fee', { role: 'teacher' });
  assert.deepEqual(search.body.invoices, []);

  const dash = await call('/api/dashboard', { role: 'teacher' });
  assert.equal(dash.body.feeSummary, null);
  assert.equal(dash.body.stats.feesCollected, null);
  assert.equal(dash.body.stats.courses, 2);
});

test('CRUD with search, filter, sort allowlist and pagination', async () => {
  const cls = await call('/api/classes', {
    method: 'POST',
    body: { name: 'CS-2A', program: 'BS Computer Science', section: 'A', year: 2, capacity: 35 },
  });
  assert.equal(cls.status, 201);
  assert.equal(cls.body.studentCount, 0);

  const student = await call('/api/students', {
    method: 'POST',
    body: {
      name: 'Domain Test Student',
      email: 'domain.student@example.com',
      classId: cls.body.id,
      rollNumber: 'GIMS-9001',
      guardianName: 'Test Guardian',
      guardianPhone: '0300-1234567',
    },
  });
  assert.equal(student.status, 201);
  assert.equal(student.body.classGroup, 'CS-2A'); // derived from class
  assert.equal(student.body.program, 'BS Computer Science');

  const dupeRoll = await call('/api/students', {
    method: 'POST',
    body: {
      name: 'Dupe Roll',
      email: 'dupe.roll@example.com',
      program: 'BBA',
      classGroup: 'BBA-1A',
      year: 1,
      rollNumber: 'GIMS-9001',
    },
  });
  assert.equal(dupeRoll.status, 409);

  const byRoll = await call('/api/students?q=GIMS-9001');
  assert.equal(byRoll.body.length, 1);
  const sorted = await call('/api/students?sort=rollNumber&order=desc&page=1&pageSize=3');
  assert.equal(sorted.body.data[0].rollNumber, 'GIMS-9001');
  assert.equal(sorted.body.pagination.total, 13);
  assert.equal((await call('/api/students?sort=passwordHash')).status, 400);
  assert.equal((await call('/api/students?sort=name&order=sideways')).status, 400);
  const filtered = await call(`/api/students?classId=${cls.body.id}`);
  assert.deepEqual(
    filtered.body.map((s) => s.id),
    [student.body.id],
  );

  const classDetail = await call(`/api/classes/${cls.body.id}`);
  assert.equal(classDetail.body.studentCount, 1);
  assert.equal(classDetail.body.students[0].rollNumber, 'GIMS-9001');

  // Referential guard: seeded student with enrolments/fees cannot be deleted.
  assert.equal((await call('/api/students/std-1', { method: 'DELETE' })).status, 409);
  // The new student has no references yet and can be deleted.
  assert.equal((await call(`/api/students/${student.body.id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await call(`/api/classes/${cls.body.id}`, { method: 'DELETE' })).status, 200);
});

test('enrolment capacity and duplicate active pair are enforced', async () => {
  const course = await call('/api/courses', {
    method: 'POST',
    body: {
      code: 'TST101',
      title: 'Capacity Test',
      teacherId: 'tch-2',
      classGroup: 'MATH-2A',
      capacity: 1,
      credits: 2,
    },
  });
  assert.equal(course.status, 201);
  const first = await call('/api/enrolments', {
    method: 'POST',
    body: { studentId: 'std-6', courseId: course.body.id },
  });
  assert.equal(first.status, 201);
  assert.equal(first.body.courseCode, 'TST101');
  const duplicate = await call('/api/enrolments', {
    method: 'POST',
    body: { studentId: 'std-6', courseId: course.body.id },
  });
  assert.equal(duplicate.status, 409);
  const overCapacity = await call('/api/enrolments', {
    method: 'POST',
    body: { studentId: 'std-7', courseId: course.body.id },
  });
  assert.equal(overCapacity.status, 409);
  assert.match(overCapacity.body.error, /full|capacity/i);
  const dropped = await call(`/api/enrolments/${first.body.id}`, {
    method: 'PUT',
    body: { status: 'dropped' },
  });
  assert.equal(dropped.body.status, 'dropped');
  const second = await call('/api/enrolments', {
    method: 'POST',
    body: { studentId: 'std-7', courseId: course.body.id },
  });
  assert.equal(second.status, 201);
  const detail = await call(`/api/courses/${course.body.id}`);
  assert.equal(detail.body.enrolledCount, 1);
});

test('attendance bulk marking, correction audit, summary and scoped CSV', async () => {
  const date = '2026-02-02';
  const marked = await call('/api/attendance', {
    role: 'teacher',
    method: 'POST',
    body: {
      date,
      courseId: 'crs-1',
      records: [
        { studentId: 'std-1', status: 'present' },
        { studentId: 'std-2', status: 'absent', note: 'Sick' },
        { studentId: 'std-12', status: 'late' },
      ],
    },
  });
  assert.equal(marked.status, 200);
  assert.deepEqual([marked.body.summary.present, marked.body.summary.absent, marked.body.summary.late], [1, 1, 1]);
  const corrected = await call('/api/attendance', {
    role: 'teacher',
    method: 'POST',
    body: { date, courseId: 'crs-1', records: [{ studentId: 'std-2', status: 'present' }] },
  });
  assert.equal(corrected.body.summary.absent, 0);
  assert.equal(corrected.body.summary.present, 2);

  const audit = await call('/api/audit-logs?action=attendance.correction');
  assert.ok(audit.body.some((log) => /std-2|Zainab/.test(log.summary) || log.entity === 'attendance'));
  assert.ok(audit.body.every((log) => log.actorEmail && log.createdAt));

  const summary = await call('/api/attendance/summary?studentId=std-1');
  assert.ok(summary.body.marked >= 6);
  assert.ok(summary.body.presentPercent >= 0 && summary.body.presentPercent <= 100);

  const csv = await call(`/api/attendance/export.csv?date=${date}`, { role: 'teacher' });
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  assert.ok(csv.text.includes('Ali Hamza'));
  assert.ok(!csv.text.includes('Mahnoor')); // unassigned student not exported
  assert.ok(csv.text.includes('Demo/sample data'));
  assert.equal((await call('/api/attendance/export.csv', { role: 'student' })).status, 403);
});

test('fee part-payments reconcile balance/status; overpayment and void rejected', async () => {
  const invoice = await call('/api/fee-invoices', {
    method: 'POST',
    body: {
      studentId: 'std-1',
      title: 'Domain fee test',
      subtotal: 10000,
      discount: 1000,
      fine: 500,
      dueDate: '2999-01-01',
    },
  });
  assert.equal(invoice.status, 201);
  assert.equal(invoice.body.total, 9500);
  assert.equal(invoice.body.balance, 9500);
  assert.equal(invoice.body.status, 'unpaid');

  const part = await call(`/api/fee-invoices/${invoice.body.id}/payments`, {
    method: 'POST',
    body: { amount: 4000, method: 'bank', reference: 'TXN-1' },
  });
  assert.equal(part.status, 201);
  assert.match(part.body.payment.receiptNumber, /^RCPT-/);
  assert.equal(part.body.invoice.status, 'partial');
  assert.equal(part.body.invoice.balance, 5500);
  assert.equal(part.body.invoice.paidAmount, 4000);

  const overpay = await call(`/api/fee-invoices/${invoice.body.id}/payments`, {
    method: 'POST',
    body: { amount: 6000, method: 'cash' },
  });
  assert.equal(overpay.status, 409);

  const settled = await call(`/api/fee-invoices/${invoice.body.id}/payments`, {
    method: 'POST',
    body: { amount: 5500, method: 'cash' },
  });
  assert.equal(settled.body.invoice.status, 'paid');
  assert.equal(settled.body.invoice.balance, 0);
  const payments = await call(`/api/fee-invoices/${invoice.body.id}/payments`);
  assert.equal(payments.body.length, 2);

  // Receipt PDF is real PDF bytes with selectable text + demo label.
  const receipt = await fetch(`${base}/api/reports/fee-invoices/${invoice.body.id}/receipt.pdf`, {
    headers: { Cookie: cookies.admin },
  });
  const pdf = Buffer.from(await receipt.arrayBuffer());
  assert.equal(receipt.status, 200);
  assert.match(receipt.headers.get('content-type'), /application\/pdf/);
  assert.match(receipt.headers.get('content-disposition'), /attachment/);
  assert.equal(pdf.slice(0, 5).toString(), '%PDF-');
  assert.ok(pdf.includes('DEMO/SAMPLE DATA'));
  assert.ok(pdf.includes(part.body.payment.receiptNumber));

  // Void invoices reject payments; legacy aliases still work.
  const legacy = await call('/api/invoices', {
    method: 'POST',
    body: { studentId: 'std-2', title: 'Legacy alias fee', amount: 3000, dueDate: '2999-01-01' },
  });
  assert.equal(legacy.status, 201);
  assert.equal(legacy.body.total, 3000);
  const voided = await call(`/api/fee-invoices/${legacy.body.id}`, {
    method: 'PUT',
    body: { status: 'void' },
  });
  assert.equal(voided.body.status, 'void');
  assert.equal(
    (
      await call(`/api/fee-invoices/${legacy.body.id}/payments`, {
        method: 'POST',
        body: { amount: 100 },
      })
    ).status,
    409,
  );
  assert.equal((await call(`/api/invoices/${legacy.body.id}`, { method: 'DELETE' })).status, 200);

  const legacyPay = await call('/api/invoices', {
    method: 'POST',
    body: { studentId: 'std-2', title: 'Legacy pay fee', amount: 2000, dueDate: '2999-01-01' },
  });
  const paid = await call(`/api/invoices/${legacyPay.body.id}/pay`, { method: 'PATCH' });
  assert.equal(paid.body.status, 'paid');
  assert.equal((await call(`/api/invoices/${legacyPay.body.id}/pay`, { method: 'PATCH' })).status, 409);
});

test('timetable conflict detection for teacher, room and class', async () => {
  // Seed: crs-1 Mon 09:00-10:00, teacher tch-1, room Block A - Room 12, class CS-3A.
  const teacherClash = await call('/api/timetable', {
    method: 'POST',
    body: { courseId: 'crs-2', dayOfWeek: 'Mon', startTime: '09:30', endTime: '10:30', room: 'Lab 9' },
  });
  assert.equal(teacherClash.status, 409);
  assert.match(teacherClash.body.error, /teacher/i);

  const roomClash = await call('/api/timetable', {
    method: 'POST',
    body: { courseId: 'crs-3', dayOfWeek: 'Monday', startTime: '09:30', endTime: '10:30', room: 'Block A - Room 12' },
  });
  assert.equal(roomClash.status, 409);
  assert.match(roomClash.body.error, /room/i);

  const classClash = await call('/api/timetable', {
    method: 'POST',
    body: {
      courseId: 'crs-3',
      classId: 'cls-cs-3a',
      dayOfWeek: 'Mon',
      startTime: '09:30',
      endTime: '10:30',
      room: 'Room X',
    },
  });
  assert.equal(classClash.status, 409);
  assert.match(classClash.body.error, /class/i);

  const ok = await call('/api/timetable', {
    method: 'POST',
    body: { courseId: 'crs-3', dayOfWeek: 'Tue', startTime: '13:00', endTime: '14:00', room: 'Block B - Room 4' },
  });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.courseCode, 'MATH201');
  const weekly = await call('/api/timetable?teacherId=tch-2');
  assert.ok(weekly.body.some((t) => t.id === ok.body.id));
  assert.equal((await call(`/api/timetable/${ok.body.id}`, { method: 'DELETE' })).status, 200);
  assert.equal(
    (
      await call('/api/timetable', {
        method: 'POST',
        body: { courseId: 'crs-3', dayOfWeek: 'Funday', startTime: '13:00', endTime: '14:00' },
      })
    ).status,
    400,
  );
});

test('results calculation, publish visibility and teacher authorisation', async () => {
  const assessment = await call('/api/assessments', {
    role: 'teacher',
    method: 'POST',
    body: {
      courseId: 'crs-1',
      title: 'Domain Quiz',
      type: 'quiz',
      totalMarks: 50,
      passingMarks: 20,
      date: '2026-02-03',
    },
  });
  assert.equal(assessment.status, 201);
  assert.equal(assessment.body.status, 'draft');

  // Teacher cannot create assessments for another teacher's course.
  assert.equal(
    (
      await call('/api/assessments', {
        role: 'teacher',
        method: 'POST',
        body: { courseId: 'crs-3', title: 'Not Mine', totalMarks: 10, passingMarks: 4 },
      })
    ).status,
    403,
  );

  const bulk = await call('/api/results/bulk', {
    role: 'teacher',
    method: 'POST',
    body: {
      assessmentId: assessment.body.id,
      records: [
        { studentId: 'std-1', marksObtained: 45 },
        { studentId: 'std-2', marksObtained: 15 },
      ],
    },
  });
  assert.equal(bulk.status, 200);
  const [top, low] = bulk.body.results;
  assert.equal(top.percentage, 90);
  assert.equal(top.grade, 'A+');
  assert.equal(top.passed, true);
  assert.equal(low.percentage, 30);
  assert.equal(low.grade, 'F');
  assert.equal(low.passed, false);

  assert.equal(
    (
      await call('/api/results/bulk', {
        role: 'teacher',
        method: 'POST',
        body: { assessmentId: assessment.body.id, records: [{ studentId: 'std-1', marksObtained: 51 }] },
      })
    ).status,
    400,
  );

  // Draft results are invisible to the student until published.
  const beforePublish = await call(`/api/results?assessmentId=${assessment.body.id}`, { role: 'student' });
  assert.deepEqual(beforePublish.body, []);
  const published = await call(`/api/assessments/${assessment.body.id}/publish`, {
    role: 'teacher',
    method: 'POST',
  });
  assert.equal(published.body.status, 'published');
  const afterPublish = await call(`/api/results?assessmentId=${assessment.body.id}`, { role: 'student' });
  assert.equal(afterPublish.body.length, 1);
  assert.equal(afterPublish.body[0].grade, 'A+');

  const audit = await call('/api/audit-logs?action=results.publish');
  assert.ok(audit.body.some((log) => log.entityId === assessment.body.id));

  const card = await fetch(`${base}/api/reports/students/std-1/result-card.pdf`, {
    headers: { Cookie: cookies.student },
  });
  const cardPdf = Buffer.from(await card.arrayBuffer());
  assert.equal(card.status, 200);
  assert.equal(cardPdf.slice(0, 5).toString(), '%PDF-');
  assert.ok(cardPdf.includes('Domain Quiz'));

  await call(`/api/assessments/${assessment.body.id}/unpublish`, { role: 'teacher', method: 'POST' });
  assert.deepEqual((await call(`/api/results?assessmentId=${assessment.body.id}`, { role: 'student' })).body, []);
});

test('global search is scoped and returns href items', async () => {
  const admin = await call('/api/search?q=CS301');
  assert.equal(admin.body.courses[0].href, '/courses/crs-1');
  const teacher = await call('/api/search?q=Mahnoor', { role: 'teacher' });
  assert.deepEqual(teacher.body.students, []); // BBA student not assigned
  const student = await call('/api/search?q=tuition', { role: 'student' });
  assert.ok(student.body.invoices.every((i) => i.href.startsWith('/fees/')));
  assert.deepEqual((await call('/api/search')).body, {
    students: [],
    teachers: [],
    courses: [],
    invoices: [],
  });
});

test('admin user management: create, self-promotion denial, reset, profile', async () => {
  const me = await call('/api/auth/me');
  const selfPromote = await call(`/api/users/${me.body.user.id}`, {
    method: 'PUT',
    body: { role: 'student', studentId: 'std-1' },
  });
  assert.equal(selfPromote.status, 403);
  const selfDeactivate = await call(`/api/users/${me.body.user.id}`, {
    method: 'PUT',
    body: { status: 'inactive' },
  });
  assert.equal(selfDeactivate.status, 403);

  const created = await call('/api/users', {
    method: 'POST',
    body: {
      name: 'Second Student',
      email: 'second.student@example.com',
      password: 'second-pass-123',
      role: 'student',
      studentId: 'std-2',
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.passwordHash, undefined);
  assert.equal(
    (
      await call('/api/users', {
        method: 'POST',
        body: { name: 'No Link', email: 'nolink@example.com', password: 'nolink-pass-123', role: 'student' },
      })
    ).status,
    400,
  );

  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'second.student@example.com', password: 'second-pass-123' }),
  });
  assert.equal(login.status, 200);
  const secondCookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const scoped = await call('/api/students', { cookie: secondCookie });
  assert.deepEqual(
    scoped.body.map((s) => s.id),
    ['std-2'],
  );

  const profile = await call('/api/auth/profile', {
    cookie: secondCookie,
    method: 'PATCH',
    body: { name: 'Second Student Updated', phone: '0300-9999999' },
  });
  assert.equal(profile.body.user.name, 'Second Student Updated');
  assert.equal(
    (
      await call('/api/auth/change-password', {
        cookie: secondCookie,
        method: 'POST',
        body: { currentPassword: 'wrong-password', newPassword: 'new-pass-12345' },
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await call('/api/auth/change-password', {
        cookie: secondCookie,
        method: 'POST',
        body: { currentPassword: 'second-pass-123', newPassword: 'new-pass-12345' },
      })
    ).status,
    200,
  );

  assert.equal(
    (
      await call(`/api/users/${created.body.id}/reset-password`, {
        method: 'POST',
        body: { password: 'reset-pass-123' },
      })
    ).status,
    200,
  );
  const relogin = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'second.student@example.com', password: 'reset-pass-123' }),
  });
  assert.equal(relogin.status, 200);

  const users = await call('/api/users?role=student&sort=email');
  assert.ok(users.body.length >= 2 && users.body.every((u) => u.role === 'student'));
  const audit = await call('/api/audit-logs?entity=users');
  assert.ok(audit.body.some((log) => log.action === 'user.create'));
  assert.ok(audit.body.some((log) => log.action === 'user.reset-password'));
});

test('CSV and PDF reports are scoped, labelled and real', async () => {
  const studentPdf = await fetch(`${base}/api/reports/students/std-2.pdf`, {
    headers: { Cookie: cookies.student },
  });
  assert.equal(studentPdf.status, 403); // another student's report

  const ownPdf = await fetch(`${base}/api/reports/students/std-1.pdf`, {
    headers: { Cookie: cookies.student },
  });
  const ownBytes = Buffer.from(await ownPdf.arrayBuffer());
  assert.equal(ownBytes.slice(0, 5).toString(), '%PDF-');
  assert.ok(ownBytes.includes('GIMS-1001'));
  assert.ok(ownBytes.includes('DEMO/SAMPLE DATA'));

  for (const path of [
    '/api/reports/students/std-1/fee-statement.pdf',
    '/api/reports/attendance.pdf?courseId=crs-1',
    '/api/reports/classes/cls-cs-3a/students.pdf',
  ]) {
    const res = await fetch(`${base}${path}`, { headers: { Cookie: cookies.admin } });
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get('content-type'), /application\/pdf/);
    assert.equal(bytes.slice(0, 5).toString(), '%PDF-', path);
    assert.ok(bytes.includes('%%EOF'), path);
  }

  const resultsCsv = await call('/api/results/export.csv', { role: 'student' });
  assert.equal(resultsCsv.status, 200);
  assert.ok(resultsCsv.text.includes('Ali Hamza'));
  assert.ok(!resultsCsv.text.includes('Zainab'));
  const classCsv = await call('/api/classes/cls-cs-3a/students.csv', { role: 'teacher' });
  assert.equal(classCsv.status, 200);
  assert.ok(classCsv.text.includes('GIMS-1001'));
});

test('security: CSRF origin check, body limit and invalid JSON', async () => {
  const evil = await call('/api/students', {
    method: 'POST',
    headers: { Origin: 'https://evil.example' },
    body: { name: 'CSRF Student', email: 'csrf@example.com', program: 'BBA', classGroup: 'BBA-1A', year: 1 },
  });
  assert.equal(evil.status, 403);
  assert.match(evil.body.error, /origin/i);

  const sameOrigin = await call('/api/search?q=Ali', {
    headers: { Origin: base },
  });
  assert.equal(sameOrigin.status, 200);

  const tooLarge = await call('/api/students', {
    method: 'POST',
    raw: JSON.stringify({ name: 'x'.repeat(300 * 1024) }),
  });
  assert.equal(tooLarge.status, 413);
  assert.ok(tooLarge.body.error);

  const invalidJson = await call('/api/students', { method: 'POST', raw: '{not json' });
  assert.equal(invalidJson.status, 400);
  assert.match(invalidJson.body.error, /JSON/);
});

test('seed covers every domain collection and fee ledger reconciles', () => {
  const seed = buildSeed();
  for (const name of COLLECTIONS) {
    assert.ok(Array.isArray(seed[name]), name);
    if (name !== 'users') assert.ok(seed[name].length > 0, `${name} seeded`);
  }
  assert.ok(seed.students.every((s) => s.rollNumber && s.classId && s.demo));
  assert.ok(seed.enrolments.length > 0);
  assert.ok(seed.timetableEntries.length > 0);
  assert.ok(seed.assessments.some((a) => a.status === 'published'));
  assert.ok(seed.results.length > 0);
  for (const invoice of seed.feeInvoices) {
    const paid = seed.feePayments.filter((p) => p.invoiceId === invoice.id).reduce((sum, p) => sum + p.amount, 0);
    assert.equal(paid, invoice.paidAmount, invoice.id);
    assert.equal(invoice.total - invoice.paidAmount, invoice.balance, invoice.id);
  }
  // Mongoose schemas declare indexes for the domain collections.
  for (const name of COLLECTIONS) {
    assert.ok(SCHEMAS[name].indexes().length > 0, `${name} has indexes`);
  }
});

test('seed insert-missing never overwrites existing records', async () => {
  const store = new MemoryStore();
  const before = await store.get('students', 'std-1');
  await store.update('students', 'std-1', { name: 'Changed Name' });
  const inserted = await store.insertMissing('students', before);
  assert.equal(inserted, false);
  assert.equal((await store.get('students', 'std-1')).name, 'Changed Name');
  // Demo users are persisted in the store, linked, and hashed.
  const teacherUser = await store.get('users', 'demo-teacher');
  assert.equal(teacherUser.teacherId, 'tch-1');
  assert.ok(teacherUser.passwordHash.startsWith('$2'));
  assert.equal((await store.get('users', 'demo-student')).studentId, 'std-1');
});

test('legacy migration transforms preserve records and build payments', () => {
  const student = legacyStudent(
    { _id: 'old-1', name: 'Legacy Student', classGroup: 'CS-3A', program: 'BS CS', year: 3 },
    4,
  );
  assert.equal(student.id, 'old-1');
  assert.equal(student.rollNumber, 'GIMS-1005');
  assert.equal(student.classId, 'cls-cs-3a');

  const { invoice, payment } = legacyInvoice({
    _id: 'inv-old',
    studentId: 'old-1',
    title: 'Old fee',
    amount: 5000,
    status: 'paid',
    dueDate: '2026-01-01',
    issuedAt: '2025-12-01',
    paidAt: '2025-12-15',
  });
  assert.equal(invoice.total, 5000);
  assert.equal(invoice.paidAmount, 5000);
  assert.equal(invoice.balance, 0);
  assert.equal(invoice.status, 'paid');
  assert.equal(payment.amount, 5000);
  assert.equal(payment.invoiceId, 'inv-old');

  const unpaid = legacyInvoice({
    _id: 'inv-old-2',
    studentId: 'old-1',
    title: 'Old fee 2',
    amount: 7000,
    status: 'unpaid',
  });
  assert.equal(unpaid.invoice.balance, 7000);
  assert.equal(unpaid.payment, null);
});
