import { useState } from 'react';
import { api } from '../lib/api.js';
import { initials } from '../lib/format.js';
import { useResource } from '../hooks/useResource.js';
import EntityForm from '../components/EntityForm.jsx';
import SearchBar from '../components/SearchBar.jsx';
import { EmptyState, ErrorState, Loading, StatusPill } from '../components/States.jsx';

const FIELDS = [
  { name: 'name', label: 'Full name', wide: true },
  { name: 'email', label: 'Email', type: 'email', wide: true },
  { name: 'phone', label: 'Phone', required: false },
  { name: 'subject', label: 'Subject' },
  { name: 'department', label: 'Department' },
  {
    name: 'status', label: 'Status', type: 'select', default: 'active',
    options: [
      { value: 'active', label: 'Active' },
      { value: 'on-leave', label: 'On leave' },
      { value: 'inactive', label: 'Inactive' },
    ],
  },
];

export default function TeachersView({ user }) {
  const isAdmin = user?.role === 'admin';
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');
  const { data, error, loading, reload } = useResource(
    () => api.teachers({ q, status }), [q, status],
  );

  async function save(values) {
    if (editing?.id) await api.updateTeacher(editing.id, values);
    else await api.createTeacher(values);
    setNotice(editing?.id ? 'Teacher updated.' : 'Teacher added.');
    reload();
  }

  async function remove(teacher) {
    if (!window.confirm(`Delete teacher ${teacher.name}?`)) return;
    await api.deleteTeacher(teacher.id);
    setNotice('Teacher deleted.');
    reload();
  }

  return (
    <div className="view">
      <div className="view__head">
        <SearchBar
          value={q} onChange={setQ} placeholder="Search name, subject or department…"
          filter={status} onFilter={setStatus} filterLabel="Filter by status"
          options={[
            { value: '', label: 'All statuses' },
            { value: 'active', label: 'Active' },
            { value: 'on-leave', label: 'On leave' },
            { value: 'inactive', label: 'Inactive' },
          ]}
        />
        {isAdmin && <button type="button" className="btn btn--primary" onClick={() => setEditing({})}>+ Add teacher</button>}
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {loading && !data ? <Loading label="Loading teachers…" />
        : error ? <ErrorState message={error} onRetry={reload} />
          : !data?.length ? <EmptyState title="No teachers found" hint="Try a different search, or add the first teacher." />
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th scope="col">Teacher</th><th scope="col">Subject</th><th scope="col">Department</th><th scope="col">Phone</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {data.map((teacher) => (
                      <tr key={teacher.id}>
                        <td>
                          <div className="person">
                            <span className="avatar avatar--navy" aria-hidden="true">{initials(teacher.name)}</span>
                            <div><strong>{teacher.name}</strong><span>{teacher.email}</span></div>
                          </div>
                        </td>
                        <td>{teacher.subject}</td>
                        <td>{teacher.department}</td>
                        <td>{teacher.phone || '—'}</td>
                        <td><StatusPill status={teacher.status} /></td>
                        <td className="row-actions">
                          {isAdmin && (<>
                          <button type="button" className="btn btn--ghost btn--small" onClick={() => setEditing(teacher)}>Edit</button>
                          <button type="button" className="btn btn--danger btn--small" onClick={() => remove(teacher)}>Delete</button>
                          </>)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
      {isAdmin && editing && (
        <EntityForm
          title={editing.id ? 'Edit teacher' : 'Add teacher'}
          fields={FIELDS} initial={editing} onSubmit={save} onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
