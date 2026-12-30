import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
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
  Select,
  Skeleton,
  SortSelect,
} from '../components/ui.jsx';
import { dayName, formatDate, formatMoney, idOf, percent, titleCase } from '../lib/format.js';

export function SummaryPanel({ title, summary }) {
  if (!summary || typeof summary !== 'object') return null;
  const entries = Object.entries(summary).filter(([, v]) => ['number', 'string'].includes(typeof v));
  if (!entries.length) return null;
  return (
    <section className="panel" aria-label={title}>
      <div className="panel__head">
        <h2>{title}</h2>
      </div>
      <dl className="summary-list">
        {entries.slice(0, 8).map(([key, value]) => (
          <div key={key}>
            <dt>{titleCase(key)}</dt>
            <dd>
              {typeof value !== 'number'
                ? value
                : /percent|percentage|attendance/i.test(key) && value <= 100
                  ? percent(value)
                  : /fee|balance|paid|amount|total|outstanding|collected/i.test(key)
                    ? formatMoney(value)
                    : value.toLocaleString('en-PK')}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function useClassOptions(enabled) {
  const { data } = useResource(
    async () => (enabled ? normalizeList(await api.classes.list({ pageSize: 100, sort: 'name' })).data : []),
    [enabled],
  );
  return (data || []).map((cls) => ({
    value: idOf(cls),
    label: cls.name || cls.classGroup || cls.title || idOf(cls),
    classGroup: cls.classGroup || cls.name || '',
  }));
}

const STUDENT_STATUS = ['active', 'inactive', 'graduated'].map((value) => ({ value, label: titleCase(value) }));

function studentFields(classOptions) {
  return [
    { name: 'rollNumber', label: 'Roll number', required: true, placeholder: 'e.g. 2026-CS-014' },
    { name: 'name', label: 'Full name', required: true },
    { name: 'email', label: 'Email', type: 'email', required: true },
    { name: 'phone', label: 'Phone', type: 'tel' },
    { name: 'program', label: 'Program', required: true, placeholder: 'e.g. BS Computer Science' },
    {
      name: 'classId',
      label: 'Class',
      type: 'select',
      options: classOptions,
      placeholder: classOptions.length ? 'Select class' : 'No classes available',
    },
    { name: 'classGroup', label: 'Class group', placeholder: 'e.g. BSCS-3A' },
    { name: 'year', label: 'Year', type: 'number', min: 1, max: 8 },
    { name: 'status', label: 'Status', type: 'select', options: STUDENT_STATUS, defaultValue: 'active' },
    { name: 'enrolledAt', label: 'Enrolled on', type: 'date' },
    { name: 'guardianName', label: 'Guardian name' },
    { name: 'guardianPhone', label: 'Guardian phone', type: 'tel' },
  ];
}

export function StudentsPage() {
  const { isAdmin } = useAuth();
  const { toast, confirm } = useFeedback();
  const list = useListParams({ defaultSort: 'name' });
  const debouncedQ = useDebounced(list.q);
  const [formState, setFormState] = useState(null); // {mode, record}
  const classOptions = useClassOptions(true);
  const status = list.filter('status');
  const classId = list.filter('classId');

  const { data, error, errorStatus, loading, reload } = useResource(
    async () => normalizeList(await api.students.list(list.apiParams({ q: debouncedQ, status, classId }))),
    [debouncedQ, status, classId, list.page, list.sort, list.order],
  );

  async function handleDelete(student) {
    const ok = await confirm({
      title: `Delete ${student.name}?`,
      message: 'This removes the student record. Fee and attendance history may be affected.',
      confirmLabel: 'Delete student',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.students.remove(idOf(student));
      toast('Student deleted.');
      reload();
    } catch (err) {
      toast(err.message || 'Could not delete the student.', 'error');
    }
  }

  return (
    <>
      <PageHeader
        title="Students"
        subtitle="Search by name, roll number, email, phone or class."
        actions={
          <>
            <DownloadLink href={api.studentsCsvUrl({ q: debouncedQ, status, classId })}>Export CSV</DownloadLink>
            {isAdmin && (
              <button type="button" className="btn btn--primary" onClick={() => setFormState({ mode: 'create' })}>
                <Plus size={18} aria-hidden /> Add student
              </button>
            )}
          </>
        }
      />
      <div className="toolbar">
        <SearchInput
          label="Search students"
          placeholder="Name, roll number, email, phone…"
          value={list.q}
          onChange={list.setQ}
        />
        <Select
          label="Status"
          value={status}
          onChange={(v) => list.setFilter('status', v)}
          options={STUDENT_STATUS}
          allLabel="All statuses"
        />
        {classOptions.length > 0 && (
          <Select
            label="Class"
            value={classId}
            onChange={(v) => list.setFilter('classId', v)}
            options={classOptions}
            allLabel="All classes"
          />
        )}
        <SortSelect
          value={{ sort: list.sort, order: list.order }}
          onChange={list.setSort}
          options={[
            { sort: 'name', order: 'asc', label: 'Name A–Z' },
            { sort: 'name', order: 'desc', label: 'Name Z–A' },
            { sort: 'rollNumber', order: 'asc', label: 'Roll number' },
            { sort: 'enrolledAt', order: 'desc', label: 'Recently enrolled' },
          ]}
        />
      </div>
      {loading && <Skeleton rows={8} label="Loading students" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && data?.data.length === 0 && (
        <EmptyState title="No students found" message="Try a different search or clear the filters." />
      )}
      {!loading && !error && data?.data.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Roll number</th>
                  <th>Program</th>
                  <th>Class</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data.data.map((student) => (
                  <tr key={idOf(student)}>
                    <td data-label="Student">
                      <Link className="table__link" to={`/students/${idOf(student)}`}>
                        {student.name}
                      </Link>
                      <small className="table__sub">
                        {student.email}
                        {student.phone ? ` · ${student.phone}` : ''}
                      </small>
                    </td>
                    <td data-label="Roll number" className="num">
                      {student.rollNumber || '—'}
                    </td>
                    <td data-label="Program">
                      {student.program || '—'}
                      {student.year ? ` · Year ${student.year}` : ''}
                    </td>
                    <td data-label="Class">{student.classGroup || student.className || '—'}</td>
                    <td data-label="Status">
                      <Badge value={student.status} />
                    </td>
                    <td className="table__actions">
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Edit ${student.name}`}
                            onClick={() => setFormState({ mode: 'edit', record: student })}
                          >
                            <Pencil size={18} aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            aria-label={`Delete ${student.name}`}
                            onClick={() => handleDelete(student)}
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
          title={formState.mode === 'create' ? 'Add student' : `Edit ${formState.record.name}`}
          fields={studentFields(classOptions)}
          initial={
            formState.record ? { ...formState.record, enrolledAt: formState.record.enrolledAt?.slice(0, 10) } : {}
          }
          submitLabel={formState.mode === 'create' ? 'Add student' : 'Save changes'}
          onClose={() => setFormState(null)}
          onSubmit={async (values) => {
            const selectedClass = classOptions.find((option) => option.value === values.classId);
            const payload = { ...values, classGroup: values.classGroup || selectedClass?.classGroup || undefined };
            if (formState.mode === 'create') await api.students.create(payload);
            else await api.students.update(idOf(formState.record), payload);
            toast(formState.mode === 'create' ? 'Student added.' : 'Student updated.');
            reload();
          }}
        />
      )}
    </>
  );
}

export function StudentDetailPage() {
  const { id } = useParams();
  const { user, isAdmin, isStudent } = useAuth();
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const classOptions = useClassOptions(isAdmin);
  const { data, error, errorStatus, loading, reload } = useResource(
    async () => unwrap(await api.students.get(id)),
    [id],
  );
  const student = data?.student || data;
  const enrolments = data?.enrolments || student?.enrolments || [];
  const courses = data?.courses || student?.courses || [];
  const isOwn = isStudent && String(user?.studentId) === String(id);

  if (loading) return <Skeleton rows={8} label="Loading student" />;
  if (error) return <ErrorState message={error} status={errorStatus} onRetry={reload} />;
  if (!student) return <EmptyState title="Student not found" />;

  return (
    <>
      <PageHeader
        title={student.name}
        subtitle={[student.rollNumber && `Roll ${student.rollNumber}`, student.program, student.classGroup]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <>
            <DownloadLink href={api.downloadUrl(`/api/reports/students/${id}.pdf`)}>Student PDF</DownloadLink>
            {(isAdmin || isOwn) && (
              <>
                <DownloadLink href={api.downloadUrl(`/api/reports/students/${id}/fee-statement.pdf`)}>
                  Fee statement
                </DownloadLink>
                <DownloadLink href={api.downloadUrl(`/api/reports/students/${id}/result-card.pdf`)}>
                  Result card
                </DownloadLink>
              </>
            )}
            {isAdmin && (
              <>
                <button type="button" className="btn btn--ghost" onClick={() => setEditing(true)}>
                  <Pencil size={18} aria-hidden /> Edit
                </button>
                <button
                  type="button"
                  className="btn btn--danger-ghost"
                  onClick={async () => {
                    const ok = await confirm({
                      title: `Delete ${student.name}?`,
                      message: 'This removes the student record.',
                      confirmLabel: 'Delete student',
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await api.students.remove(id);
                      toast('Student deleted.');
                      navigate('/students');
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
        <section className="panel" aria-label="Student details">
          <div className="panel__head">
            <h2>Details</h2>
            <Badge value={student.status} />
          </div>
          <DetailList
            items={[
              { label: 'Roll number', value: student.rollNumber },
              { label: 'Email', value: student.email },
              { label: 'Phone', value: student.phone },
              { label: 'Program', value: student.program },
              { label: 'Class', value: student.classGroup || student.className },
              { label: 'Year', value: student.year },
              { label: 'Enrolled', value: student.enrolledAt ? formatDate(student.enrolledAt) : null },
              { label: 'Guardian', value: student.guardianName },
              { label: 'Guardian phone', value: student.guardianPhone },
            ]}
          />
          {(isAdmin || isOwn) && (
            <p className="panel__links">
              <Link to={`/fees?q=${encodeURIComponent(student.rollNumber || student.name)}`}>Fee records</Link>
              <Link to="/attendance">Attendance</Link>
              <Link to="/results">Results</Link>
            </p>
          )}
        </section>
        <SummaryPanel title="Attendance summary" summary={data?.attendanceSummary || student.attendanceSummary} />
        <SummaryPanel title="Fee summary" summary={data?.feeSummary || student.feeSummary} />
        <SummaryPanel title="Results summary" summary={data?.resultsSummary || student.resultsSummary} />
      </div>

      <section className="panel" aria-labelledby="student-courses">
        <div className="panel__head">
          <h2 id="student-courses">Enrolled courses</h2>
        </div>
        {enrolments.length || courses.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Code</th>
                  <th>Teacher</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(enrolments.length ? enrolments : courses).map((entry, i) => {
                  const course = entry.course || entry;
                  return (
                    <tr key={idOf(entry) || i}>
                      <td data-label="Course">
                        {idOf(course) ? (
                          <Link className="table__link" to={`/courses/${idOf(course)}`}>
                            {course.name || course.title || 'Course'}
                          </Link>
                        ) : (
                          course.name || course.title || 'Course'
                        )}
                      </td>
                      <td data-label="Code">{course.code || '—'}</td>
                      <td data-label="Teacher">{entry.teacherName || course.teacherName || '—'}</td>
                      <td data-label="Status">
                        <Badge value={entry.status || course.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No enrolments yet" message="Courses this student is enrolled in will appear here." />
        )}
      </section>

      {editing && (
        <FormModal
          title={`Edit ${student.name}`}
          fields={studentFields(classOptions)}
          initial={{ ...student, enrolledAt: student.enrolledAt?.slice(0, 10) }}
          submitLabel="Save changes"
          onClose={() => setEditing(false)}
          onSubmit={async (values) => {
            await api.students.update(id, values);
            toast('Student updated.');
            reload();
          }}
        />
      )}
    </>
  );
}

const TEACHER_FIELDS = [
  { name: 'name', label: 'Full name', required: true },
  { name: 'email', label: 'Email', type: 'email', required: true },
  { name: 'phone', label: 'Phone', type: 'tel' },
  { name: 'department', label: 'Department', placeholder: 'e.g. Computer Science' },
  { name: 'subject', label: 'Subject' },
  { name: 'qualification', label: 'Qualification' },
  {
    name: 'status',
    label: 'Status',
    type: 'select',
    defaultValue: 'active',
    options: ['active', 'inactive', 'on-leave'].map((value) => ({ value, label: titleCase(value) })),
  },
];

export function TeachersPage() {
  const { isAdmin } = useAuth();
  const { toast, confirm } = useFeedback();
  const list = useListParams({ defaultSort: 'name' });
  const debouncedQ = useDebounced(list.q);
  const [formState, setFormState] = useState(null);
  const department = list.filter('department');
  const debouncedDepartment = useDebounced(department);
  const { data, error, errorStatus, loading, reload } = useResource(
    async () =>
      normalizeList(await api.teachers.list(list.apiParams({ q: debouncedQ, department: debouncedDepartment }))),
    [debouncedQ, debouncedDepartment, list.page, list.sort, list.order],
  );

  async function handleDelete(teacher) {
    const ok = await confirm({
      title: `Delete ${teacher.name}?`,
      message: 'Assigned courses and timetable entries may be affected.',
      confirmLabel: 'Delete teacher',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.teachers.remove(idOf(teacher));
      toast('Teacher deleted.');
      reload();
    } catch (err) {
      toast(err.message || 'Could not delete the teacher.', 'error');
    }
  }

  return (
    <>
      <PageHeader
        title="Teachers"
        subtitle="Faculty, departments and assigned teaching."
        actions={
          isAdmin && (
            <button type="button" className="btn btn--primary" onClick={() => setFormState({ mode: 'create' })}>
              <Plus size={18} aria-hidden /> Add teacher
            </button>
          )
        }
      />
      <div className="toolbar">
        <SearchInput
          label="Search teachers"
          placeholder="Name, email, department…"
          value={list.q}
          onChange={list.setQ}
        />
        <label className="field field--inline">
          <span>Department</span>
          <input
            type="text"
            value={department}
            placeholder="Any"
            onChange={(e) => list.setFilter('department', e.target.value)}
          />
        </label>
        <SortSelect
          value={{ sort: list.sort, order: list.order }}
          onChange={list.setSort}
          options={[
            { sort: 'name', order: 'asc', label: 'Name A–Z' },
            { sort: 'name', order: 'desc', label: 'Name Z–A' },
            { sort: 'department', order: 'asc', label: 'Department' },
          ]}
        />
      </div>
      {loading && <Skeleton rows={8} label="Loading teachers" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && data?.data.length === 0 && (
        <EmptyState title="No teachers found" message="Try a different search." />
      )}
      {!loading && !error && data?.data.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Teacher</th>
                  <th>Department</th>
                  <th>Subject</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data.data.map((teacher) => (
                  <tr key={idOf(teacher)}>
                    <td data-label="Teacher">
                      <Link className="table__link" to={`/teachers/${idOf(teacher)}`}>
                        {teacher.name}
                      </Link>
                      <small className="table__sub">
                        {teacher.email}
                        {teacher.phone ? ` · ${teacher.phone}` : ''}
                      </small>
                    </td>
                    <td data-label="Department">{teacher.department || '—'}</td>
                    <td data-label="Subject">{teacher.subject || teacher.qualification || '—'}</td>
                    <td data-label="Status">
                      <Badge value={teacher.status} />
                    </td>
                    <td className="table__actions">
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Edit ${teacher.name}`}
                            onClick={() => setFormState({ mode: 'edit', record: teacher })}
                          >
                            <Pencil size={18} aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            aria-label={`Delete ${teacher.name}`}
                            onClick={() => handleDelete(teacher)}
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
          title={formState.mode === 'create' ? 'Add teacher' : `Edit ${formState.record.name}`}
          fields={TEACHER_FIELDS}
          initial={formState.record || {}}
          submitLabel={formState.mode === 'create' ? 'Add teacher' : 'Save changes'}
          onClose={() => setFormState(null)}
          onSubmit={async (values) => {
            if (formState.mode === 'create') await api.teachers.create(values);
            else await api.teachers.update(idOf(formState.record), values);
            toast(formState.mode === 'create' ? 'Teacher added.' : 'Teacher updated.');
            reload();
          }}
        />
      )}
    </>
  );
}

export function TeacherDetailPage() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const { data, error, errorStatus, loading, reload } = useResource(
    async () => unwrap(await api.teachers.get(id)),
    [id],
  );
  const teacher = data?.teacher || data;
  const courses = data?.courses || data?.assignedCourses || teacher?.courses || [];
  const classes = data?.classes || data?.assignedClasses || teacher?.classes || [];
  const timetable = data?.timetable || teacher?.timetable || [];

  if (loading) return <Skeleton rows={8} label="Loading teacher" />;
  if (error) return <ErrorState message={error} status={errorStatus} onRetry={reload} />;
  if (!teacher) return <EmptyState title="Teacher not found" />;

  return (
    <>
      <PageHeader
        title={teacher.name}
        subtitle={[teacher.department, teacher.subject].filter(Boolean).join(' · ')}
        actions={
          isAdmin && (
            <>
              <button type="button" className="btn btn--ghost" onClick={() => setEditing(true)}>
                <Pencil size={18} aria-hidden /> Edit
              </button>
              <button
                type="button"
                className="btn btn--danger-ghost"
                onClick={async () => {
                  const ok = await confirm({
                    title: `Delete ${teacher.name}?`,
                    message: 'Assigned courses and timetable entries may be affected.',
                    confirmLabel: 'Delete teacher',
                    danger: true,
                  });
                  if (!ok) return;
                  try {
                    await api.teachers.remove(id);
                    toast('Teacher deleted.');
                    navigate('/teachers');
                  } catch (err) {
                    toast(err.message || 'Could not delete.', 'error');
                  }
                }}
              >
                <Trash2 size={18} aria-hidden /> Delete
              </button>
            </>
          )
        }
      />
      <div className="dashboard-grid">
        <section className="panel" aria-label="Teacher details">
          <div className="panel__head">
            <h2>Details</h2>
            <Badge value={teacher.status} />
          </div>
          <DetailList
            items={[
              { label: 'Email', value: teacher.email },
              { label: 'Phone', value: teacher.phone },
              { label: 'Department', value: teacher.department },
              { label: 'Subject', value: teacher.subject },
              { label: 'Qualification', value: teacher.qualification },
            ]}
          />
        </section>
        <section className="panel" aria-label="Assigned courses">
          <div className="panel__head">
            <h2>Assigned courses</h2>
          </div>
          {courses.length ? (
            <ul className="record-list">
              {courses.map((course, i) => (
                <li key={idOf(course) || i}>
                  <span>
                    {idOf(course) ? (
                      <Link className="table__link" to={`/courses/${idOf(course)}`}>
                        {course.name || course.title}
                      </Link>
                    ) : (
                      <strong>{course.name || course.title}</strong>
                    )}
                    <small>{[course.code, course.classGroup].filter(Boolean).join(' · ')}</small>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No courses assigned" />
          )}
        </section>
        <section className="panel" aria-label="Assigned classes">
          <div className="panel__head">
            <h2>Assigned classes</h2>
          </div>
          {classes.length ? (
            <ul className="record-list">
              {classes.map((cls, i) => (
                <li key={idOf(cls) || i}>
                  <span>
                    <strong>{cls.name || cls.classGroup || cls.title}</strong>
                    <small>{[cls.program, cls.room].filter(Boolean).join(' · ')}</small>
                  </span>
                  {cls.studentCount !== undefined && <small>{cls.studentCount} students</small>}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No classes assigned" />
          )}
        </section>
        <section className="panel" aria-label="Timetable">
          <div className="panel__head">
            <h2>Timetable</h2>
            <Link to="/timetable">Open timetable</Link>
          </div>
          {timetable.length ? (
            <ul className="record-list">
              {timetable.map((entry, i) => (
                <li key={idOf(entry) || i}>
                  <span>
                    <strong>{entry.courseName || entry.course?.name || entry.title || 'Class'}</strong>
                    <small>
                      {[
                        dayName(entry.dayOfWeek ?? entry.day),
                        entry.startTime && `${entry.startTime}–${entry.endTime || ''}`,
                        entry.classGroup,
                        entry.room,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No timetable entries" />
          )}
        </section>
      </div>
      {editing && (
        <FormModal
          title={`Edit ${teacher.name}`}
          fields={TEACHER_FIELDS}
          initial={teacher}
          submitLabel="Save changes"
          onClose={() => setEditing(false)}
          onSubmit={async (values) => {
            await api.teachers.update(id, values);
            toast('Teacher updated.');
            reload();
          }}
        />
      )}
    </>
  );
}
