import { api } from '../lib/api.js';
import { formatDate, formatMoney } from '../lib/format.js';
import { useResource } from '../hooks/useResource.js';
import StatCard from '../components/StatCard.jsx';
import { AttendanceBars, FeeDonut, ProgramBars } from '../components/Charts.jsx';
import { EmptyState, ErrorState, Loading, StatusPill } from '../components/States.jsx';

export default function DashboardView({ onNavigate, user }) {
  const { data, error, loading, reload } = useResource(() => api.dashboard());
  if (loading && !data) return <Loading label="Loading dashboard…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <EmptyState title="No dashboard data yet" />;

  const { stats } = data;
  return (
    <div className="view">
      <section className="stat-grid" aria-label="Key figures">
        <StatCard label="Active students" value={stats.students} hint="Across all programs" />
        <StatCard label="Active teachers" value={stats.teachers} hint="On duty today" />
        <StatCard label="Courses" value={stats.courses} hint={`${stats.classes} classes scheduled`} />
        <StatCard
          label="Attendance today" accent
          value={stats.attendanceToday === null ? '—' : `${stats.attendanceToday}%`}
          hint="Present + late"
        />
        <StatCard label="Fees collected" value={formatMoney(stats.feesCollected)} hint="Paid invoices" />
        <StatCard
          label="Fees outstanding" value={formatMoney(stats.feesOutstanding)}
          hint={`${stats.overdueInvoices} overdue invoice${stats.overdueInvoices === 1 ? '' : 's'}`}
        />
      </section>

      <section className="panel-grid">
        <article className="panel">
          <header className="panel__head">
            <h2>Attendance — last {data.attendanceOverview.length} days</h2>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('attendance')}>
              {user?.role === 'student' ? 'View attendance' : 'Mark attendance'}
            </button>
          </header>
          <AttendanceBars overview={data.attendanceOverview} />
        </article>

        <article className="panel">
          <header className="panel__head"><h2>Fee collection</h2></header>
          <div className="fee-summary">
            <FeeDonut collected={stats.feesCollected} outstanding={stats.feesOutstanding} />
            <ul className="legend">
              <li><span className="dot dot--coral" /> Collected · {formatMoney(stats.feesCollected)}</li>
              <li><span className="dot dot--sand" /> Outstanding · {formatMoney(stats.feesOutstanding)}</li>
            </ul>
          </div>
        </article>

        <article className="panel">
          <header className="panel__head"><h2>Enrollment by program</h2></header>
          <ProgramBars rows={data.enrollmentByProgram} />
        </article>

        <article className="panel">
          <header className="panel__head">
            <h2>Recent invoices</h2>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('fees')}>
              View fees
            </button>
          </header>
          {data.recentInvoices.length === 0
            ? <EmptyState title="No invoices yet" hint="Create one from the Fees section." />
            : (
              <ul className="mini-list">
                {data.recentInvoices.map((invoice) => (
                  <li key={invoice.id}>
                    <div>
                      <strong>{invoice.title}</strong>
                      <span>{invoice.studentName} · due {formatDate(invoice.dueDate)}</span>
                    </div>
                    <div className="mini-list__end">
                      <strong>{formatMoney(invoice.amount)}</strong>
                      <StatusPill status={invoice.status} overdue={invoice.overdue} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
        </article>
      </section>

      <section className="panel">
        <header className="panel__head">
          <h2>Today&apos;s courses &amp; classes</h2>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('courses')}>
            View all
          </button>
        </header>
        <div className="course-strip">
          {data.courses.map((course) => (
            <article className="course-card" data-tilt="6" key={course.id}>
              <p className="course-card__code">{course.code} · {course.classGroup}</p>
              <h3>{course.title}</h3>
              <p>{course.teacherName}</p>
              <p className="muted">{course.schedule} · {course.room} · {course.enrolled}/{course.capacity} enrolled</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
