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

function sendPdf(res, { filename, content }) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(content);
}

/**
 * GIMS API. Everything below /health needs a signed-in user; the actor is
 * passed into the service layer, which enforces record scoping:
 *   admin   — full access
 *   teacher — own record + assigned courses/classes/students/attendance/
 *             timetable/results; no fee access
 *   student — own record/enrolments/courses/timetable/attendance/fees/
 *             published results only
 * Lists support ?q=&<filters>&sort=&order=&page=&pageSize= and return
 * { data, pagination } when paginated, otherwise a plain array.
 */
export function createApiRouter(service, mode, authService) {
  const router = Router();
  const adminOnly = requireRole('admin');
  const adminTeacher = requireRole('admin', 'teacher');

  // Public: health only (login/logout/me live in routes/auth.js).
  router.get(
    '/health',
    wrap(async (req, res) => res.json(await service.health(mode))),
  );

  router.use(requireAuth(authService));
  const actor = (req) => req.user;

  router.get(
    '/dashboard',
    wrap(async (req, res) => res.json(await service.dashboard(actor(req)))),
  );
  router.get(
    '/search',
    wrap(async (req, res) => res.json(await service.search(actor(req), req.query.q || ''))),
  );

  // Students
  router.get(
    '/students',
    wrap(async (req, res) => res.json(await service.listStudents(req.query, actor(req)))),
  );
  router.get(
    '/students/export.csv',
    adminOnly,
    wrap(async (req, res) => {
      sendCsv(res, 'gims-students.csv', await service.exportStudentsCsv(req.query, actor(req)));
    }),
  );
  router.post(
    '/students',
    adminOnly,
    wrap(async (req, res) => res.status(201).json(await service.createStudent(req.body, actor(req)))),
  );
  router.get(
    '/students/:id',
    wrap(async (req, res) => res.json(await service.getStudent(req.params.id, actor(req)))),
  );
  router.put(
    '/students/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.updateStudent(req.params.id, req.body, actor(req)))),
  );
  router.delete(
    '/students/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.deleteStudent(req.params.id, actor(req)))),
  );

  // Teachers
  router.get(
    '/teachers',
    wrap(async (req, res) => res.json(await service.listTeachers(req.query, actor(req)))),
  );
  router.post(
    '/teachers',
    adminOnly,
    wrap(async (req, res) => res.status(201).json(await service.createTeacher(req.body, actor(req)))),
  );
  router.get(
    '/teachers/:id',
    wrap(async (req, res) => res.json(await service.getTeacher(req.params.id, actor(req)))),
  );
  router.put(
    '/teachers/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.updateTeacher(req.params.id, req.body, actor(req)))),
  );
  router.delete(
    '/teachers/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.deleteTeacher(req.params.id, actor(req)))),
  );

  // Classes
  router.get(
    '/classes',
    wrap(async (req, res) => res.json(await service.listClasses(req.query, actor(req)))),
  );
  router.post(
    '/classes',
    adminOnly,
    wrap(async (req, res) => res.status(201).json(await service.createClass(req.body, actor(req)))),
  );
  router.get(
    '/classes/:id/students.csv',
    adminTeacher,
    wrap(async (req, res) => {
      sendCsv(res, 'gims-class-students.csv', await service.exportClassStudentsCsv(req.params.id, actor(req)));
    }),
  );
  router.get(
    '/classes/:id',
    wrap(async (req, res) => res.json(await service.getClass(req.params.id, actor(req)))),
  );
  router.put(
    '/classes/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.updateClass(req.params.id, req.body, actor(req)))),
  );
  router.delete(
    '/classes/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.deleteClass(req.params.id, actor(req)))),
  );

  // Courses
  router.get(
    '/courses',
    wrap(async (req, res) => res.json(await service.listCourses(req.query, actor(req)))),
  );
  router.post(
    '/courses',
    adminOnly,
    wrap(async (req, res) => res.status(201).json(await service.createCourse(req.body, actor(req)))),
  );
  router.get(
    '/courses/:id',
    wrap(async (req, res) => res.json(await service.getCourse(req.params.id, actor(req)))),
  );
  router.put(
    '/courses/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.updateCourse(req.params.id, req.body, actor(req)))),
  );
  router.delete(
    '/courses/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.deleteCourse(req.params.id, actor(req)))),
  );

  // Enrolments
  router.get(
    '/enrolments',
    wrap(async (req, res) => res.json(await service.listEnrolments(req.query, actor(req)))),
  );
  router.post(
    '/enrolments',
    adminOnly,
    wrap(async (req, res) => res.status(201).json(await service.createEnrolment(req.body, actor(req)))),
  );
  router.get(
    '/enrolments/:id',
    wrap(async (req, res) => res.json(await service.getEnrolment(req.params.id, actor(req)))),
  );
  router.put(
    '/enrolments/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.updateEnrolment(req.params.id, req.body, actor(req)))),
  );
  router.delete(
    '/enrolments/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.deleteEnrolment(req.params.id, actor(req)))),
  );

  // Attendance
  router.get(
    '/attendance',
    wrap(async (req, res) => res.json(await service.getAttendance(req.query, actor(req)))),
  );
  router.post(
    '/attendance',
    adminTeacher,
    wrap(async (req, res) => res.json(await service.markAttendance(req.body, actor(req)))),
  );
  router.get(
    '/attendance/overview',
    wrap(async (req, res) => res.json(await service.attendanceOverview(req.query, actor(req)))),
  );
  router.get(
    '/attendance/summary',
    wrap(async (req, res) => res.json(await service.attendanceSummary(req.query, actor(req)))),
  );
  router.get(
    '/attendance/export.csv',
    adminTeacher,
    wrap(async (req, res) => {
      sendCsv(res, 'gims-attendance.csv', await service.exportAttendanceCsv(req.query, actor(req)));
    }),
  );

  // Fees (canonical) + legacy /invoices aliases
  const feeList = wrap(async (req, res) => res.json(await service.listFeeInvoices(req.query, actor(req))));
  const feeExport = wrap(async (req, res) => {
    sendCsv(res, 'gims-fees.csv', await service.exportFeeInvoicesCsv(req.query, actor(req)));
  });
  const feeCreate = wrap(async (req, res) =>
    res.status(201).json(await service.createFeeInvoice(req.body, actor(req))),
  );
  const feeGet = wrap(async (req, res) => res.json(await service.getFeeInvoice(req.params.id, actor(req))));
  const feeUpdate = wrap(async (req, res) =>
    res.json(await service.updateFeeInvoice(req.params.id, req.body, actor(req))),
  );
  const feeDelete = wrap(async (req, res) => res.json(await service.deleteFeeInvoice(req.params.id, actor(req))));
  const feePaymentsList = wrap(async (req, res) => res.json(await service.listFeePayments(req.params.id, actor(req))));
  const feePaymentCreate = wrap(async (req, res) =>
    res.status(201).json(await service.addFeePayment(req.params.id, req.body, actor(req))),
  );
  const feePayLegacy = wrap(async (req, res) => res.json(await service.payInvoice(req.params.id, actor(req))));

  router.get('/fee-invoices', feeList);
  router.get('/fee-invoices/export.csv', adminOnly, feeExport);
  router.post('/fee-invoices', adminOnly, feeCreate);
  router.get('/fee-invoices/:id', feeGet);
  router.put('/fee-invoices/:id', adminOnly, feeUpdate);
  router.delete('/fee-invoices/:id', adminOnly, feeDelete);
  router.get('/fee-invoices/:id/payments', feePaymentsList);
  router.post('/fee-invoices/:id/payments', adminOnly, feePaymentCreate);
  router.patch('/fee-invoices/:id/pay', adminOnly, feePayLegacy);

  router.get('/invoices', feeList);
  router.get('/invoices/export.csv', adminOnly, feeExport);
  router.post('/invoices', adminOnly, feeCreate);
  router.get('/invoices/:id', feeGet);
  router.put('/invoices/:id', adminOnly, feeUpdate);
  router.delete('/invoices/:id', adminOnly, feeDelete);
  router.get('/invoices/:id/payments', feePaymentsList);
  router.post('/invoices/:id/payments', adminOnly, feePaymentCreate);
  router.patch('/invoices/:id/pay', adminOnly, feePayLegacy);

  // Timetable
  router.get(
    '/timetable',
    wrap(async (req, res) => res.json(await service.listTimetable(req.query, actor(req)))),
  );
  router.post(
    '/timetable',
    adminOnly,
    wrap(async (req, res) => res.status(201).json(await service.createTimetableEntry(req.body, actor(req)))),
  );
  router.get(
    '/timetable/:id',
    wrap(async (req, res) => res.json(await service.getTimetableEntry(req.params.id, actor(req)))),
  );
  router.put(
    '/timetable/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.updateTimetableEntry(req.params.id, req.body, actor(req)))),
  );
  router.delete(
    '/timetable/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await service.deleteTimetableEntry(req.params.id, actor(req)))),
  );

  // Assessments & results
  router.get(
    '/assessments',
    wrap(async (req, res) => res.json(await service.listAssessments(req.query, actor(req)))),
  );
  router.post(
    '/assessments',
    adminTeacher,
    wrap(async (req, res) => res.status(201).json(await service.createAssessment(req.body, actor(req)))),
  );
  router.get(
    '/assessments/:id',
    wrap(async (req, res) => res.json(await service.getAssessment(req.params.id, actor(req)))),
  );
  router.put(
    '/assessments/:id',
    adminTeacher,
    wrap(async (req, res) => res.json(await service.updateAssessment(req.params.id, req.body, actor(req)))),
  );
  router.delete(
    '/assessments/:id',
    adminTeacher,
    wrap(async (req, res) => res.json(await service.deleteAssessment(req.params.id, actor(req)))),
  );
  router.post(
    '/assessments/:id/publish',
    adminTeacher,
    wrap(async (req, res) => res.json(await service.publishAssessment(req.params.id, actor(req), true))),
  );
  router.post(
    '/assessments/:id/unpublish',
    adminTeacher,
    wrap(async (req, res) => res.json(await service.publishAssessment(req.params.id, actor(req), false))),
  );
  router.get(
    '/results',
    wrap(async (req, res) => res.json(await service.listResults(req.query, actor(req)))),
  );
  router.get(
    '/results/export.csv',
    wrap(async (req, res) => {
      sendCsv(res, 'gims-results.csv', await service.exportResultsCsv(req.query, actor(req)));
    }),
  );
  router.post(
    '/results/bulk',
    adminTeacher,
    wrap(async (req, res) => res.json(await service.bulkResults(req.body, actor(req)))),
  );

  // PDF reports (scoped authorisation in the service layer)
  router.get(
    '/reports/students/:id.pdf',
    wrap(async (req, res) => {
      sendPdf(res, await service.reportStudentPdf(req.params.id, actor(req)));
    }),
  );
  router.get(
    '/reports/fee-invoices/:id/receipt.pdf',
    wrap(async (req, res) => {
      sendPdf(res, await service.reportFeeReceiptPdf(req.params.id, actor(req)));
    }),
  );
  router.get(
    '/reports/students/:id/fee-statement.pdf',
    wrap(async (req, res) => {
      sendPdf(res, await service.reportFeeStatementPdf(req.params.id, actor(req)));
    }),
  );
  router.get(
    '/reports/attendance.pdf',
    wrap(async (req, res) => {
      sendPdf(res, await service.reportAttendancePdf(req.query, actor(req)));
    }),
  );
  router.get(
    '/reports/students/:id/result-card.pdf',
    wrap(async (req, res) => {
      sendPdf(res, await service.reportResultCardPdf(req.params.id, actor(req)));
    }),
  );
  router.get(
    '/reports/classes/:id/students.pdf',
    wrap(async (req, res) => {
      sendPdf(res, await service.reportClassStudentsPdf(req.params.id, actor(req)));
    }),
  );

  // Users (admin) + audit logs (admin)
  router.get(
    '/users',
    adminOnly,
    wrap(async (req, res) => res.json(await authService.listUsers(actor(req), req.query))),
  );
  router.post(
    '/users',
    adminOnly,
    wrap(async (req, res) => res.status(201).json(await authService.createUser(actor(req), req.body))),
  );
  router.put(
    '/users/:id',
    adminOnly,
    wrap(async (req, res) => res.json(await authService.updateUser(actor(req), req.params.id, req.body))),
  );
  router.post(
    '/users/:id/reset-password',
    adminOnly,
    wrap(async (req, res) => res.json(await authService.resetPassword(actor(req), req.params.id, req.body))),
  );
  router.get(
    '/audit-logs',
    adminOnly,
    wrap(async (req, res) => res.json(await service.listAuditLogs(req.query, actor(req)))),
  );

  return router;
}
