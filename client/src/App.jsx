import { useEffect, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import LoginView from './components/LoginView.jsx';
import { Loading } from './components/States.jsx';
import { api } from './lib/api.js';
import { useTilt } from './hooks/useTilt.js';
import DashboardView from './views/DashboardView.jsx';
import StudentsView from './views/StudentsView.jsx';
import TeachersView from './views/TeachersView.jsx';
import CoursesView from './views/CoursesView.jsx';
import AttendanceView from './views/AttendanceView.jsx';
import FeesView from './views/FeesView.jsx';

const TITLES = {
  dashboard: ['Dashboard', 'The whole college at a glance.'],
  students: ['Students', 'Enrolment, programs and classes.'],
  teachers: ['Teachers', 'Faculty, subjects and departments.'],
  courses: ['Courses & Classes', 'Timetables, rooms and capacity.'],
  attendance: ['Attendance', 'Mark today, review the week.'],
  fees: ['Fees', 'Invoices, collection and overdue dues.'],
};

export default function App() {
  const [view, setView] = useState('dashboard');
  const [menuOpen, setMenuOpen] = useState(false);
  // undefined = still checking the session cookie, null = signed out.
  const [user, setUser] = useState(undefined);
  const [title, subtitle] = TITLES[view];
  useTilt();

  useEffect(() => {
    let cancelled = false;
    api.me()
      .then(({ user: me }) => { if (!cancelled) setUser(me); })
      .catch(() => { if (!cancelled) setUser(null); });
    const onUnauthorized = () => setUser(null);
    window.addEventListener('gims:unauthorized', onUnauthorized);
    return () => {
      cancelled = true;
      window.removeEventListener('gims:unauthorized', onUnauthorized);
    };
  }, []);

  async function logout() {
    try { await api.logout(); } catch { /* cookie cleared or already gone */ }
    setUser(null);
    setView('dashboard');
    setMenuOpen(false);
  }

  if (user === undefined) {
    return (
      <div className="login-shell">
        <Loading label="Checking your session…" />
      </div>
    );
  }
  if (!user) return <LoginView onLogin={setUser} />;

  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <Sidebar
        view={view} onNavigate={setView} open={menuOpen}
        onClose={() => setMenuOpen(false)} user={user} onLogout={logout}
      />
      <div className="main">
        <header className="topbar">
          <button
            type="button" className="icon-btn menu-btn" aria-label="Open menu"
            aria-expanded={menuOpen} aria-controls="app-sidebar"
            onClick={() => setMenuOpen(true)}
          >
            ☰
          </button>
          <div>
            <p className="eyebrow">GIMS · College Management System</p>
            <h1>{title}</h1>
            <p className="topbar__sub">{subtitle}</p>
          </div>
          <div className="topbar__user">
            <span className="demo-badge">Demo data</span>
            <span className="role-badge" title={user.email}>
              {user.name} · {user.role}
            </span>
            <button type="button" className="btn btn--ghost btn--small" onClick={logout}>
              Log out
            </button>
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          {view === 'dashboard' && <DashboardView onNavigate={setView} user={user} />}
          {view === 'students' && <StudentsView user={user} />}
          {view === 'teachers' && <TeachersView user={user} />}
          {view === 'courses' && <CoursesView user={user} />}
          {view === 'attendance' && <AttendanceView user={user} />}
          {view === 'fees' && <FeesView user={user} />}
        </main>
        <footer className="footer">
          GIMS — a portfolio project by Zain Ul Abidin. All records shown are demo data.
        </footer>
      </div>
    </div>
  );
}
