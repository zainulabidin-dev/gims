import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { GraduationCap, LogIn } from 'lucide-react';
import { useAuth } from '../app/AuthContext.jsx';
import { validateFields } from '../components/ui.jsx';

// Public demo accounts seeded by the server for this demonstration build.
const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@gims.demo', password: 'demo-admin-123', blurb: 'Full college management' },
  { role: 'Teacher', email: 'teacher@gims.demo', password: 'demo-teacher-123', blurb: 'Assigned classes and results' },
  { role: 'Student', email: 'student@gims.demo', password: 'demo-student-123', blurb: 'Own records only' },
];

export default function LoginPage() {
  const { user, login, demo } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const returnTo = location.state?.from || '/dashboard';

  if (user) return <Navigate to={returnTo} replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    const found = validateFields(
      [
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'password', label: 'Password', type: 'password', required: true },
      ],
      { email, password },
    );
    setErrors(found);
    if (Object.keys(found).length) return;
    setSubmitting(true);
    setFormError('');
    try {
      await login({ email: email.trim(), password });
      navigate(returnTo, { replace: true });
    } catch (err) {
      setFormError(err.message || 'Sign-in failed. Check your email and password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-card" aria-labelledby="login-title">
        <div className="brand brand--login">
          <span className="brand__mark" aria-hidden>
            <GraduationCap size={26} />
          </span>
          <span className="brand__text">
            <strong>GIMS</strong>
            <small>College Management System</small>
          </span>
        </div>
        <h1 id="login-title">Sign in to your college portal</h1>
        <p className="login-card__intro">
          Find any student or fee record in seconds — attendance, timetable, results and reports in one place.
        </p>
        {demo && <p className="demo-notice">Demo build with sample data — use a labelled demo account below.</p>}
        <form onSubmit={handleSubmit} noValidate>
          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              placeholder="you@college.edu"
              aria-invalid={Boolean(errors.email)}
              onChange={(e) => setEmail(e.target.value)}
            />
            {errors.email && (
              <small className="field__error" role="alert">
                {errors.email}
              </small>
            )}
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              aria-invalid={Boolean(errors.password)}
              onChange={(e) => setPassword(e.target.value)}
            />
            {errors.password && (
              <small className="field__error" role="alert">
                {errors.password}
              </small>
            )}
          </label>
          <button type="submit" className="btn btn--primary btn--block btn--large" disabled={submitting}>
            <LogIn size={18} aria-hidden /> {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <div className="login-demo">
          <h2>Demo accounts</h2>
          <p>Tap one to fill the form, then sign in.</p>
          <div className="login-demo__grid">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                className="login-demo__btn"
                onClick={() => {
                  setEmail(account.email);
                  setPassword(account.password);
                  setFormError('');
                  setErrors({});
                }}
              >
                <strong>{account.role}</strong>
                <span>{account.blurb}</span>
                <small>{account.email}</small>
              </button>
            ))}
          </div>
        </div>
        <p className="login-card__foot">
          Accounts are created by the college office — there is no public registration.
        </p>
      </section>
    </main>
  );
}
