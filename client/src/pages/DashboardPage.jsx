import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  ClipboardList,
  BarChart3,
  GraduationCap,
  Receipt,
  Users,
  UserRound,
} from 'lucide-react';
import { api, unwrap } from '../services/api.js';
import { useAuth } from '../app/AuthContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '../components/ui.jsx';
import { dayName, formatDate, formatDateTime, formatMoney, percent, titleCase } from '../lib/format.js';

const KPI_META = [
  { keys: ['students', 'totalStudents', 'studentCount'], label: 'Students', icon: GraduationCap, to: '/students' },
  { keys: ['teachers', 'totalTeachers', 'teacherCount'], label: 'Teachers', icon: UserRound, to: '/teachers' },
  { keys: ['courses', 'totalCourses', 'courseCount', 'myCourses'], label: 'Courses', icon: BookOpen, to: '/courses' },
  { keys: ['classes', 'totalClasses', 'classCount', 'myClasses'], label: 'Classes', icon: Users, to: '/classes' },
  {
    keys: ['attendanceToday', 'attendancePercentage', 'attendancePercent', 'myAttendance'],
    label: 'Attendance',
    icon: CalendarCheck2,
    to: '/attendance',
    format: percent,
  },
  {
    keys: ['feesCollected', 'collectedFees', 'totalCollected'],
    label: 'Fees collected',
    icon: Receipt,
    to: '/fees',
    format: formatMoney,
  },
  {
    keys: ['feesOutstanding', 'outstandingFees', 'pendingFees', 'feeBalance', 'myFeeBalance'],
    label: 'Fees outstanding',
    icon: Receipt,
    to: '/fees',
    format: formatMoney,
  },
  { keys: ['overdueInvoices', 'overdueCount'], label: 'Overdue invoices', icon: AlertTriangle, to: '/fees' },
];

function extractKpis(payload, role) {
  const source =
    payload?.kpis || payload?.stats || payload?.counts || payload?.overview?.kpis || payload?.overview || {};
  if (Array.isArray(source)) {
    return source.slice(0, 8).map((item) => ({
      label: item.label || item.title || 'Metric',
      value: item.value ?? item.count ?? '—',
      hint: item.hint || item.subtitle,
      icon: GraduationCap,
    }));
  }
  const cards = [];
  for (const meta of KPI_META) {
    const key = meta.keys.find((k) => source[k] !== undefined && source[k] !== null);
    if (!key) continue;
    if (role === 'student' && ['/students', '/teachers', '/classes'].includes(meta.to)) continue;
    if (role === 'teacher' && meta.to === '/fees') continue;
    cards.push({
      label: meta.label,
      value: meta.format ? meta.format(source[key]) : Number(source[key]).toLocaleString('en-PK'),
      icon: meta.icon,
      to: meta.to,
    });
  }
  if (cards.length) return cards.slice(0, 8);
  return Object.entries(source)
    .filter(([, v]) => typeof v === 'number')
    .slice(0, 8)
    .map(([key, value]) => ({ label: titleCase(key), value: value.toLocaleString('en-PK'), icon: GraduationCap }));
}

function AttendanceChart({ points }) {
  if (!points?.length)
    return <EmptyState title="No attendance data yet" message="Marked attendance will appear here." />;
  const values = points.map((p) => Number(p.percentage ?? p.percent ?? p.presentPercent ?? p.present ?? p.value ?? 0));
  const max = Math.max(...values, 1);
  return (
    <div
      className="bar-chart"
      role="img"
      aria-label={`Attendance trend: ${points.map((p, i) => `${p.label || formatDate(p.date)} ${percent(values[i])}`).join(', ')}`}
    >
      {points.map((point, i) => (
        <div key={point.date || point.label || i} className="bar-chart__col">
          <span className="bar-chart__value">{percent(values[i])}</span>
          <span className="bar-chart__bar" style={{ height: `${Math.max(6, (values[i] / max) * 100)}%` }} />
          <span className="bar-chart__label">
            {point.label || (point.date ? formatDate(point.date).replace(/ \d{4}$/, '') : '')}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, error, errorStatus, loading, reload } = useResource(async () => unwrap(await api.dashboard()), []);
  const payload = data || {};
  const kpis = extractKpis(payload, user?.role);
  const attendancePoints =
    payload.attendanceOverview ||
    payload.attendanceChart ||
    payload.attendanceTrend ||
    payload.overview?.attendance ||
    payload.attendance?.trend ||
    [];
  const feeSummary = payload.feeSummary || payload.fees || payload.overview?.fees || null;
  const upcoming = payload.upcoming || payload.upcomingTimetable || payload.upcomingClasses || payload.timetable || [];
  const activity = payload.recentActivity || payload.activity || [];
  const alerts = payload.alerts || [];

  const quickActions = [
    { to: '/students', label: 'Find a student', icon: GraduationCap, roles: ['admin', 'teacher'] },
    { to: '/attendance', label: 'Mark attendance', icon: CalendarCheck2, roles: ['admin', 'teacher'] },
    { to: '/fees', label: 'Fee records', icon: Receipt, roles: ['admin', 'student'] },
    { to: '/timetable', label: 'Today’s timetable', icon: CalendarDays, roles: ['admin', 'teacher', 'student'] },
    { to: '/results', label: 'Results', icon: ClipboardList, roles: ['admin', 'teacher', 'student'] },
    { to: '/reports', label: 'Download reports', icon: BarChart3, roles: ['admin', 'teacher', 'student'] },
  ].filter((action) => action.roles.includes(user?.role));

  return (
    <>
      <PageHeader
        title={`Welcome, ${user?.name?.split(' ')[0] || 'there'}`}
        subtitle={
          user?.role === 'student'
            ? 'Your courses, attendance, fees and published results.'
            : user?.role === 'teacher'
              ? 'Your assigned classes, attendance and results at a glance.'
              : 'Students, staff, attendance and fees across the college.'
        }
      />
      {loading && <Skeleton rows={6} label="Loading dashboard" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && (
        <>
          {alerts.length > 0 && (
            <section className="alert-list" aria-label="Alerts">
              {alerts.map((alert, i) => (
                <p key={alert.id || i} className={`alert alert--${alert.severity || alert.tone || 'amber'}`}>
                  <AlertTriangle size={18} aria-hidden />
                  <span>{typeof alert === 'string' ? alert : alert.message || alert.title}</span>
                  {alert.href && <Link to={alert.href}>View</Link>}
                </p>
              ))}
            </section>
          )}

          {kpis.length > 0 ? (
            <section className="kpi-grid" aria-label="Key figures">
              {kpis.map((kpi) => (
                <StatCard
                  key={kpi.label}
                  icon={kpi.icon}
                  label={kpi.label}
                  value={kpi.value}
                  hint={kpi.hint}
                  to={kpi.to}
                />
              ))}
            </section>
          ) : (
            <EmptyState title="No figures yet" message="Once records exist, key figures will appear here." />
          )}

          <nav className="quick-actions" aria-label="Quick actions">
            {quickActions.map((action) => (
              <Link key={action.to} to={action.to} className="quick-action">
                <action.icon size={20} aria-hidden /> {action.label}
              </Link>
            ))}
          </nav>

          <div className="dashboard-grid">
            <section className="panel" aria-labelledby="dash-attendance">
              <div className="panel__head">
                <h2 id="dash-attendance">Attendance trend</h2>
                <Link to="/attendance">Open attendance</Link>
              </div>
              <AttendanceChart points={Array.isArray(attendancePoints) ? attendancePoints : []} />
            </section>

            {user?.role !== 'teacher' && (
              <section className="panel" aria-labelledby="dash-fees">
                <div className="panel__head">
                  <h2 id="dash-fees">Fee summary</h2>
                  <Link to="/fees">Open fees</Link>
                </div>
                {feeSummary ? (
                  <dl className="summary-list">
                    {Object.entries(feeSummary)
                      .filter(([, v]) => typeof v === 'number')
                      .slice(0, 6)
                      .map(([key, value]) => (
                        <div key={key}>
                          <dt>{titleCase(key)}</dt>
                          <dd>{/count|invoice/i.test(key) ? value.toLocaleString('en-PK') : formatMoney(value)}</dd>
                        </div>
                      ))}
                  </dl>
                ) : (
                  <EmptyState title="No fee summary yet" message="Invoice totals will appear here." />
                )}
              </section>
            )}

            <section className="panel" aria-labelledby="dash-upcoming">
              <div className="panel__head">
                <h2 id="dash-upcoming">Upcoming classes</h2>
                <Link to="/timetable">Full timetable</Link>
              </div>
              {Array.isArray(upcoming) && upcoming.length ? (
                <ul className="record-list">
                  {upcoming.slice(0, 6).map((entry, i) => (
                    <li key={entry.id || entry._id || i}>
                      <span>
                        <strong>
                          {entry.courseName || entry.course?.name || entry.title || entry.subject || 'Class'}
                        </strong>
                        <small>
                          {[
                            dayName(entry.dayOfWeek ?? entry.day),
                            entry.startTime && `${entry.startTime}${entry.endTime ? `–${entry.endTime}` : ''}`,
                            entry.classGroup || entry.className,
                            entry.room,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      </span>
                      {entry.teacherName && <small>{entry.teacherName}</small>}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="Nothing scheduled" message="Upcoming timetable entries will appear here." />
              )}
            </section>

            <section className="panel" aria-labelledby="dash-activity">
              <div className="panel__head">
                <h2 id="dash-activity">Recent activity</h2>
              </div>
              {Array.isArray(activity) && activity.length ? (
                <ul className="record-list">
                  {activity.slice(0, 8).map((entry, i) => (
                    <li key={entry.id || entry._id || i}>
                      <span>
                        <strong>{entry.title || entry.action || entry.message || 'Activity'}</strong>
                        <small>
                          {[entry.actorName || entry.userName, entry.description].filter(Boolean).join(' · ')}
                        </small>
                      </span>
                      <small>{formatDateTime(entry.createdAt || entry.at || entry.timestamp)}</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No recent activity" message="Changes made in GIMS will be listed here." />
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
