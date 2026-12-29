import { useState } from 'react';
import { api } from '../lib/api.js';
import { useResource } from '../hooks/useResource.js';
import EntityForm from '../components/EntityForm.jsx';
import SearchBar from '../components/SearchBar.jsx';
import { EmptyState, ErrorState, Loading } from '../components/States.jsx';

export default function CoursesView({ user }) {
  const isAdmin = user?.role === 'admin';
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');
  const courses = useResource(() => api.courses({ q }), [q]);
  const teachers = useResource(() => api.teachers());

  const fields = [
    { name: 'code', label: 'Course code', placeholder: 'CS301' },
    { name: 'title', label: 'Course title', wide: true },
    {
      name: 'teacherId', label: 'Teacher', type: 'select', wide: true,
      options: (teachers.data || []).map((t) => ({ value: t.id, label: `${t.name} — ${t.subject}` })),
    },
    { name: 'classGroup', label: 'Class', placeholder: 'CS-3A' },
    { name: 'room', label: 'Room', required: false, placeholder: 'Block A · Room 12' },
    { name: 'schedule', label: 'Schedule', required: false, placeholder: 'Mon/Wed 09:00' },
    { name: 'credits', label: 'Credits', type: 'number', min: 1, max: 6, default: 3 },
    { name: 'capacity', label: 'Capacity', type: 'number', min: 1, max: 500, default: 40 },
  ];

  async function save(values) {
    if (editing?.id) await api.updateCourse(editing.id, values);
    else await api.createCourse(values);
    setNotice(editing?.id ? 'Course updated.' : 'Course added.');
    courses.reload();
  }

  async function remove(course) {
    if (!window.confirm(`Delete course ${course.code} — ${course.title}?`)) return;
    await api.deleteCourse(course.id);
    setNotice('Course deleted.');
    courses.reload();
  }

  const { data, error, loading } = courses;
  return (
    <div className="view">
      <div className="view__head">
        <SearchBar value={q} onChange={setQ} placeholder="Search code, title, class or room…" />
        {isAdmin && <button type="button" className="btn btn--primary" onClick={() => setEditing({})}>+ Add course</button>}
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {loading && !data ? <Loading label="Loading courses…" />
        : error ? <ErrorState message={error} onRetry={courses.reload} />
          : !data?.length ? <EmptyState title="No courses found" hint="Try a different search, or add the first course." />
            : (
              <div className="course-grid">
                {data.map((course) => (
                  <article className="course-card course-card--large" data-tilt="6" key={course.id}>
                    <p className="course-card__code">{course.code} · {course.classGroup} · {course.credits} credits</p>
                    <h3>{course.title}</h3>
                    <p>{course.teacherName}</p>
                    <p className="muted">{course.schedule || 'Schedule TBA'} · {course.room || 'Room TBA'}</p>
                    <div
                      className="capacity" role="img"
                      aria-label={`${course.enrolled} of ${course.capacity} seats filled`}
                    >
                      <span style={{ width: `${Math.min(100, (course.enrolled / course.capacity) * 100)}%` }} />
                    </div>
                    <p className="muted">{course.enrolled}/{course.capacity} enrolled</p>
                    {isAdmin && (
                    <div className="row-actions">
                      <button type="button" className="btn btn--ghost btn--small" onClick={() => setEditing(course)}>Edit</button>
                      <button type="button" className="btn btn--danger btn--small" onClick={() => remove(course)}>Delete</button>
                    </div>
                    )}
                  </article>
                ))}
              </div>
            )}
      {isAdmin && editing && (
        <EntityForm
          title={editing.id ? 'Edit course' : 'Add course'}
          fields={fields} initial={editing} onSubmit={save} onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
