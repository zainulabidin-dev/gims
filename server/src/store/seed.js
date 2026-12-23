/**
 * DEMO seed data. These are fictional sample records so the dashboard is
 * demo-ready with zero setup — they are NOT real college data, students,
 * teachers or payments. The UI shows a "Demo data" badge for this reason.
 * Dates are generated relative to today so attendance/fees always look current.
 */

const isoDaysAgo = (days) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
};
const isoDaysAhead = (days) => isoDaysAgo(-days);

export function buildSeed() {
  const teachers = [
    { id: 'tch-1', name: 'Ayesha Khan (Demo)', email: 'ayesha.khan@demo.gims.edu', subject: 'Computer Science', department: 'Computing', phone: '0300-0000001', status: 'active' },
    { id: 'tch-2', name: 'Bilal Ahmed (Demo)', email: 'bilal.ahmed@demo.gims.edu', subject: 'Mathematics', department: 'Sciences', phone: '0300-0000002', status: 'active' },
    { id: 'tch-3', name: 'Sara Malik (Demo)', email: 'sara.malik@demo.gims.edu', subject: 'English Literature', department: 'Humanities', phone: '0300-0000003', status: 'active' },
    { id: 'tch-4', name: 'Usman Tariq (Demo)', email: 'usman.tariq@demo.gims.edu', subject: 'Physics', department: 'Sciences', phone: '0300-0000004', status: 'active' },
    { id: 'tch-5', name: 'Fatima Noor (Demo)', email: 'fatima.noor@demo.gims.edu', subject: 'Business Studies', department: 'Commerce', phone: '0300-0000005', status: 'on-leave' },
    { id: 'tch-6', name: 'Hassan Raza (Demo)', email: 'hassan.raza@demo.gims.edu', subject: 'Chemistry', department: 'Sciences', phone: '0300-0000006', status: 'active' },
  ];

  const studentSeed = [
    ['Ali Hamza', 'BS Computer Science', 'CS-3A', 3], ['Zainab Fatima', 'BS Computer Science', 'CS-3A', 3],
    ['Ahmed Raza', 'BS Computer Science', 'CS-1A', 1], ['Mahnoor Aslam', 'BBA', 'BBA-2A', 2],
    ['Shahzaib Iqbal', 'BBA', 'BBA-2A', 2], ['Iqra Bibi', 'BS Mathematics', 'MATH-2A', 2],
    ['Danish Ali', 'BS Mathematics', 'MATH-4A', 4], ['Hira Shahid', 'BS English', 'ENG-1A', 1],
    ['Omar Farooq', 'BS Computer Science', 'CS-1A', 1], ['Areeba Khan', 'BS English', 'ENG-3A', 3],
    ['Talha Mehmood', 'BBA', 'BBA-4A', 4], ['Noor Fatima', 'BS Computer Science', 'CS-3A', 3],
  ];
  const students = studentSeed.map(([name, program, classGroup, year], i) => ({
    id: `std-${i + 1}`,
    name: `${name} (Demo)`,
    email: `student${i + 1}@demo.gims.edu`,
    phone: `0301-00000${String(i + 1).padStart(2, '0')}`,
    program,
    classGroup,
    year,
    status: i === 10 ? 'graduated' : 'active',
    enrolledAt: isoDaysAgo(300 - i * 12),
  }));

  const courses = [
    { id: 'crs-1', code: 'CS301', title: 'Data Structures', teacherId: 'tch-1', classGroup: 'CS-3A', room: 'Block A · Room 12', schedule: 'Mon/Wed 09:00', credits: 3, capacity: 40 },
    { id: 'crs-2', code: 'CS101', title: 'Introduction to Programming', teacherId: 'tch-1', classGroup: 'CS-1A', room: 'Lab 2', schedule: 'Tue/Thu 11:00', credits: 4, capacity: 45 },
    { id: 'crs-3', code: 'MATH201', title: 'Calculus II', teacherId: 'tch-2', classGroup: 'MATH-2A', room: 'Block B · Room 4', schedule: 'Mon/Fri 10:00', credits: 3, capacity: 35 },
    { id: 'crs-4', code: 'ENG101', title: 'Academic Writing', teacherId: 'tch-3', classGroup: 'ENG-1A', room: 'Block A · Room 7', schedule: 'Wed 13:00', credits: 2, capacity: 30 },
    { id: 'crs-5', code: 'PHY201', title: 'Classical Mechanics', teacherId: 'tch-4', classGroup: 'MATH-4A', room: 'Science Wing · Room 2', schedule: 'Tue 09:00', credits: 3, capacity: 32 },
    { id: 'crs-6', code: 'BBA301', title: 'Principles of Marketing', teacherId: 'tch-5', classGroup: 'BBA-2A', room: 'Block C · Room 9', schedule: 'Thu 12:00', credits: 3, capacity: 38 },
  ];

  const invoices = students.slice(0, 10).map((student, i) => ({
    id: `inv-${i + 1}`,
    studentId: student.id,
    title: i % 3 === 0 ? 'Semester tuition fee' : i % 3 === 1 ? 'Library & lab fee' : 'Examination fee',
    amount: [45000, 8500, 6000][i % 3],
    status: i % 4 === 3 ? 'unpaid' : i % 4 === 2 ? 'unpaid' : 'paid',
    dueDate: i % 4 === 2 ? isoDaysAgo(6) : isoDaysAhead(10 + i),
    issuedAt: isoDaysAgo(20 - i),
    paidAt: i % 4 === 2 || i % 4 === 3 ? null : isoDaysAgo(12 - i),
  }));

  // Five days of attendance with a deterministic present/absent/late pattern.
  const attendance = [];
  for (let day = 4; day >= 0; day -= 1) {
    students.filter((s) => s.status === 'active').forEach((student, i) => {
      const mark = (i + day) % 9;
      attendance.push({
        id: `att-${day}-${student.id}`,
        studentId: student.id,
        date: isoDaysAgo(day),
        status: mark === 0 ? 'absent' : mark === 1 ? 'late' : 'present',
      });
    });
  }

  return { students, teachers, courses, invoices, attendance };
}

export const COLLECTIONS = ['students', 'teachers', 'courses', 'invoices', 'attendance'];
