import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { initials } from '../lib/format.js';
import { useResource } from '../hooks/useResource.js';
import EntityForm from '../components/EntityForm.jsx';
import SearchBar from '../components/SearchBar.jsx';
import Pagination from '../components/Pagination.jsx';
import { EmptyState, ErrorState, Loading, StatusPill } from '../components/States.jsx';

const FIELDS = [
  { name: 'name', label: 'Full name', wide: true },
  { name: 'email', label: 'Email', type: 'email', wide: true },
  { name: 'phone', label: 'Phone', required: false },
  { name: 'program', label: 'Program', placeholder: 'BS Computer Science' },
  { name: 'classGroup', label: 'Class', placeholder: 'CS-3A' },
  { name: 'year', label: 'Year', type: 'number', min: 1, max: 6, default: 1 },
  {
    name: 'status', label: 'Status', type: 'select', default: 'active',
    options: [
      { value: 'active', label: 'Active' },
      { value: 'inactive', label: 'Inactive' },
      { value: 'graduated', label: 'Graduated' },
    ],
  },
];

const PAGE_SIZE = 8;

export default function StudentsView({ user }) {
  const isAdmin = user?.role === 'admin';
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null); // null | {} (new) | student
  const [notice, setNotice] = useState('');
  const { data, error, loading, reload } = useResource(
    () => api.students({ q, status, page, pageSize: PAGE_SIZE }), [q, status, page],
  );
  const rows = data?.data ?? [];
  const pagination = data?.pagination;

  // If the last row of a page was deleted, step back to a page that exists.
  useEffect(() => {
    if (pagination && pagination.total > 0 && page > pagination.totalPages) {
      setPage(pagination.totalPages);
    }
  }, [pagination, page]);

  async function save(values) {
    if (editing?.id) await api.updateStudent(editing.id, values);
    else await api.createStudent(values);
    setNotice(editing?.id ? 'Student updated.' : 'Student added.');
    reload();
  }

  async function remove(student) {
    if (!window.confirm(`Delete student ${student.name}?`)) return;
    await api.deleteStudent(student.id);
    setNotice('Student deleted.');
    reload();
  }

  return (
    <div className="view">
      <div className="view__head">
        <SearchBar
          value={q} onChange={(value) => { setQ(value); setPage(1); }} placeholder="Search name, email, program or class…"
          filter={status} onFilter={(value) => { setStatus(value); setPage(1); }} filterLabel="Filter by status"
          options={[
            { value: '', label: 'All statuses' },
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
            { value: 'graduated', label: 'Graduated' },
          ]}
        />
        {isAdmin && (
        <div className="view__actions">
          <a
            className="btn btn--ghost" href={api.exportStudentsCsvUrl({ q, status })}
            download aria-label="Export matching students as CSV (demo data)"
          >
            Export CSV
          </a>
          <button type="button" className="btn btn--primary" onClick={() => setEditing({})}>+ Add student</button>
        </div>
        )}
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {loading && !data ? <Loading label="Loading students…" />
        : error ? <ErrorState message={error} onRetry={reload} />
          : !rows.length ? <EmptyState title="No students found" hint="Try a different search, or add the first student." />
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th scope="col">Student</th><th scope="col">Program</th><th scope="col">Class</th><th scope="col">Year</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {rows.map((student) => (
                      <tr key={student.id}>
                        <td>
                          <div className="person">
                            <span className="avatar" aria-hidden="true">{initials(student.name)}</span>
                            <div><strong>{student.name}</strong><span>{student.email}</span></div>
                          </div>
                        </td>
                        <td>{student.program}</td>
                        <td>{student.classGroup}</td>
                        <td>{student.year}</td>
                        <td><StatusPill status={student.status} /></td>
                        <td className="row-actions">
                          {isAdmin && (<>
                          <button type="button" className="btn btn--ghost btn--small" onClick={() => setEditing(student)}>Edit</button>
                          <button type="button" className="btn btn--danger btn--small" onClick={() => remove(student)}>Delete</button>
                          </>)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
      <Pagination pagination={pagination} onPage={setPage} label="Students" />
      {isAdmin && editing && (
        <EntityForm
          title={editing.id ? 'Edit student' : 'Add student'}
          fields={FIELDS} initial={editing} onSubmit={save} onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
