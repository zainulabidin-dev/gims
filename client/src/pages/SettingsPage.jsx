import { useState } from 'react';
import { KeyRound, Pencil, Plus } from 'lucide-react';
import { api, normalizeList } from '../services/api.js';
import { useAuth } from '../app/AuthContext.jsx';
import { useFeedback } from '../app/FeedbackContext.jsx';
import { useDebounced, useResource } from '../hooks/useResource.js';
import { useListParams } from '../hooks/useListParams.js';
import {
  Badge,
  EmptyState,
  ErrorState,
  FormModal,
  PageHeader,
  Pagination,
  SearchInput,
  Skeleton,
  validateFields,
} from '../components/ui.jsx';
import { formatDate, idOf, titleCase } from '../lib/format.js';

const ROLE_OPTIONS = ['admin', 'teacher', 'student'].map((value) => ({ value, label: titleCase(value) }));

function ProfileSection() {
  const { user, refreshUser } = useAuth();
  const { toast } = useFeedback();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const found = validateFields(
      [
        { name: 'name', label: 'Name', required: true },
        { name: 'email', label: 'Email', type: 'email', required: true },
      ],
      { name, email },
    );
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await api.updateProfile({ name: name.trim(), email: email.trim() });
      await refreshUser();
      toast('Profile updated.');
    } catch (err) {
      toast(err.message || 'Could not update your profile.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="profile-heading">
      <div className="panel__head">
        <h2 id="profile-heading">Your profile</h2>
        <Badge value={user?.role} />
      </div>
      <form onSubmit={handleSubmit} noValidate className="stack-form">
        <label className="field">
          <span>Name</span>
          <input
            type="text"
            autoComplete="name"
            value={name}
            aria-invalid={Boolean(errors.name)}
            onChange={(e) => setName(e.target.value)}
          />
          {errors.name && (
            <small className="field__error" role="alert">
              {errors.name}
            </small>
          )}
        </label>
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            aria-invalid={Boolean(errors.email)}
            onChange={(e) => setEmail(e.target.value)}
          />
          {errors.email && (
            <small className="field__error" role="alert">
              {errors.email}
            </small>
          )}
        </label>
        <button type="submit" className="btn btn--primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save profile'}
        </button>
      </form>
    </section>
  );
}

function PasswordSection() {
  const { toast } = useFeedback();
  const [values, setValues] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const found = validateFields(
      [
        { name: 'currentPassword', label: 'Current password', required: true },
        { name: 'newPassword', label: 'New password', required: true, minLength: 8 },
        {
          name: 'confirmPassword',
          label: 'Confirm new password',
          required: true,
          validate: (value, all) => (value !== all.newPassword ? 'New passwords do not match.' : null),
        },
      ],
      values,
    );
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await api.changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword });
      setValues({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast('Password changed.');
    } catch (err) {
      toast(err.message || 'Could not change your password.', 'error');
    } finally {
      setSaving(false);
    }
  }

  const field = (name, label, autoComplete) => (
    <label className="field" key={name}>
      <span>{label}</span>
      <input
        type="password"
        autoComplete={autoComplete}
        value={values[name]}
        aria-invalid={Boolean(errors[name])}
        onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
      />
      {errors[name] && (
        <small className="field__error" role="alert">
          {errors[name]}
        </small>
      )}
    </label>
  );

  return (
    <section className="panel" aria-labelledby="password-heading">
      <div className="panel__head">
        <h2 id="password-heading">Change password</h2>
      </div>
      <form onSubmit={handleSubmit} noValidate className="stack-form">
        {field('currentPassword', 'Current password', 'current-password')}
        {field('newPassword', 'New password (at least 8 characters)', 'new-password')}
        {field('confirmPassword', 'Confirm new password', 'new-password')}
        <button type="submit" className="btn btn--primary" disabled={saving}>
          <KeyRound size={18} aria-hidden /> {saving ? 'Changing…' : 'Change password'}
        </button>
      </form>
    </section>
  );
}

function UsersSection() {
  const { user } = useAuth();
  const { toast } = useFeedback();
  const list = useListParams({ defaultSort: 'name' });
  const [formState, setFormState] = useState(null); // {mode:'create'|'edit'|'reset', record}
  const debouncedQ = useDebounced(list.q);
  const students = useResource(
    async () => normalizeList(await api.students.list({ pageSize: 100, sort: 'name' })).data,
    [],
  );
  const teachers = useResource(
    async () => normalizeList(await api.teachers.list({ pageSize: 100, sort: 'name' })).data,
    [],
  );
  const { data, error, errorStatus, loading, reload } = useResource(
    async () => normalizeList(await api.users.list(list.apiParams({ q: debouncedQ }))),
    [debouncedQ, list.page],
  );

  const userFields = (editing) => [
    { name: 'name', label: 'Name', required: true },
    { name: 'email', label: 'Email', type: 'email', required: true },
    { name: 'role', label: 'Role', type: 'select', required: true, options: ROLE_OPTIONS },
    ...(editing
      ? []
      : [
          {
            name: 'password',
            label: 'Temporary password',
            type: 'password',
            required: true,
            minLength: 8,
            autoComplete: 'new-password',
          },
        ]),
    {
      name: 'studentId',
      label: 'Linked student (student accounts)',
      type: 'select',
      options: (students.data || []).map((s) => ({
        value: idOf(s),
        label: `${s.name}${s.rollNumber ? ` (${s.rollNumber})` : ''}`,
      })),
      placeholder: 'Not a student account',
    },
    {
      name: 'teacherId',
      label: 'Linked teacher (teacher accounts)',
      type: 'select',
      options: (teachers.data || []).map((t) => ({ value: idOf(t), label: t.name })),
      placeholder: 'Not a teacher account',
    },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      defaultValue: 'active',
      options: ['active', 'inactive'].map((value) => ({ value, label: titleCase(value) })),
    },
  ];

  return (
    <section className="panel panel--wide" aria-labelledby="users-heading">
      <div className="panel__head">
        <h2 id="users-heading">User accounts</h2>
        <button type="button" className="btn btn--primary btn--small" onClick={() => setFormState({ mode: 'create' })}>
          <Plus size={16} aria-hidden /> Add user
        </button>
      </div>
      <div className="toolbar">
        <SearchInput label="Search users" placeholder="Name or email…" value={list.q} onChange={list.setQ} />
      </div>
      {loading && <Skeleton rows={5} label="Loading users" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && data?.data.length === 0 && <EmptyState title="No users found" />}
      {!loading && !error && data?.data.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data.data.map((account) => (
                  <tr key={idOf(account)}>
                    <td data-label="User">
                      <strong>{account.name}</strong>
                      {String(idOf(account)) === String(user?.id) && <small className="table__sub">You</small>}
                      <small className="table__sub">{account.email}</small>
                    </td>
                    <td data-label="Role">
                      <Badge value={account.role} />
                    </td>
                    <td data-label="Status">
                      <Badge value={account.status || 'active'} />
                    </td>
                    <td data-label="Created">{formatDate(account.createdAt)}</td>
                    <td className="table__actions">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Edit ${account.name}`}
                        onClick={() => setFormState({ mode: 'edit', record: account })}
                      >
                        <Pencil size={18} aria-hidden />
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        onClick={() => setFormState({ mode: 'reset', record: account })}
                      >
                        <KeyRound size={16} aria-hidden /> Reset password
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination pagination={data.pagination} onPage={list.setPage} />
        </>
      )}
      {formState?.mode === 'reset' && (
        <FormModal
          title={`Reset password — ${formState.record.name}`}
          fields={[
            {
              name: 'password',
              label: 'New temporary password',
              type: 'password',
              required: true,
              minLength: 8,
              autoComplete: 'new-password',
            },
          ]}
          submitLabel="Reset password"
          onClose={() => setFormState(null)}
          onSubmit={async (values) => {
            await api.users.resetPassword(idOf(formState.record), values);
            toast('Password reset. Share the temporary password securely.');
          }}
        />
      )}
      {formState && formState.mode !== 'reset' && (
        <FormModal
          title={formState.mode === 'create' ? 'Add user account' : `Edit ${formState.record.name}`}
          fields={userFields(formState.mode === 'edit')}
          initial={formState.record || {}}
          submitLabel={formState.mode === 'create' ? 'Create user' : 'Save changes'}
          onClose={() => setFormState(null)}
          onSubmit={async (values) => {
            if (formState.mode === 'create') await api.users.create(values);
            else await api.users.update(idOf(formState.record), values);
            toast(formState.mode === 'create' ? 'User created.' : 'User updated.');
            reload();
          }}
        />
      )}
    </section>
  );
}

export default function SettingsPage() {
  const { isAdmin, health } = useAuth();
  return (
    <>
      <PageHeader title="Settings" subtitle="Your profile, password and college accounts." />
      <div className="dashboard-grid">
        <ProfileSection />
        <PasswordSection />
        {isAdmin && health && (
          <section className="panel" aria-labelledby="system-heading">
            <div className="panel__head">
              <h2 id="system-heading">System</h2>
            </div>
            <dl className="summary-list">
              <div>
                <dt>Status</dt>
                <dd>{health.ok ? 'Online' : 'Unavailable'}</dd>
              </div>
              <div>
                <dt>Data store</dt>
                <dd>{titleCase(health.store || '—')}</dd>
              </div>
              <div>
                <dt>Persistence</dt>
                <dd>
                  {typeof health.persistence === 'boolean'
                    ? health.persistence
                      ? 'Persistent'
                      : 'In-memory (resets)'
                    : titleCase(String(health.persistence ?? '—'))}
                </dd>
              </div>
              {health.counts &&
                Object.entries(health.counts)
                  .filter(([, v]) => typeof v === 'number')
                  .map(([key, value]) => (
                    <div key={key}>
                      <dt>{titleCase(key)}</dt>
                      <dd>{value.toLocaleString('en-PK')}</dd>
                    </div>
                  ))}
            </dl>
          </section>
        )}
      </div>
      {isAdmin && <UsersSection />}
    </>
  );
}
