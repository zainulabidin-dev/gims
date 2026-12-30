import assert from 'node:assert/strict';
import test from 'node:test';
import { MemoryStore } from '../src/store/memoryStore.js';
import { CollegeService, summariseAttendance } from '../src/services/collegeService.js';

const fresh = () => new CollegeService(new MemoryStore());

test('dashboard returns demo-labelled stats from seed data', async () => {
  const dash = await fresh().dashboard();
  assert.equal(dash.demo, true);
  assert.ok(dash.stats.students > 0);
  assert.ok(dash.stats.teachers > 0);
  assert.ok(dash.stats.courses > 0);
  assert.ok(dash.stats.feesCollected > 0);
  assert.equal(dash.attendanceOverview.length, 5);
  assert.ok(dash.enrollmentByProgram.length > 0);
});

test('student CRUD with search, filter and validation', async () => {
  const service = fresh();
  const created = await service.createStudent({
    name: 'Test Student',
    email: 'test.student@example.com',
    program: 'BS Computer Science',
    classGroup: 'CS-3A',
    year: 3,
  });
  assert.equal(created.status, 'active');
  const found = await service.listStudents({ q: 'test.student' });
  assert.equal(found.length, 1);
  const updated = await service.updateStudent(created.id, { classGroup: 'CS-3B' });
  assert.equal(updated.classGroup, 'CS-3B');
  await assert.rejects(
    () =>
      service.createStudent({
        name: 'Dup',
        email: 'test.student@example.com',
        program: 'BBA',
        classGroup: 'BBA-1A',
        year: 1,
      }),
    /already exists/,
  );
  await assert.rejects(
    () =>
      service.createStudent({
        name: 'Bad',
        email: 'not-an-email',
        program: 'BBA',
        classGroup: 'BBA-1A',
        year: 1,
      }),
    /valid email/,
  );
  await assert.rejects(() => service.updateStudent('missing', { name: 'Xy' }), /not found/);
  await service.deleteStudent(created.id);
  assert.equal((await service.listStudents({ q: 'test.student' })).length, 0);
});

test('teacher CRUD and status filter', async () => {
  const service = fresh();
  const onLeave = await service.listTeachers({ status: 'on-leave' });
  assert.equal(onLeave.length, 1);
  const created = await service.createTeacher({
    name: 'New Teacher',
    email: 'new.teacher@example.com',
    subject: 'Urdu',
    department: 'Humanities',
  });
  assert.equal((await service.listTeachers({ q: 'urdu' })).length, 1);
  await assert.rejects(
    () =>
      service.createTeacher({
        name: 'Xy',
        email: 'x@example.com',
        subject: 'Urdu',
        department: 'Humanities',
        status: 'retired',
      }),
    /must be one of/,
  );
  await service.deleteTeacher(created.id);
});

test('course creation resolves teacher, rejects unknown teacher and duplicates', async () => {
  const service = fresh();
  const courses = await service.listCourses();
  assert.ok(courses[0].teacherName);
  assert.ok(Number.isInteger(courses[0].enrolled));
  await assert.rejects(
    () =>
      service.createCourse({
        code: 'CS999',
        title: 'Ghost Course',
        teacherId: 'nope',
        classGroup: 'CS-9A',
      }),
    /Teacher not found/,
  );
  await assert.rejects(
    () =>
      service.createCourse({
        code: courses[0].code,
        title: 'Copy',
        teacherId: courses[0].teacherId,
        classGroup: courses[0].classGroup,
      }),
    /already exists/,
  );
});

test('attendance marking upserts and summarises', async () => {
  const service = fresh();
  const date = '2026-01-05';
  const students = await service.listStudents({ status: 'active' });
  const result = await service.markAttendance({
    date,
    records: [
      { studentId: students[0].id, status: 'present' },
      { studentId: students[1].id, status: 'absent' },
    ],
  });
  assert.equal(result.summary.present, 1);
  assert.equal(result.summary.absent, 1);
  const corrected = await service.markAttendance({
    date,
    records: [{ studentId: students[1].id, status: 'late' }],
  });
  assert.equal(corrected.summary.absent, 0);
  assert.equal(corrected.summary.late, 1);
  await assert.rejects(
    () => service.markAttendance({ date, records: [{ studentId: students[0].id, status: 'sleepy' }] }),
    /must be one of/,
  );
  await assert.rejects(() => service.markAttendance({ date, records: [] }), /at least one/);
  assert.deepEqual(
    summariseAttendance([{ status: 'present' }, { status: 'late' }, { status: 'absent' }, { status: null }]),
    { present: 1, absent: 1, late: 1, marked: 3, total: 4, presentPercent: 67 },
  );
});

test('invoices: create, overdue flag, pay once only', async () => {
  const service = fresh();
  const [student] = await service.listStudents({ status: 'active' });
  const invoice = await service.createInvoice({
    studentId: student.id,
    title: 'Test fee',
    amount: 5000,
    dueDate: '2020-01-01',
  });
  assert.equal(invoice.overdue, true);
  assert.equal(invoice.studentName, student.name);
  const overdue = await service.listInvoices({ status: 'overdue' });
  assert.ok(overdue.some((i) => i.id === invoice.id));
  const paid = await service.payInvoice(invoice.id);
  assert.equal(paid.status, 'paid');
  assert.ok(paid.paidAt);
  await assert.rejects(() => service.payInvoice(invoice.id), /already paid/);
  await assert.rejects(
    () => service.createInvoice({ studentId: student.id, title: 'Bad', amount: -5, dueDate: '2026-01-01' }),
    /Amount must be/,
  );
});
