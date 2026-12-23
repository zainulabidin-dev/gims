const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: '▦' },
  { id: 'students', label: 'Students', icon: '◎' },
  { id: 'teachers', label: 'Teachers', icon: '✎' },
  { id: 'courses', label: 'Courses & Classes', icon: '▤' },
  { id: 'attendance', label: 'Attendance', icon: '✓' },
  { id: 'fees', label: 'Fees', icon: '₨' },
];

export default function Sidebar({ view, onNavigate, open, onClose }) {
  return (
    <>
      {open && <button type="button" className="scrim" aria-label="Close menu" onClick={onClose} />}
      <aside className={`sidebar${open ? ' sidebar--open' : ''}`}>
        <div className="brand">
          <span className="brand__arch" aria-hidden="true">G</span>
          <div>
            <p className="brand__name">GIMS</p>
            <p className="brand__tag">One system for the whole college.</p>
          </div>
        </div>
        <nav aria-label="Main">
          <ul className="nav">
            {NAV.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`nav__item${view === item.id ? ' nav__item--active' : ''}`}
                  aria-current={view === item.id ? 'page' : undefined}
                  onClick={() => { onNavigate(item.id); onClose(); }}
                >
                  <span aria-hidden="true">{item.icon}</span> {item.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="sidebar__foot">
          <span className="demo-badge">Demo data</span>
          <p>Sample records for demonstration — not a real college.</p>
          <p className="sidebar__author">
            Built by Zain Ul Abidin ·{' '}
            <a href="https://zain-studio-omega.vercel.app" target="_blank" rel="noreferrer">Portfolio</a>
          </p>
        </div>
      </aside>
    </>
  );
}
