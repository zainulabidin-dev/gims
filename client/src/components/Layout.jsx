import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MoreHorizontal,
  Receipt,
  Search,
  Settings,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext.jsx';
import { initials, titleCase } from '../lib/format.js';
import SearchPalette from './SearchPalette.jsx';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'teacher', 'student'] },
  { to: '/students', label: 'Students', icon: GraduationCap, roles: ['admin', 'teacher'] },
  { to: '/teachers', label: 'Teachers', icon: UserRound, roles: ['admin'] },
  { to: '/courses', label: 'Courses', icon: BookOpen, roles: ['admin', 'teacher', 'student'] },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck2, roles: ['admin', 'teacher', 'student'] },
  { to: '/classes', label: 'Classes', icon: Users, roles: ['admin', 'teacher'] },
  { to: '/fees', label: 'Fees', icon: Receipt, roles: ['admin', 'student'] },
  { to: '/timetable', label: 'Timetable', icon: CalendarDays, roles: ['admin', 'teacher', 'student'] },
  { to: '/results', label: 'Results', icon: ClipboardList, roles: ['admin', 'teacher', 'student'] },
  { to: '/reports', label: 'Reports', icon: BarChart3, roles: ['admin', 'teacher', 'student'] },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['admin', 'teacher', 'student'] },
];

export default function Layout() {
  const { user, logout, demo } = useAuth();
  const [drawerOpenFor, setDrawerOpenFor] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const drawerOpen = drawerOpenFor === location.pathname;
  const setDrawerOpen = (open) => setDrawerOpenFor(open ? location.pathname : null);
  useEffect(() => {
    document.title = 'GIMS — College Management System';
  }, [location.pathname]);
  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const items = NAV.filter((item) => item.roles.includes(user?.role));
  const bottomItems = items.slice(0, 4);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      {drawerOpen && (
        <button type="button" className="drawer-scrim" aria-label="Close menu" onClick={() => setDrawerOpen(false)} />
      )}
      <aside id="app-sidebar" className={`sidebar ${drawerOpen ? 'is-open' : ''}`} aria-label="Primary">
        <div className="brand">
          <span className="brand__mark" aria-hidden>
            G
          </span>
          <span className="brand__text">
            <strong>GIMS</strong>
            <small>College Management</small>
          </span>
          <button
            type="button"
            className="icon-btn sidebar__close"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        <nav className="side-nav">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `side-nav__link ${isActive ? 'is-active' : ''}`}
            >
              <item.icon size={20} aria-hidden />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar__foot">
          {demo && <p className="demo-notice">Demo data — sample records, not a real college.</p>}
          <div className="sidebar__user">
            <span className="avatar" aria-hidden>
              {initials(user?.name)}
            </span>
            <span className="sidebar__user-text">
              <strong>{user?.name}</strong>
              <small>
                {titleCase(user?.role || '')} · {user?.email}
              </small>
            </span>
          </div>
          <button type="button" className="btn btn--ghost btn--block" onClick={handleLogout}>
            <LogOut size={18} aria-hidden /> Log out
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button
            type="button"
            className="icon-btn topbar__menu"
            aria-label="Open menu"
            aria-expanded={drawerOpen}
            aria-controls="app-sidebar"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu size={22} aria-hidden />
          </button>
          <button type="button" className="topbar__search" onClick={() => setSearchOpen(true)} aria-haspopup="dialog">
            <Search size={18} aria-hidden />
            <span>Search students, fees, courses…</span>
            <kbd>Ctrl K</kbd>
          </button>
          {demo && <span className="topbar__demo">Demo data</span>}
          <span className="topbar__role">{titleCase(user?.role || '')} portal</span>
        </header>
        <main id="main-content" className="main" tabIndex={-1}>
          <Outlet />
        </main>
        <footer className="footer">GIMS — college management system by Zain Ul Abidin.</footer>
      </div>

      <nav className="bottom-nav" aria-label="Primary mobile">
        {bottomItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `bottom-nav__link ${isActive ? 'is-active' : ''}`}
          >
            <item.icon size={22} aria-hidden />
            <span>{item.label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          className="bottom-nav__link"
          onClick={() => setDrawerOpen(true)}
          aria-expanded={drawerOpen}
        >
          <MoreHorizontal size={22} aria-hidden />
          <span>More</span>
        </button>
      </nav>

      <SearchPalette key={searchOpen ? 'open' : 'closed'} open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
