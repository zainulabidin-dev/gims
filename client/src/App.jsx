import { useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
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
  const [title, subtitle] = TITLES[view];

  return (
    <div className="shell">
      <Sidebar view={view} onNavigate={setView} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="main">
        <header className="topbar">
          <button
            type="button" className="icon-btn menu-btn" aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
          >
            ☰
          </button>
          <div>
            <p className="eyebrow">GIMS · College Management System</p>
            <h1>{title}</h1>
            <p className="topbar__sub">{subtitle}</p>
          </div>
          <span className="demo-badge demo-badge--top">Demo data</span>
        </header>
        <main>
          {view === 'dashboard' && <DashboardView onNavigate={setView} />}
          {view === 'students' && <StudentsView />}
          {view === 'teachers' && <TeachersView />}
          {view === 'courses' && <CoursesView />}
          {view === 'attendance' && <AttendanceView />}
          {view === 'fees' && <FeesView />}
        </main>
        <footer className="footer">
          GIMS — a portfolio project by Zain Ul Abidin. All records shown are demo data.
        </footer>
      </div>
    </div>
  );
}
