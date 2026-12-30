import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCheck, Save } from 'lucide-react';
import { api, normalizeList, query } from '../services/api.js';
import { useAuth } from '../app/AuthContext.jsx';
import { useFeedback } from '../app/FeedbackContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { Badge, DownloadLink, EmptyState, ErrorState, PageHeader, Select, Skeleton } from '../components/ui.jsx';
import { formatDate, idOf, percent, todayISO } from '../lib/format.js';

const STATUSES = ['present', 'absent', 'late'];

function rowStudentId(row) {
  return row.studentId || row.student?.id || row.student?._id || idOf(row);
}

export default function AttendancePage() {
  const { user, isStudent } = useAuth();
  const { toast } = useFeedback();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') || todayISO();
  const classId = params.get('classId') || '';
  const courseId = params.get('courseId') || '';
  const [marks, setMarks] = useState({});
  const [saving, setSaving] = useState(false);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const classes = useResource(
    async () => (isStudent ? [] : normalizeList(await api.classes.list({ pageSize: 100, sort: 'name' })).data),
    [isStudent],
  );
  const courses = useResource(
    async () => normalizeList(await api.courses.list({ pageSize: 100, sort: 'name' })).data,
    [],
  );

  const { data, error, errorStatus, loading, reload } = useResource(async () => {
    const payload = await api.attendance({
      date,
      classId: classId || undefined,
      courseId: courseId || undefined,
      studentId: isStudent ? user?.studentId : undefined,
      pageSize: 100,
    });
    const rows = payload?.rows || payload?.records || normalizeList(payload).data;
    let summary = payload?.summary || null;
    if (isStudent && user?.studentId) {
      try {
        const overall = await api.attendanceSummary({ studentId: user.studentId });
        summary = { ...summary, ...(overall?.summary || overall) };
      } catch {
        /* day summary above still applies */
      }
    }
    return { rows: Array.isArray(rows) ? rows : [], summary };
  }, [date, classId, courseId, isStudent, user?.studentId]);

  const rows = useMemo(() => data?.rows || [], [data]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync editable marks from server rows
    setMarks(Object.fromEntries(rows.map((row) => [rowStudentId(row), row.status || 'present'])));
  }, [rows]);

  const counts = useMemo(() => {
    const result = { present: 0, absent: 0, late: 0 };
    rows.forEach((row) => {
      const status = marks[rowStudentId(row)] || row.status;
      if (result[status] !== undefined) result[status] += 1;
    });
    const total = rows.length;
    return { ...result, total, percentage: total ? ((result.present + result.late) / total) * 100 : 0 };
  }, [rows, marks]);

  const changed = rows.filter((row) => (marks[rowStudentId(row)] || 'present') !== (row.status || 'present')).length;
  const summary = data?.summary;

  async function handleSave() {
    setSaving(true);
    try {
      await api.markAttendanceBulk({
        date,
        classId: classId || undefined,
        courseId: courseId || undefined,
        records: rows.map((row) => ({ studentId: rowStudentId(row), status: marks[rowStudentId(row)] || 'present' })),
      });
      toast(
        changed ? `Attendance saved (${changed} correction${changed === 1 ? '' : 's'} recorded).` : 'Attendance saved.',
      );
      reload();
    } catch (err) {
      toast(err.message || 'Could not save attendance.', 'error');
    } finally {
      setSaving(false);
    }
  }

  const exportParams = { date, classId: classId || undefined, courseId: courseId || undefined };

  return (
    <>
      <PageHeader
        title="Attendance"
        subtitle={
          isStudent
            ? 'Your attendance record and overall percentage.'
            : 'Pick a date, class or course, mark everyone, then save. Corrections are recorded.'
        }
        actions={
          <>
            <DownloadLink href={api.attendanceCsvUrl(exportParams)}>Export CSV</DownloadLink>
            <DownloadLink href={api.downloadUrl(`/api/reports/attendance.pdf${query(exportParams)}`)}>
              Attendance PDF
            </DownloadLink>
          </>
        }
      />
      <div className="toolbar">
        <label className="field field--inline">
          <span>Date</span>
          <input type="date" value={date} max={todayISO()} onChange={(e) => setParam('date', e.target.value)} />
        </label>
        {!isStudent && classes.data?.length > 0 && (
          <Select
            label="Class"
            value={classId}
            onChange={(v) => setParam('classId', v)}
            allLabel="All classes"
            options={classes.data.map((c) => ({ value: idOf(c), label: c.name || c.classGroup }))}
          />
        )}
        {courses.data?.length > 0 && (
          <Select
            label="Course"
            value={courseId}
            onChange={(v) => setParam('courseId', v)}
            allLabel="All courses"
            options={courses.data.map((c) => ({ value: idOf(c), label: `${c.name}${c.code ? ` (${c.code})` : ''}` }))}
          />
        )}
        {!isStudent && rows.length > 0 && (
          <div className="toolbar__spacer">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setMarks(Object.fromEntries(rows.map((row) => [rowStudentId(row), 'present'])))}
            >
              <CheckCheck size={18} aria-hidden /> Mark all present
            </button>
            <button type="button" className="btn btn--primary" onClick={handleSave} disabled={saving}>
              <Save size={18} aria-hidden />{' '}
              {saving ? 'Saving…' : `Save attendance${changed ? ` (${changed} changed)` : ''}`}
            </button>
          </div>
        )}
      </div>

      {loading && <Skeleton rows={8} label="Loading attendance" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && rows.length === 0 && (
        <EmptyState
          title={`No attendance rows for ${formatDate(date)}`}
          message={
            isStudent
              ? 'Nothing has been marked for this date yet.'
              : 'Choose a class or course, or check that students are enrolled.'
          }
        />
      )}
      {!loading && !error && rows.length > 0 && (
        <>
          <section className="kpi-grid kpi-grid--small" aria-label="Attendance summary">
            <div className="stat-card">
              <span className="stat-card__value">{counts.present}</span>
              <span className="stat-card__label">Present</span>
            </div>
            <div className="stat-card">
              <span className="stat-card__value">{counts.absent}</span>
              <span className="stat-card__label">Absent</span>
            </div>
            <div className="stat-card">
              <span className="stat-card__value">{counts.late}</span>
              <span className="stat-card__label">Late</span>
            </div>
            <div className="stat-card">
              <span className="stat-card__value">
                {percent(summary?.percentage ?? summary?.attendancePercentage ?? counts.percentage)}
              </span>
              <span className="stat-card__label">{isStudent ? 'Your attendance' : 'Attendance rate'}</span>
            </div>
          </section>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Roll number</th>
                  <th>Class</th>
                  <th>{isStudent ? 'Status' : 'Mark'}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rowIndex) => {
                  const studentId = rowStudentId(row);
                  const name = row.studentName || row.student?.name || row.name || 'Student';
                  return (
                    <tr key={`${studentId}-${row.date || date}-${row.courseId || ''}-${rowIndex}`}>
                      <td data-label="Student">
                        <strong>{name}</strong>
                        {row.courseName && <small className="table__sub">{row.courseName}</small>}
                      </td>
                      <td data-label="Roll number" className="num">
                        {row.rollNumber || row.student?.rollNumber || '—'}
                      </td>
                      <td data-label="Class">{row.classGroup || row.student?.classGroup || '—'}</td>
                      <td data-label="Status">
                        {isStudent ? (
                          <Badge value={row.status} />
                        ) : (
                          <div className="segmented" role="group" aria-label={`Attendance for ${name}`}>
                            {STATUSES.map((status) => (
                              <button
                                key={status}
                                type="button"
                                aria-pressed={marks[studentId] === status}
                                className={`segmented__btn segmented__btn--${status} ${marks[studentId] === status ? 'is-active' : ''}`}
                                onClick={() => setMarks((m) => ({ ...m, [studentId]: status }))}
                              >
                                {status[0].toUpperCase() + status.slice(1)}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!isStudent && (
            <p className="page-note">
              Changing a saved status and saving again records a correction with your name in the audit log.
            </p>
          )}
        </>
      )}
    </>
  );
}
