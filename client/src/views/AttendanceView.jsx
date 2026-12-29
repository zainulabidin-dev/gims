import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { formatDate, initials, todayISO } from '../lib/format.js';
import { useResource } from '../hooks/useResource.js';
import { AttendanceBars } from '../components/Charts.jsx';
import StatCard from '../components/StatCard.jsx';
import { EmptyState, ErrorState, Loading } from '../components/States.jsx';

const MARKS = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'late', label: 'Late' },
];

export default function AttendanceView({ user }) {
  const canMark = user?.role === 'admin' || user?.role === 'teacher';
  const [date, setDate] = useState(todayISO());
  const [marks, setMarks] = useState({});
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const day = useResource(() => api.attendance(date), [date]);
  const overview = useResource(() => api.attendanceOverview());

  useEffect(() => {
    if (day.data) {
      setMarks(Object.fromEntries(day.data.rows.map((row) => [row.studentId, row.status || 'present'])));
    }
  }, [day.data]);

  async function save() {
    setSaving(true);
    setNotice('');
    try {
      const records = Object.entries(marks).map(([studentId, status]) => ({ studentId, status }));
      const result = await api.markAttendance({ date, records });
      setNotice(`Attendance saved for ${formatDate(date)} — ${result.summary.presentPercent}% present.`);
      day.reload();
      overview.reload();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setSaving(false);
    }
  }

  const summary = day.data?.summary;
  return (
    <div className="view">
      <section className="panel">
        <header className="panel__head">
          <h2>Overview — last {overview.data?.length || 0} days</h2>
        </header>
        {overview.loading && !overview.data ? <Loading label="Loading overview…" />
          : overview.error ? <ErrorState message={overview.error} onRetry={overview.reload} />
            : <AttendanceBars overview={overview.data} />}
      </section>

      <div className="view__head">
        <label className="filter">
          <span>Attendance date</span>
          <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </label>
        {canMark ? (
          <button type="button" className="btn btn--primary" onClick={save} disabled={saving || !day.data?.rows.length}>
            {saving ? 'Saving…' : 'Save attendance'}
          </button>
        ) : (
          <span className="muted">Read-only for students — teachers mark attendance.</span>
        )}
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}

      {summary && (
        <section className="stat-grid stat-grid--compact" aria-label="Attendance summary">
          <StatCard label="Present" value={summary.present} />
          <StatCard label="Absent" value={summary.absent} />
          <StatCard label="Late" value={summary.late} />
          <StatCard label="Present %" value={`${summary.presentPercent}%`} accent />
        </section>
      )}

      {day.loading && !day.data ? <Loading label="Loading attendance…" />
        : day.error ? <ErrorState message={day.error} onRetry={day.reload} />
          : !day.data?.rows.length ? <EmptyState title="No active students" hint="Add students first, then mark attendance." />
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th scope="col">Student</th><th scope="col">Class</th><th scope="col">Mark</th></tr>
                  </thead>
                  <tbody>
                    {day.data.rows.map((row) => (
                      <tr key={row.studentId}>
                        <td>
                          <div className="person">
                            <span className="avatar" aria-hidden="true">{initials(row.name)}</span>
                            <div><strong>{row.name}</strong><span>{row.program}</span></div>
                          </div>
                        </td>
                        <td>{row.classGroup}</td>
                        <td>
                          <div className="segmented" role="group" aria-label={`Attendance for ${row.name}`}>
                            {MARKS.map((mark) => (
                              <button
                                key={mark.value} type="button"
                                className={`segmented__btn segmented__btn--${mark.value}${marks[row.studentId] === mark.value ? ' is-active' : ''}`}
                                aria-pressed={marks[row.studentId] === mark.value}
                                disabled={!canMark}
                                onClick={() => setMarks((prev) => ({ ...prev, [row.studentId]: mark.value }))}
                              >
                                {mark.label}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
    </div>
  );
}
