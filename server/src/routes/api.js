import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';

const wrap = (handler) => async (req, res, next) => {
  try {
    await handler(req, res);
  } catch (err) {
    next(err);
  }
};

function sendCsv(res, filename, csv) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(csv);
}

// Access model (everything below /health needs a signed-in user):
//   admin   — full CRUD, deletes and CSV export
//   teacher — read everything + mark attendance (the only marks-type
//             write in GIMS); no deletes, no fee writes, no CSV export
//   student — read-only demo view; no writes, no CSV export. The demo
//             student account is not linked to a student record, so reads
//             are the labelled demo data, not scoped to one student — a
//             production build must scope student reads to their own
//             record before real data is used.
export function createApiRouter(service, mode, authService) {
  const router = Router();
  const adminOnly = requireRole('admin');
  const canMarkAttendance = requireRole('admin', 'teacher');

  // Public: health only (login/logout/me live in routes/auth.js).
  router.get('/health', (req, res) => {
    res.json({ ok: true, service: 'gims-server', store: mode, demo: true, time: new Date().toISOString() });
  });

  router.use(requireAuth(authService));

  router.get('/dashboard', wrap(async (req, res) => res.json(await service.dashboard())));

  // Students (list supports ?q=&status=&page=&pageSize=; export honours q/status)
  router.get('/students', wrap(async (req, res) => res.json(await service.listStudents(req.query))));
  router.get('/students/export.csv', adminOnly, wrap(async (req, res) => {
    sendCsv(res, 'gims-students-demo.csv', await service.exportStudentsCsv(req.query));
  }));
  router.post('/students', adminOnly, wrap(async (req, res) => res.status(201).json(await service.createStudent(req.body))));
  router.put('/students/:id', adminOnly, wrap(async (req, res) => res.json(await service.updateStudent(req.params.id, req.body))));
  router.delete('/students/:id', adminOnly, wrap(async (req, res) => res.json(await service.deleteStudent(req.params.id))));

  // Teachers
  router.get('/teachers', wrap(async (req, res) => res.json(await service.listTeachers(req.query))));
  router.post('/teachers', adminOnly, wrap(async (req, res) => res.status(201).json(await service.createTeacher(req.body))));
  router.put('/teachers/:id', adminOnly, wrap(async (req, res) => res.json(await service.updateTeacher(req.params.id, req.body))));
  router.delete('/teachers/:id', adminOnly, wrap(async (req, res) => res.json(await service.deleteTeacher(req.params.id))));

  // Courses / classes
  router.get('/courses', wrap(async (req, res) => res.json(await service.listCourses(req.query))));
  router.post('/courses', adminOnly, wrap(async (req, res) => res.status(201).json(await service.createCourse(req.body))));
  router.put('/courses/:id', adminOnly, wrap(async (req, res) => res.json(await service.updateCourse(req.params.id, req.body))));
  router.delete('/courses/:id', adminOnly, wrap(async (req, res) => res.json(await service.deleteCourse(req.params.id))));

  // Attendance — marking is the teacher write; reads are for every role.
  router.get('/attendance', wrap(async (req, res) => res.json(await service.getAttendance(req.query.date || undefined))));
  router.post('/attendance', canMarkAttendance, wrap(async (req, res) => res.json(await service.markAttendance(req.body))));
  router.get('/attendance/overview', wrap(async (req, res) => res.json(await service.attendanceOverview())));

  // Fees / invoices (list supports ?q=&status=&page=&pageSize=; export honours q/status)
  router.get('/invoices', wrap(async (req, res) => res.json(await service.listInvoices(req.query))));
  router.get('/invoices/export.csv', adminOnly, wrap(async (req, res) => {
    sendCsv(res, 'gims-fees-demo.csv', await service.exportInvoicesCsv(req.query));
  }));
  router.post('/invoices', adminOnly, wrap(async (req, res) => res.status(201).json(await service.createInvoice(req.body))));
  router.patch('/invoices/:id/pay', adminOnly, wrap(async (req, res) => res.json(await service.payInvoice(req.params.id))));
  router.delete('/invoices/:id', adminOnly, wrap(async (req, res) => res.json(await service.deleteInvoice(req.params.id))));

  return router;
}
