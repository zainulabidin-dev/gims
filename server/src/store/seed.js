import bcrypt from 'bcryptjs';
import { config } from '../config/env.js';
import { calculateResult } from '../utils/query.js';
import { COLLECTIONS } from '../models/index.js';

/**
 * DEMO seed data. These are fictional sample records so the dashboard is
 * demo-ready with zero setup — they are NOT real college data, students,
 * teachers or payments. Every record carries `demo: true`; health,
 * dashboard, CSV and PDF outputs label demo data for this reason.
 * Dates are generated relative to today so attendance/fees look current.
 *
 * Seeding is idempotent: stores insert only ids that do not exist yet and
 * never overwrite an existing record (see memoryStore/mongoStore).
 */

export { COLLECTIONS };

const isoDaysAgo = (days) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
};
const isoDaysAhead = (days) => isoDaysAgo(-days);
const classIdFor = (classGroup) => `cls-${classGroup.toLowerCase()}`;

export function buildSeed() {
  const teachers = [
    {
      id: 'tch-1',
      name: 'Ayesha Khan (Demo)',
      email: 'ayesha.khan@demo.gims.edu',
      subject: 'Computer Science',
      department: 'Computing',
      phone: '0300-0000001',
      status: 'active',
      demo: true,
    },
    {
      id: 'tch-2',
      name: 'Bilal Ahmed (Demo)',
      email: 'bilal.ahmed@demo.gims.edu',
      subject: 'Mathematics',
      department: 'Sciences',
      phone: '0300-0000002',
      status: 'active',
      demo: true,
    },
    {
      id: 'tch-3',
      name: 'Sara Malik (Demo)',
      email: 'sara.malik@demo.gims.edu',
      subject: 'English Literature',
      department: 'Humanities',
      phone: '0300-0000003',
      status: 'active',
      demo: true,
    },
    {
      id: 'tch-4',
      name: 'Usman Tariq (Demo)',
      email: 'usman.tariq@demo.gims.edu',
      subject: 'Physics',
      department: 'Sciences',
      phone: '0300-0000004',
      status: 'active',
      demo: true,
    },
    {
      id: 'tch-5',
      name: 'Fatima Noor (Demo)',
      email: 'fatima.noor@demo.gims.edu',
      subject: 'Business Studies',
      department: 'Commerce',
      phone: '0300-0000005',
      status: 'on-leave',
      demo: true,
    },
    {
      id: 'tch-6',
      name: 'Hassan Raza (Demo)',
      email: 'hassan.raza@demo.gims.edu',
      subject: 'Chemistry',
      department: 'Sciences',
      phone: '0300-0000006',
      status: 'active',
      demo: true,
    },
  ];

  const studentSeed = [
    ['Ali Hamza', 'BS Computer Science', 'CS-3A', 3],
    ['Zainab Fatima', 'BS Computer Science', 'CS-3A', 3],
    ['Ahmed Raza', 'BS Computer Science', 'CS-1A', 1],
    ['Mahnoor Aslam', 'BBA', 'BBA-2A', 2],
    ['Shahzaib Iqbal', 'BBA', 'BBA-2A', 2],
    ['Iqra Bibi', 'BS Mathematics', 'MATH-2A', 2],
    ['Danish Ali', 'BS Mathematics', 'MATH-4A', 4],
    ['Hira Shahid', 'BS English', 'ENG-1A', 1],
    ['Omar Farooq', 'BS Computer Science', 'CS-1A', 1],
    ['Areeba Khan', 'BS English', 'ENG-3A', 3],
    ['Talha Mehmood', 'BBA', 'BBA-4A', 4],
    ['Noor Fatima', 'BS Computer Science', 'CS-3A', 3],
  ];
  const students = studentSeed.map(([name, program, classGroup, year], i) => ({
    id: `std-${i + 1}`,
    rollNumber: `GIMS-${1001 + i}`,
    name: `${name} (Demo)`,
    email: `student${i + 1}@demo.gims.edu`,
    phone: `0301-00000${String(i + 1).padStart(2, '0')}`,
    program,
    classId: classIdFor(classGroup),
    classGroup,
    year,
    status: i === 10 ? 'graduated' : 'active',
    enrolledAt: isoDaysAgo(300 - i * 12),
    guardianName: `Guardian of ${name} (Demo)`,
    guardianPhone: `0302-00000${String(i + 1).padStart(2, '0')}`,
    address: '',
    demo: true,
  }));

  // One class/section record per classGroup used by students and courses.
  const classMap = new Map();
  for (const s of students) {
    if (!classMap.has(s.classGroup)) {
      classMap.set(s.classGroup, {
        id: classIdFor(s.classGroup),
        name: s.classGroup,
        program: s.program,
        section: s.classGroup.slice(-1),
        year: s.year,
        capacity: 40,
        status: 'active',
        demo: true,
      });
    }
  }
  const classes = [...classMap.values()];

  const courses = [
    {
      id: 'crs-1',
      code: 'CS301',
      title: 'Data Structures',
      teacherId: 'tch-1',
      classGroup: 'CS-3A',
      room: 'Block A - Room 12',
      schedule: 'Mon/Wed 09:00',
      credits: 3,
      capacity: 40,
    },
    {
      id: 'crs-2',
      code: 'CS101',
      title: 'Introduction to Programming',
      teacherId: 'tch-1',
      classGroup: 'CS-1A',
      room: 'Lab 2',
      schedule: 'Tue/Thu 11:00',
      credits: 4,
      capacity: 45,
    },
    {
      id: 'crs-3',
      code: 'MATH201',
      title: 'Calculus II',
      teacherId: 'tch-2',
      classGroup: 'MATH-2A',
      room: 'Block B - Room 4',
      schedule: 'Mon/Fri 10:00',
      credits: 3,
      capacity: 35,
    },
    {
      id: 'crs-4',
      code: 'ENG101',
      title: 'Academic Writing',
      teacherId: 'tch-3',
      classGroup: 'ENG-1A',
      room: 'Block A - Room 7',
      schedule: 'Wed 13:00',
      credits: 2,
      capacity: 30,
    },
    {
      id: 'crs-5',
      code: 'PHY201',
      title: 'Classical Mechanics',
      teacherId: 'tch-4',
      classGroup: 'MATH-4A',
      room: 'Science Wing - Room 2',
      schedule: 'Tue 09:00',
      credits: 3,
      capacity: 32,
    },
    {
      id: 'crs-6',
      code: 'BBA301',
      title: 'Principles of Marketing',
      teacherId: 'tch-5',
      classGroup: 'BBA-2A',
      room: 'Block C - Room 9',
      schedule: 'Thu 12:00',
      credits: 3,
      capacity: 38,
    },
  ].map((course) => ({ ...course, classId: classIdFor(course.classGroup), status: 'active', demo: true }));

  // Real enrolment records: each active student is enrolled in the courses
  // scheduled for their class.
  const enrolments = [];
  for (const student of students.filter((s) => s.status === 'active')) {
    for (const course of courses.filter((c) => c.classGroup === student.classGroup)) {
      enrolments.push({
        id: `enr-${student.id}-${course.id}`,
        studentId: student.id,
        courseId: course.id,
        status: 'active',
        enrolledAt: student.enrolledAt,
        demo: true,
      });
    }
  }

  // Fee invoices with a payment ledger. Paid invoices get a matching
  // feePayments record so collected totals reconcile from payments.
  const feeInvoices = [];
  const feePayments = [];
  students.slice(0, 10).forEach((student, i) => {
    const total = [45000, 8500, 6000][i % 3];
    const paid = !(i % 4 === 2 || i % 4 === 3);
    const invoice = {
      id: `inv-${i + 1}`,
      studentId: student.id,
      title: i % 3 === 0 ? 'Semester tuition fee' : i % 3 === 1 ? 'Library & lab fee' : 'Examination fee',
      subtotal: total,
      discount: 0,
      fine: 0,
      total,
      amount: total, // legacy alias kept for older clients
      paidAmount: paid ? total : 0,
      balance: paid ? 0 : total,
      status: paid ? 'paid' : 'unpaid',
      dueDate: i % 4 === 2 ? isoDaysAgo(6) : isoDaysAhead(10 + i),
      issuedAt: isoDaysAgo(20 - i),
      paidAt: paid ? isoDaysAgo(12 - i) : null,
      notes: '',
      demo: true,
    };
    feeInvoices.push(invoice);
    if (paid) {
      feePayments.push({
        id: `pay-${invoice.id}`,
        invoiceId: invoice.id,
        studentId: student.id,
        amount: total,
        method: 'bank',
        reference: `DEMO-REF-${i + 1}`,
        receiptNumber: `RCPT-DEMO-${String(i + 1).padStart(4, '0')}`,
        paidAt: invoice.paidAt,
        recordedBy: 'demo-admin',
        demo: true,
      });
    }
  });

  // Five days of attendance with a deterministic present/absent/late pattern,
  // scoped to each student's class and its first course.
  const attendance = [];
  for (let day = 4; day >= 0; day -= 1) {
    students
      .filter((s) => s.status === 'active')
      .forEach((student, i) => {
        const mark = (i + day) % 9;
        const course = courses.find((c) => c.classGroup === student.classGroup);
        attendance.push({
          id: `att-${day}-${student.id}`,
          studentId: student.id,
          date: isoDaysAgo(day),
          courseId: course ? course.id : null,
          classId: student.classId,
          status: mark === 0 ? 'absent' : mark === 1 ? 'late' : 'present',
          note: '',
          markedBy: 'demo-admin',
          demo: true,
        });
      });
  }

  const timetableSeed = [
    ['crs-1', 'Mon', '09:00', '10:00'],
    ['crs-1', 'Wed', '09:00', '10:00'],
    ['crs-2', 'Tue', '11:00', '12:00'],
    ['crs-2', 'Thu', '11:00', '12:00'],
    ['crs-3', 'Mon', '10:00', '11:00'],
    ['crs-3', 'Fri', '10:00', '11:00'],
    ['crs-4', 'Wed', '13:00', '14:00'],
    ['crs-5', 'Tue', '09:00', '10:00'],
    ['crs-6', 'Thu', '12:00', '13:00'],
  ];
  const timetableEntries = timetableSeed.map(([courseId, dayOfWeek, startTime, endTime], i) => {
    const course = courses.find((c) => c.id === courseId);
    return {
      id: `tt-${i + 1}`,
      courseId,
      classId: course.classId,
      teacherId: course.teacherId,
      room: course.room,
      dayOfWeek,
      startTime,
      endTime,
      term: 'Current term',
      status: 'active',
      demo: true,
    };
  });

  const assessments = [
    {
      id: 'asm-1',
      courseId: 'crs-1',
      classId: 'cls-cs-3a',
      title: 'Data Structures Midterm',
      type: 'midterm',
      totalMarks: 100,
      passingMarks: 40,
      date: isoDaysAgo(7),
      status: 'published',
      demo: true,
    },
    {
      id: 'asm-2',
      courseId: 'crs-1',
      classId: 'cls-cs-3a',
      title: 'Trees and Graphs Quiz',
      type: 'quiz',
      totalMarks: 20,
      passingMarks: 8,
      date: isoDaysAhead(3),
      status: 'draft',
      demo: true,
    },
    {
      id: 'asm-3',
      courseId: 'crs-2',
      classId: 'cls-cs-1a',
      title: 'Programming Fundamentals Test',
      type: 'midterm',
      totalMarks: 100,
      passingMarks: 40,
      date: isoDaysAgo(5),
      status: 'published',
      demo: true,
    },
    {
      id: 'asm-4',
      courseId: 'crs-3',
      classId: 'cls-math-2a',
      title: 'Calculus II Assignment',
      type: 'assignment',
      totalMarks: 50,
      passingMarks: 20,
      date: isoDaysAgo(4),
      status: 'published',
      demo: true,
    },
  ];

  const resultSeed = [
    ['asm-1', 'std-1', 82],
    ['asm-1', 'std-2', 64],
    ['asm-1', 'std-12', 91],
    ['asm-3', 'std-3', 76],
    ['asm-3', 'std-9', 58],
    ['asm-4', 'std-6', 44],
  ];
  const results = resultSeed.map(([assessmentId, studentId, marksObtained]) => {
    const assessment = assessments.find((a) => a.id === assessmentId);
    return {
      id: `res-${assessmentId}-${studentId}`,
      assessmentId,
      studentId,
      courseId: assessment.courseId,
      marksObtained,
      ...calculateResult(marksObtained, assessment.totalMarks, assessment.passingMarks),
      remarks: '',
      demo: true,
    };
  });

  const auditLogs = [
    {
      id: 'audit-seed',
      actorId: 'system',
      actorEmail: '',
      actorRole: 'system',
      action: 'seed.demo',
      entity: 'system',
      entityId: 'seed',
      summary: 'Demo seed data initialised (fictional sample records).',
      createdAt: new Date().toISOString(),
      demo: true,
    },
  ];

  return {
    users: [],
    students,
    teachers,
    classes,
    courses,
    enrolments,
    attendance,
    feeInvoices,
    feePayments,
    timetableEntries,
    assessments,
    results,
    auditLogs,
  };
}

const BCRYPT_ROUNDS = 10;

/**
 * User accounts to ensure at startup (insert-missing only, never overwrite):
 * - labelled demo accounts when SEED_DEMO_ACCOUNTS is enabled, linked to
 *   teacher tch-1 / student std-1 so portal scoping is real;
 * - the first real admin from ADMIN_EMAIL + ADMIN_INITIAL_PASSWORD when set.
 * Passwords are bcrypt-hashed here; plaintext never reaches the store.
 */
export function buildSeedUsers() {
  const timestamp = new Date().toISOString();
  const users = [];
  if (config.seedDemoAccounts) {
    users.push(
      {
        id: 'demo-admin',
        name: 'Demo Admin',
        email: config.demoAdminEmail.trim().toLowerCase(),
        passwordHash: bcrypt.hashSync(config.demoAdminPassword, BCRYPT_ROUNDS),
        role: 'admin',
        studentId: null,
        teacherId: null,
        status: 'active',
        phone: '',
        demo: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
      {
        id: 'demo-teacher',
        name: 'Demo Teacher',
        email: config.demoTeacherEmail.trim().toLowerCase(),
        passwordHash: bcrypt.hashSync(config.demoTeacherPassword, BCRYPT_ROUNDS),
        role: 'teacher',
        studentId: null,
        teacherId: 'tch-1',
        status: 'active',
        phone: '',
        demo: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
      {
        id: 'demo-student',
        name: 'Demo Student',
        email: config.demoStudentEmail.trim().toLowerCase(),
        passwordHash: bcrypt.hashSync(config.demoStudentPassword, BCRYPT_ROUNDS),
        role: 'student',
        studentId: 'std-1',
        teacherId: null,
        status: 'active',
        phone: '',
        demo: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    );
  }
  if (config.adminEmail && config.adminInitialPassword) {
    users.push({
      id: 'env-admin',
      name: config.adminName,
      email: config.adminEmail,
      passwordHash: bcrypt.hashSync(config.adminInitialPassword, BCRYPT_ROUNDS),
      role: 'admin',
      studentId: null,
      teacherId: null,
      status: 'active',
      phone: '',
      demo: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  }
  return users;
}
