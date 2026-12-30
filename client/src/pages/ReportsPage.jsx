import { useState } from 'react';
import { FileText } from 'lucide-react';
import { api, normalizeList, query } from '../services/api.js';
import { useAuth } from '../app/AuthContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { useListParams } from '../hooks/useListParams.js';
import { DownloadLink, EmptyState, ErrorState, PageHeader, Pagination, Select, Skeleton } from '../components/ui.jsx';
import { formatDateTime, idOf, titleCase, todayISO } from '../lib/format.js';

function useOptions(loader, enabled = true) {
  const { data } = useResource(async () => (enabled ? normalizeList(await loader()).data : []), [enabled]);
  return data || [];
}

function ReportCard({ title, description, children }) {
  return (
    <section className="panel report-card" aria-label={title}>
      <div className="report-card__head">
        <FileText size={22} aria-hidden />
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
      <div className="report-card__body">{children}</div>
    </section>
  );
}

function AuditLog() {
  const list = useListParams({ defaultSort: 'createdAt', defaultOrder: 'desc', pageSize: 15 });
  const { data, error, errorStatus, loading, reload } = useResource(
    async () => normalizeList(await api.auditLogs(list.apiParams())),
    [list.page],
  );
  return (
    <section className="panel" aria-labelledby="audit-heading">
      <div className="panel__head">
        <h2 id="audit-heading">Audit log</h2>
      </div>
      {loading && <Skeleton rows={6} label="Loading audit log" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && data?.data.length === 0 && <EmptyState title="No audit entries yet" />}
      {!loading && !error && data?.data.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Who</th>
                  <th>Action</th>
                  <th>Record</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((entry, i) => (
                  <tr key={idOf(entry) || i}>
                    <td data-label="When">{formatDateTime(entry.createdAt || entry.at || entry.timestamp)}</td>
                    <td data-label="Who">{entry.actorName || entry.userName || entry.actorEmail || '—'}</td>
                    <td data-label="Action">{titleCase(entry.action || '—')}</td>
                    <td data-label="Record">
                      {[entry.entityType || entry.entity, entry.entityLabel || entry.entityId]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                    <td data-label="Details">{entry.details || entry.description || entry.message || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination pagination={data.pagination} onPage={list.setPage} />
        </>
      )}
    </section>
  );
}

export default function ReportsPage() {
  const { user, isAdmin, isTeacher, isStudent } = useAuth();
  const [studentId, setStudentId] = useState(isStudent ? user?.studentId || '' : '');
  const [classId, setClassId] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [attendanceDate, setAttendanceDate] = useState(todayISO());
  const [attendanceClassId, setAttendanceClassId] = useState('');

  const students = useOptions(() => api.students.list({ pageSize: 100, sort: 'name' }), !isStudent);
  const classes = useOptions(() => api.classes.list({ pageSize: 100, sort: 'name' }), !isStudent);
  const invoices = useOptions(
    () => api.feeInvoices.list({ pageSize: 100, sort: 'dueDate', order: 'desc' }),
    isAdmin || isStudent,
  );

  const effectiveStudentId = isStudent ? user?.studentId : studentId;

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Official PDFs and CSV exports, generated from the same records you see on screen."
      />
      <div className="report-grid">
        <ReportCard title="Student reports" description="Profile, fee statement and result card for one student.">
          {!isStudent && (
            <Select
              label="Student"
              value={studentId}
              onChange={setStudentId}
              allLabel="Select a student"
              options={students.map((s) => ({
                value: idOf(s),
                label: `${s.name}${s.rollNumber ? ` (${s.rollNumber})` : ''}`,
              }))}
            />
          )}
          <div className="report-card__actions">
            <DownloadLink
              href={effectiveStudentId ? api.downloadUrl(`/api/reports/students/${effectiveStudentId}.pdf`) : '#'}
              className={`btn btn--ghost btn--small ${effectiveStudentId ? '' : 'is-disabled'}`}
            >
              Student PDF
            </DownloadLink>
            {(isAdmin || isStudent) && (
              <DownloadLink
                href={
                  effectiveStudentId
                    ? api.downloadUrl(`/api/reports/students/${effectiveStudentId}/fee-statement.pdf`)
                    : '#'
                }
                className={`btn btn--ghost btn--small ${effectiveStudentId ? '' : 'is-disabled'}`}
              >
                Fee statement
              </DownloadLink>
            )}
            <DownloadLink
              href={
                effectiveStudentId
                  ? api.downloadUrl(`/api/reports/students/${effectiveStudentId}/result-card.pdf`)
                  : '#'
              }
              className={`btn btn--ghost btn--small ${effectiveStudentId ? '' : 'is-disabled'}`}
            >
              Result card
            </DownloadLink>
          </div>
          {!effectiveStudentId && <p className="page-note">Select a student to enable downloads.</p>}
        </ReportCard>

        {(isAdmin || isStudent) && (
          <ReportCard title="Fee receipt" description="Receipt PDF for a single fee invoice.">
            <Select
              label="Invoice"
              value={invoiceId}
              onChange={setInvoiceId}
              allLabel="Select an invoice"
              options={invoices.map((invoice) => ({
                value: idOf(invoice),
                label: `${invoice.title || 'Invoice'} — ${invoice.studentName || ''}${invoice.rollNumber ? ` (${invoice.rollNumber})` : ''}`,
              }))}
            />
            <div className="report-card__actions">
              <DownloadLink
                href={invoiceId ? api.downloadUrl(`/api/reports/fee-invoices/${invoiceId}/receipt.pdf`) : '#'}
                className={`btn btn--ghost btn--small ${invoiceId ? '' : 'is-disabled'}`}
              >
                Receipt PDF
              </DownloadLink>
              <DownloadLink href={api.feesCsvUrl({})}>All invoices CSV</DownloadLink>
            </div>
          </ReportCard>
        )}

        <ReportCard title="Attendance report" description="Attendance PDF and CSV for a date and class.">
          <label className="field">
            <span>Date</span>
            <input
              type="date"
              value={attendanceDate}
              max={todayISO()}
              onChange={(e) => setAttendanceDate(e.target.value)}
            />
          </label>
          {!isStudent && classes.length > 0 && (
            <Select
              label="Class"
              value={attendanceClassId}
              onChange={setAttendanceClassId}
              allLabel="All classes"
              options={classes.map((c) => ({ value: idOf(c), label: c.name || c.classGroup }))}
            />
          )}
          <div className="report-card__actions">
            <DownloadLink
              href={api.downloadUrl(
                `/api/reports/attendance.pdf${query({ date: attendanceDate, classId: attendanceClassId || undefined })}`,
              )}
            >
              Attendance PDF
            </DownloadLink>
            <DownloadLink
              href={api.attendanceCsvUrl({ date: attendanceDate, classId: attendanceClassId || undefined })}
            >
              Attendance CSV
            </DownloadLink>
          </div>
        </ReportCard>

        {!isStudent && (
          <ReportCard title="Class list" description="Students in a class, plus the full student export.">
            <Select
              label="Class"
              value={classId}
              onChange={setClassId}
              allLabel="Select a class"
              options={classes.map((c) => ({ value: idOf(c), label: c.name || c.classGroup }))}
            />
            <div className="report-card__actions">
              <DownloadLink
                href={classId ? api.downloadUrl(`/api/reports/classes/${classId}/students.pdf`) : '#'}
                className={`btn btn--ghost btn--small ${classId ? '' : 'is-disabled'}`}
              >
                Class students PDF
              </DownloadLink>
              <DownloadLink href={api.studentsCsvUrl({})}>All students CSV</DownloadLink>
            </div>
            {!classId && <p className="page-note">Select a class to enable the class PDF.</p>}
          </ReportCard>
        )}

        {isTeacher && (
          <ReportCard title="Your scope" description="Reports only include classes and courses assigned to you.">
            <p className="page-note">
              Fee reports are handled by the college office and are not shown in the teacher portal.
            </p>
          </ReportCard>
        )}
      </div>
      {isAdmin && <AuditLog />}
    </>
  );
}
