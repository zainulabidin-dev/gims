import { Router } from 'express';

const wrap = (handler) => async (req, res, next) => {
  try {
    await handler(req, res);
  } catch (err) {
    next(err);
  }
};

export function createApiRouter(service, mode) {
  const router = Router();

  router.get('/health', (req, res) => {
    res.json({ ok: true, service: 'gims-server', store: mode, demo: true, time: new Date().toISOString() });
  });

  router.get('/dashboard', wrap(async (req, res) => res.json(await service.dashboard())));

  // Students
  router.get('/students', wrap(async (req, res) => res.json(await service.listStudents(req.query))));
  router.post('/students', wrap(async (req, res) => res.status(201).json(await service.createStudent(req.body))));
  router.put('/students/:id', wrap(async (req, res) => res.json(await service.updateStudent(req.params.id, req.body))));
  router.delete('/students/:id', wrap(async (req, res) => res.json(await service.deleteStudent(req.params.id))));

  // Teachers
  router.get('/teachers', wrap(async (req, res) => res.json(await service.listTeachers(req.query))));
  router.post('/teachers', wrap(async (req, res) => res.status(201).json(await service.createTeacher(req.body))));
  router.put('/teachers/:id', wrap(async (req, res) => res.json(await service.updateTeacher(req.params.id, req.body))));
  router.delete('/teachers/:id', wrap(async (req, res) => res.json(await service.deleteTeacher(req.params.id))));

  // Courses / classes
  router.get('/courses', wrap(async (req, res) => res.json(await service.listCourses(req.query))));
  router.post('/courses', wrap(async (req, res) => res.status(201).json(await service.createCourse(req.body))));
  router.put('/courses/:id', wrap(async (req, res) => res.json(await service.updateCourse(req.params.id, req.body))));
  router.delete('/courses/:id', wrap(async (req, res) => res.json(await service.deleteCourse(req.params.id))));

  // Attendance
  router.get('/attendance', wrap(async (req, res) => res.json(await service.getAttendance(req.query.date || undefined))));
  router.post('/attendance', wrap(async (req, res) => res.json(await service.markAttendance(req.body))));
  router.get('/attendance/overview', wrap(async (req, res) => res.json(await service.attendanceOverview())));

  // Fees / invoices
  router.get('/invoices', wrap(async (req, res) => res.json(await service.listInvoices(req.query))));
  router.post('/invoices', wrap(async (req, res) => res.status(201).json(await service.createInvoice(req.body))));
  router.patch('/invoices/:id/pay', wrap(async (req, res) => res.json(await service.payInvoice(req.params.id))));
  router.delete('/invoices/:id', wrap(async (req, res) => res.json(await service.deleteInvoice(req.params.id))));

  return router;
}
