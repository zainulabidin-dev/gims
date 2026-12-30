import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { api, normalizeList, unwrap } from '../services/api.js';
import { useAuth } from '../app/AuthContext.jsx';
import { useFeedback } from '../app/FeedbackContext.jsx';
import { useDebounced, useResource } from '../hooks/useResource.js';
import { useListParams } from '../hooks/useListParams.js';
import {
  Badge,
  DetailList,
  DownloadLink,
  EmptyState,
  ErrorState,
  FormModal,
  PageHeader,
  Pagination,
  SearchInput,
  Skeleton,
  SortSelect,
} from '../components/ui.jsx';
import { idOf, titleCase } from '../lib/format.js';

function useOptions(loader, enabled = true) {
  const { data } = useResource(async () => (enabled ? normalizeList(await loader()).data : []), [enabled]);
  return data || [];
}

const STATUS_OPTIONS = ['active', 'inactive'].map((value) => ({ value, label: titleCase(value) }));

export function CoursesPage() {
  const { isAdmin } = useAuth();
  const { toast, confirm } = useFeedback();
  const list = useListParams({ defaultSort: 'name' });
  const debouncedQ = useDebounced(list.q);
  const [formState, setFormState] = useState(null);
  const teachers = useOptions(() => api.teachers.list({ pageSize: 100, sort: 'name' }), isAdmin);
  const classes = useOptions(() => api.classes.list({ pageSize: 100, sort: 'name' }), isAdmin);

  const { data, error, errorStatus, loading, reload } = useResource(
    async () => normalizeList(await api.courses.list(list.apiParams({ q: debouncedQ }))),
    [debouncedQ, list.page, list.sort, list.order],
  );

  const fields = [
    { name: 'code', label: 'Course code', required: true, placeholder: 'e.g. CS-301' },
    { name: 'name', label: 'Course name', required: true },
    { name: 'description', label: 'Description', type: 'textarea', full: true },
    { name: 'creditHours', label: 'Credit hours', type: 'number', min: 0, max: 12, step: 0.5 },
    {
      name: 'teacherId',
      label: 'Teacher',
      type: 'select',
      options: teachers.map((t) => ({ value: idOf(t), label: t.name })),
      placeholder: teachers.length ? 'Select teacher' : 'No teachers available',
    },
    {
      name: 'classId',
      label: 'Class',
      type: 'select',
      options: classes.map((c) => ({ value: idOf(c), label: c.name || c.classGroup })),
      placeholder: classes.length ? 'Select class' : 'No classes available',
    },
    { name: 'capacity', label: 'Capacity', type: 'number', min: 1, max: 500 },
    { name: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS, defaultValue: 'active' },
  ];

  async function handleDelete(course) {
    const ok = await confirm({
      title: `Delete ${course.name}?`,
      message: 'Enrolments, timetable entries and results for this course may be affected.',
      confirmLabel: 'Delete course',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.courses.remove(idOf(course));
      toast('Course deleted.');
      reload();
    } catch (err) {
      toast(err.message || 'Could not delete the course.', 'error');
    }
  }

  return (
    <>
      <PageHeader
        title="Courses"
        subtitle="Subjects taught across the college, with teachers and enrolment."
        actions={
          isAdmin && (
            <button type="button" className="btn btn--primary" onClick={() => setFormState({ mode: 'create' })}>
              <Plus size={18} aria-hidden /> Add course
            </button>
          )
        }
      />
      <div className="toolbar">
        <SearchInput label="Search courses" placeholder="Course name or code…" value={list.q} onChange={list.setQ} />
        <SortSelect
          value={{ sort: list.sort, order: list.order }}
          onChange={list.setSort}
          options={[
            { sort: 'name', order: 'asc', label: 'Name A–Z' },
            { sort: 'name', order: 'desc', label: 'Name Z–A' },
            { sort: 'code', order: 'asc', label: 'Course code' },
          ]}
        />
      </div>
      {loading && <Skeleton rows={8} label="Loading courses" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && data?.data.length === 0 && (
        <EmptyState title="No courses found" message="Try a different search." />
      )}
      {!loading && !error && data?.data.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Teacher</th>
                  <th>Class</th>
                  <th>Enrolled</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data.data.map((course) => (
                  <tr key={idOf(course)}>
                    <td data-label="Course">
                      <Link className="table__link" to={`/courses/${idOf(course)}`}>
                        {course.name || course.title}
                      </Link>
                      <small className="table__sub">
                        {[course.code, course.creditHours && `${course.creditHours} credit hours`]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </td>
                    <td data-label="Teacher">{course.teacherName || course.teacher?.name || '—'}</td>
                    <td data-label="Class">{course.classGroup || course.className || '—'}</td>
                    <td data-label="Enrolled" className="num">
                      {course.enrolledCount ?? course.enrolmentCount ?? '—'}
                      {course.capacity ? ` / ${course.capacity}` : ''}
                    </td>
                    <td data-label="Status">
                      <Badge value={course.status} />
                    </td>
                    <td className="table__actions">
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Edit ${course.name}`}
                            onClick={() => setFormState({ mode: 'edit', record: course })}
                          >
                            <Pencil size={18} aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            aria-label={`Delete ${course.name}`}
                            onClick={() => handleDelete(course)}
                          >
                            <Trash2 size={18} aria-hidden />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination pagination={data.pagination} onPage={list.setPage} />
        </>
      )}
      {formState && (
        <FormModal
          title={formState.mode === 'create' ? 'Add course' : `Edit ${formState.record.name}`}
          fields={fields}
          initial={formState.record || {}}
          submitLabel={formState.mode === 'create' ? 'Add course' : 'Save changes'}
          onClose={() => setFormState(null)}
          onSubmit={async (values) => {
            if (formState.mode === 'create') await api.courses.create(values);
            else await api.courses.update(idOf(formState.record), values);
            toast(formState.mode === 'create' ? 'Course added.' : 'Course updated.');
            reload();
          }}
        />
      )}
    </>
  );
}

export function CourseDetailPage() {
  const { id } = useParams();
  const { isAdmin, isTeacher } = useAuth();
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const teachers = useOptions(() => api.teachers.list({ pageSize: 100, sort: 'name' }), isAdmin);
  const students = useOptions(() => api.students.list({ pageSize: 100, sort: 'name' }), isAdmin);
  const { data, error, errorStatus, loading, reload } = useResource(
    async () => unwrap(await api.courses.get(id)),
    [id],
  );
  const course = data?.course || data;
  const enrolments = data?.enrolments || course?.enrolments || data?.students || course?.students || [];

  if (loading) return <Skeleton rows={8} label="Loading course" />;
  if (error) return <ErrorState message={error} status={errorStatus} onRetry={reload} />;
  if (!course) return <EmptyState title="Course not found" />;

  return (
    <>
      <PageHeader
        title={course.name || course.title}
        subtitle={[course.code, course.teacherName && `Taught by ${course.teacherName}`, course.classGroup]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <>
            {(isAdmin || isTeacher) && (
              <Link className="btn btn--ghost" to={`/attendance?courseId=${id}`}>
                Mark attendance
              </Link>
            )}
            {isAdmin && (
              <>
                <button type="button" className="btn btn--ghost" onClick={() => setEnrolling(true)}>
                  <UserPlus size={18} aria-hidden /> Enrol student
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => setEditing(true)}>
                  <Pencil size={18} aria-hidden /> Edit
                </button>
                <button
                  type="button"
                  className="btn btn--danger-ghost"
                  onClick={async () => {
                    const ok = await confirm({
                      title: `Delete ${course.name}?`,
                      message: 'Enrolments and results may be affected.',
                      confirmLabel: 'Delete course',
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await api.courses.remove(id);
                      toast('Course deleted.');
                      navigate('/courses');
                    } catch (err) {
                      toast(err.message || 'Could not delete.', 'error');
                    }
                  }}
                >
                  <Trash2 size={18} aria-hidden /> Delete
                </button>
              </>
            )}
          </>
        }
      />
      <div className="dashboard-grid">
        <section className="panel" aria-label="Course details">
          <div className="panel__head">
            <h2>Details</h2>
            <Badge value={course.status} />
          </div>
          <DetailList
            items={[
              { label: 'Code', value: course.code },
              { label: 'Teacher', value: course.teacherName || course.teacher?.name },
              { label: 'Class', value: course.classGroup || course.className },
              { label: 'Credit hours', value: course.creditHours },
              {
                label: 'Enrolled',
                value:
                  course.enrolledCount !== undefined
                    ? `${course.enrolledCount}${course.capacity ? ` of ${course.capacity}` : ''}`
                    : null,
              },
              { label: 'Description', value: course.description },
            ]}
          />
        </section>
      </div>
      <section className="panel" aria-labelledby="course-students">
        <div className="panel__head">
          <h2 id="course-students">Enrolled students</h2>
        </div>
        {enrolments.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Roll number</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {enrolments.map((entry, i) => {
                  const student = entry.student || entry;
                  return (
                    <tr key={idOf(entry) || i}>
                      <td data-label="Student">
                        {idOf(student) ? (
                          <Link className="table__link" to={`/students/${idOf(student)}`}>
                            {student.name || entry.studentName}
                          </Link>
                        ) : (
                          student.name || entry.studentName || 'Student'
                        )}
                      </td>
                      <td data-label="Roll number" className="num">
                        {student.rollNumber || entry.rollNumber || '—'}
                      </td>
                      <td data-label="Status">
                        <Badge value={entry.status} />
                      </td>
                      <td className="table__actions">
                        {isAdmin && (entry.studentId || (entry.student && entry.courseId)) && (
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            aria-label={`Remove ${student.name || 'student'} from this course`}
                            onClick={async () => {
                              const ok = await confirm({
                                title: 'Remove enrolment?',
                                message: `${student.name || 'This student'} will be removed from ${course.name}.`,
                                confirmLabel: 'Remove',
                                danger: true,
                              });
                              if (!ok) return;
                              try {
                                await api.enrolments.remove(idOf(entry));
                                toast('Enrolment removed.');
                                reload();
                              } catch (err) {
                                toast(err.message || 'Could not remove enrolment.', 'error');
                              }
                            }}
                          >
                            <Trash2 size={18} aria-hidden />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No students enrolled yet"
            message={isAdmin ? 'Use “Enrol student” to add the first student.' : undefined}
          />
        )}
      </section>
      {editing && (
        <FormModal
          title={`Edit ${course.name}`}
          fields={[
            { name: 'code', label: 'Course code', required: true },
            { name: 'name', label: 'Course name', required: true },
            { name: 'description', label: 'Description', type: 'textarea', full: true },
            { name: 'creditHours', label: 'Credit hours', type: 'number', min: 0, max: 12, step: 0.5 },
            {
              name: 'teacherId',
              label: 'Teacher',
              type: 'select',
              options: teachers.map((t) => ({ value: idOf(t), label: t.name })),
            },
            { name: 'capacity', label: 'Capacity', type: 'number', min: 1, max: 500 },
            { name: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS },
          ]}
          initial={course}
          submitLabel="Save changes"
          onClose={() => setEditing(false)}
          onSubmit={async (values) => {
            await api.courses.update(id, values);
            toast('Course updated.');
            reload();
          }}
        />
      )}
      {enrolling && (
        <FormModal
          title={`Enrol a student in ${course.name}`}
          fields={[
            {
              name: 'studentId',
              label: 'Student',
              type: 'select',
              required: true,
              options: students.map((s) => ({
                value: idOf(s),
                label: `${s.name}${s.rollNumber ? ` (${s.rollNumber})` : ''}`,
              })),
              placeholder: students.length ? 'Select student' : 'No students available',
            },
            {
              name: 'status',
              label: 'Status',
              type: 'select',
              defaultValue: 'active',
              options: ['active', 'completed', 'dropped'].map((value) => ({ value, label: titleCase(value) })),
            },
          ]}
          submitLabel="Enrol student"
          onClose={() => setEnrolling(false)}
          onSubmit={async (values) => {
            await api.enrolments.create({ ...values, courseId: id });
            toast('Student enrolled.');
            reload();
          }}
        />
      )}
    </>
  );
}

export function ClassesPage() {
  const { isAdmin } = useAuth();
  const { toast, confirm } = useFeedback();
  const list = useListParams({ defaultSort: 'name' });
  const debouncedQ = useDebounced(list.q);
  const [formState, setFormState] = useState(null);
  const teachers = useOptions(() => api.teachers.list({ pageSize: 100, sort: 'name' }), isAdmin);
  const { data, error, errorStatus, loading, reload } = useResource(
    async () => normalizeList(await api.classes.list(list.apiParams({ q: debouncedQ }))),
    [debouncedQ, list.page, list.sort, list.order],
  );

  const fields = [
    { name: 'name', label: 'Class name', required: true, placeholder: 'e.g. BSCS-3A' },
    { name: 'classGroup', label: 'Class group', placeholder: 'e.g. BSCS-3A' },
    { name: 'program', label: 'Program', placeholder: 'e.g. BS Computer Science' },
    { name: 'year', label: 'Year', type: 'number', min: 1, max: 8 },
    { name: 'section', label: 'Section', placeholder: 'e.g. A' },
    { name: 'room', label: 'Room' },
    { name: 'capacity', label: 'Capacity', type: 'number', min: 1, max: 500 },
    {
      name: 'classTeacherId',
      label: 'Class teacher',
      type: 'select',
      options: teachers.map((t) => ({ value: idOf(t), label: t.name })),
      placeholder: teachers.length ? 'Select teacher' : 'No teachers available',
    },
    { name: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS, defaultValue: 'active' },
  ];

  async function handleDelete(cls) {
    const ok = await confirm({
      title: `Delete ${cls.name || cls.classGroup}?`,
      message: 'Students, timetable entries and attendance for this class may be affected.',
      confirmLabel: 'Delete class',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.classes.remove(idOf(cls));
      toast('Class deleted.');
      reload();
    } catch (err) {
      toast(err.message || 'Could not delete the class.', 'error');
    }
  }

  return (
    <>
      <PageHeader
        title="Classes"
        subtitle="Class groups, rooms and class teachers."
        actions={
          isAdmin && (
            <button type="button" className="btn btn--primary" onClick={() => setFormState({ mode: 'create' })}>
              <Plus size={18} aria-hidden /> Add class
            </button>
          )
        }
      />
      <div className="toolbar">
        <SearchInput label="Search classes" placeholder="Class name or program…" value={list.q} onChange={list.setQ} />
        <SortSelect
          value={{ sort: list.sort, order: list.order }}
          onChange={list.setSort}
          options={[
            { sort: 'name', order: 'asc', label: 'Name A–Z' },
            { sort: 'name', order: 'desc', label: 'Name Z–A' },
            { sort: 'program', order: 'asc', label: 'Program' },
          ]}
        />
      </div>
      {loading && <Skeleton rows={8} label="Loading classes" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && data?.data.length === 0 && (
        <EmptyState title="No classes found" message="Try a different search." />
      )}
      {!loading && !error && data?.data.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Class</th>
                  <th>Program</th>
                  <th>Room</th>
                  <th>Students</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data.data.map((cls) => (
                  <tr key={idOf(cls)}>
                    <td data-label="Class">
                      <strong>{cls.name || cls.classGroup}</strong>
                      <small className="table__sub">
                        {[
                          cls.classGroup && cls.classGroup !== cls.name ? cls.classGroup : null,
                          cls.year && `Year ${cls.year}`,
                          cls.section && `Section ${cls.section}`,
                          cls.classTeacherName,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </td>
                    <td data-label="Program">{cls.program || '—'}</td>
                    <td data-label="Room">{cls.room || '—'}</td>
                    <td data-label="Students" className="num">
                      {cls.studentCount ?? cls.studentsCount ?? '—'}
                      {cls.capacity ? ` / ${cls.capacity}` : ''}
                    </td>
                    <td data-label="Status">
                      <Badge value={cls.status} />
                    </td>
                    <td className="table__actions">
                      <DownloadLink href={api.downloadUrl(`/api/reports/classes/${idOf(cls)}/students.pdf`)}>
                        Students PDF
                      </DownloadLink>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Edit ${cls.name || cls.classGroup}`}
                            onClick={() => setFormState({ mode: 'edit', record: cls })}
                          >
                            <Pencil size={18} aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            aria-label={`Delete ${cls.name || cls.classGroup}`}
                            onClick={() => handleDelete(cls)}
                          >
                            <Trash2 size={18} aria-hidden />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination pagination={data.pagination} onPage={list.setPage} />
        </>
      )}
      {formState && (
        <FormModal
          title={
            formState.mode === 'create' ? 'Add class' : `Edit ${formState.record.name || formState.record.classGroup}`
          }
          fields={fields}
          initial={formState.record || {}}
          submitLabel={formState.mode === 'create' ? 'Add class' : 'Save changes'}
          onClose={() => setFormState(null)}
          onSubmit={async (values) => {
            if (formState.mode === 'create') await api.classes.create(values);
            else await api.classes.update(idOf(formState.record), values);
            toast(formState.mode === 'create' ? 'Class added.' : 'Class updated.');
            reload();
          }}
        />
      )}
    </>
  );
}
