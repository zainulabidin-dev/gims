import { useState } from 'react';
import { api } from '../lib/api.js';

// Labelled demo accounts (seeded server-side, overridable via env). Shown
// openly because this is a demo with sample data — a real deployment
// overrides these credentials and never lists them.
const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@gims.demo', password: 'demo-admin-123', blurb: 'Full CRUD, deletes, CSV export' },
  { role: 'Teacher', email: 'teacher@gims.demo', password: 'demo-teacher-123', blurb: 'Read + mark attendance' },
  { role: 'Student', email: 'student@gims.demo', password: 'demo-student-123', blurb: 'Read-only demo view' },
];

export default function LoginView({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { user } = await api.login({ email, password });
      onLogin(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-shell">
      <main className="login-card" data-tilt="4" aria-labelledby="login-title">
        <div className="brand login-brand">
          <span className="brand__arch" aria-hidden="true">G</span>
          <div>
            <p className="brand__name">GIMS</p>
            <p className="brand__tag">One system for the whole college.</p>
          </div>
        </div>
        <h1 id="login-title" className="login-title">Sign in</h1>
        <p className="muted">
          Demo data only — sign in with a labelled demo account below.
          There is no public registration.
        </p>
        <form className="login-form" onSubmit={submit}>
          <label className="form-field">
            Email
            <input
              type="email" autoComplete="username" required value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="admin@gims.demo"
            />
          </label>
          <label className="form-field">
            Password
            <input
              type="password" autoComplete="current-password" required value={password}
              onChange={(e) => setPassword(e.target.value)} placeholder="••••••••••"
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn--primary login-submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <div className="login-demo">
          <p className="eyebrow">Demo accounts — tap to fill</p>
          <ul>
            {DEMO_ACCOUNTS.map((account) => (
              <li key={account.email}>
                <button
                  type="button" className="login-demo__btn"
                  onClick={() => { setEmail(account.email); setPassword(account.password); setError(''); }}
                >
                  <strong>{account.role}</strong>
                  <span>{account.email} · {account.password}</span>
                  <span className="muted">{account.blurb}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <p className="login-foot">
          GIMS — a portfolio project by Zain Ul Abidin. All records are demo data.
        </p>
      </main>
    </div>
  );
}
