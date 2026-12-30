import { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { api, normalizeList } from '../services/api.js';
import { useAuth } from '../app/AuthContext.jsx';
import { useFeedback } from '../app/FeedbackContext.jsx';
import { useDebounced, useResource } from '../hooks/useResource.js';
import { useListParams } from '../hooks/useListParams.js';
import {
  Badge,
  DownloadLink,
  EmptyState,
  ErrorState,
  FormModal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  Skeleton,
} from '../components/ui.jsx';
import { formatDate, idOf, percent, titleCase, todayISO } from '../lib/format.js';

function useOptions(loader, enabled = true) {
  const { data } = useResource(async () => (enabled ? normalizeList(await loader()).data : []), [enabled]);
  return data || [];
}

function StudentResults() {
  const { user } = useAuth();
  const { data, error, errorStatus, loading, reload } = useResource(
    async () => normalizeList(await api.results({ studentId: user?.studentId, pageSize: 100 })),
    [user?.studentId],
  );
  return (
    <>
      <PageHeader
        title="My results"
        subtitle="Published results only. Grades and percentages are calculated by the college."
        actions={
          user?.studentId && (
            <DownloadLink href={api.downloadUrl(`/api/reports/students/${user.studentId}/result-card.pdf`)}>
              Result card PDF
            </DownloadLink>
          )
        }
      />
      {loading && <Skeleton rows={6} label="Loading your results" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && data?.data.length === 0 && (
        <EmptyState
          title="No published results yet"
          message="Results will appear here once your teachers publish them."
        />
      )}
      {!loading && !error && data?.data.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Assessment</th>
                <th>Course</th>
                <th>Marks</th>
                <th>Percentage</th>
                <th>Grade</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {data.data.map((result, i) => (
                <tr key={idOf(result) || i}>
                  <td data-label="Assessment">
                    <strong>{result.assessmentTitle || result.title || 'Assessment'}</strong>
                    {result.assessmentDate && <small className="table__sub">{formatDate(result.assessmentDate)}</small>}
                  </td>
                  <td data-label="Course">{result.courseName || '—'}</td>
                  <td data-label="Marks" className="num">
                    {result.marksObtained ?? '—'}
                    {result.totalMarks ? ` / ${result.totalMarks}` : ''}
                  </td>
                  <td data-label="Percentage" className="num">
                    {percent(result.percentage)}
                  </td>
                  <td data-label="Grade">{result.grade || '—'}</td>
                  <td data-label="Result">
                    <Badge
                      value={
                        (result.passed ?? result.pass) === undefined
                          ? result.status
                          : (result.passed ?? result.pass)
                            ? 'pass'
                            : 'fail'
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function MarksEntry({ assessment, onSaved }) {
  const { toast } = useFeedback();
  const [marks, setMarks] = useState({});
  const [saving, setSaving] = useState(false);
  const totalMarks = Number(assessment.totalMarks) || 100;

  const { data, error, errorStatus, loading, reload } = useResource(async () => {
    const payload = await api.results({ assessmentId: idOf(assessment), pageSize: 100 });
    let rows = normalizeList(payload).data;
    if (!rows.length) {
      // No marks entered yet: start from the course enrolment roster so
      // every entered mark belongs to an enrolled student.
      const course = await api.courses.get(assessment.courseId).catch(() => null);
      const enrolled = (course?.enrolments || []).filter((e) => e.status === 'active');
      if (enrolled.length) {
        rows = enrolled.map((entry) => ({
          studentId: entry.studentId,
          studentName: entry.studentName,
          rollNumber: entry.rollNumber,
          marksObtained: '',
        }));
      } else {
        const roster = normalizeList(
          await api.students.list({
            pageSize: 100,
            sort: 'name',
            classId: assessment.classId || undefined,
          }),
        ).data;
        rows = roster.map((student) => ({
          studentId: idOf(student),
          studentName: student.name,
          rollNumber: student.rollNumber,
          marksObtained: '',
        }));
      }
    }
    return rows;
  }, [assessment.id, assessment.courseId, assessment.classId]);

  const rows = useMemo(() => data || [], [data]);

  useEffect(() => {
    // Preserve marks already typed if the roster reloads underneath.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync editable marks from server rows
    setMarks((previous) =>
      Object.fromEntries(
        rows.map((row) => {
          const key = row.studentId || row.student?.id || idOf(row);
          return [key, previous[key] !== undefined && previous[key] !== '' ? previous[key] : (row.marksObtained ?? '')];
        }),
      ),
    );
  }, [rows]);

  const invalid = rows.some((row) => {
    const value = marks[row.studentId || row.student?.id || idOf(row)];
    return value !== '' && value !== undefined && (Number(value) < 0 || Number(value) > totalMarks);
  });

  async function handleSave() {
    const entries = rows
      .map((row) => ({
        studentId: row.studentId || row.student?.id || idOf(row),
        marksObtained: marks[row.studentId || row.student?.id || idOf(row)],
      }))
      .filter((entry) => entry.marksObtained !== '' && entry.marksObtained !== undefined)
      .map((entry) => ({ ...entry, marksObtained: Number(entry.marksObtained) }));
    if (!entries.length) {
      toast('Enter at least one mark before saving.', 'info');
      return;
    }
    setSaving(true);
    try {
      await api.saveResultsBulk({ assessmentId: idOf(assessment), results: entries });
      toast(`Marks saved for ${entries.length} student${entries.length === 1 ? '' : 's'}.`);
      reload();
      onSaved?.();
    } catch (err) {
      toast(err.message || 'Could not save marks.', 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Skeleton rows={6} label="Loading marks" />;
  if (error) return <ErrorState message={error} status={errorStatus} onRetry={reload} />;
  if (!rows.length) return <EmptyState title="No students to mark" message="Enrol students in this course first." />;

  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Roll number</th>
              <th>Marks (of {totalMarks})</th>
              <th>Percentage</th>
              <th>Grade</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const studentId = row.studentId || row.student?.id || idOf(row);
              const value = marks[studentId] ?? '';
              const outOfRange = value !== '' && (Number(value) < 0 || Number(value) > totalMarks);
              return (
                <tr key={studentId}>
                  <td data-label="Student">
                    <strong>{row.studentName || row.student?.name || row.name || 'Student'}</strong>
                  </td>
                  <td data-label="Roll number" className="num">
                    {row.rollNumber || row.student?.rollNumber || '—'}
                  </td>
                  <td data-label={`Marks (of ${totalMarks})`}>
                    <label className="visually-hidden" htmlFor={`marks-${studentId}`}>
                      Marks for {row.studentName || 'student'}
                    </label>
                    <input
                      id={`marks-${studentId}`}
                      className={`marks-input ${outOfRange ? 'is-invalid' : ''}`}
                      type="number"
                      min="0"
                      max={totalMarks}
                      step="0.5"
                      inputMode="decimal"
                      value={value}
                      aria-invalid={outOfRange}
                      onChange={(e) => setMarks((m) => ({ ...m, [studentId]: e.target.value }))}
                    />
                    {outOfRange && <small className="field__error">Must be 0–{totalMarks}</small>}
                  </td>
                  <td data-label="Percentage" className="num">
                    {percent(row.percentage)}
                  </td>
                  <td data-label="Grade">{row.grade || '—'}</td>
                  <td data-label="Result">
                    {(row.passed ?? row.pass) === undefined ? (
                      '—'
                    ) : (
                      <Badge value={(row.passed ?? row.pass) ? 'pass' : 'fail'} />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="page-actions">
        <button type="button" className="btn btn--primary" onClick={handleSave} disabled={saving || invalid}>
          <Save size={18} aria-hidden /> {saving ? 'Saving…' : 'Save marks'}
        </button>
        {invalid && <span className="field__error">Fix marks outside 0–{totalMarks} before saving.</span>}
      </div>
    </>
  );
}

function StaffResults() {
  const { isAdmin } = useAuth();
  const { toast, confirm } = useFeedback();
  const list = useListParams({ defaultSort: 'assessmentDate', defaultOrder: 'desc' });
  const [formState, setFormState] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const status = list.filter('status');
  const debouncedQ = useDebounced(list.q);
  const courses = useOptions(() => api.courses.list({ pageSize: 100, sort: 'name' }));
  const classes = useOptions(() => api.classes.list({ pageSize: 100, sort: 'name' }));

  const { data, error, errorStatus, loading, reload } = useResource(
    async () => normalizeList(await api.assessments.list(list.apiParams({ q: debouncedQ, status }))),
    [status, debouncedQ, list.page, list.sort, list.order],
  );

  const selected = (data?.data || []).find((a) => idOf(a) === selectedId) || null;

  const fields = [
    { name: 'title', label: 'Assessment title', required: true, placeholder: 'e.g. Midterm examination' },
    {
      name: 'courseId',
      label: 'Course',
      type: 'select',
      required: true,
      options: courses.map((c) => ({ value: idOf(c), label: `${c.name}${c.code ? ` (${c.code})` : ''}` })),
      placeholder: courses.length ? 'Select course' : 'No courses available',
    },
    {
      name: 'classId',
      label: 'Class',
      type: 'select',
      options: classes.map((c) => ({ value: idOf(c), label: c.name || c.classGroup })),
      placeholder: classes.length ? 'Select class' : 'No classes available',
    },
    {
      name: 'type',
      label: 'Type',
      type: 'select',
      defaultValue: 'quiz',
      options: ['quiz', 'assignment', 'midterm', 'final', 'project', 'other'].map((value) => ({
        value,
        label: titleCase(value),
      })),
    },
    { name: 'totalMarks', label: 'Total marks', type: 'number', min: 1, max: 1000, required: true, defaultValue: 100 },
    {
      name: 'passingMarks',
      label: 'Passing marks',
      type: 'number',
      min: 0,
      max: 1000,
      validate: (value, values) =>
        Number(value) > Number(values.totalMarks || 0) ? 'Passing marks cannot be more than total marks.' : null,
    },
    { name: 'assessmentDate', label: 'Date', type: 'date', defaultValue: todayISO() },
  ];

  async function togglePublish(assessment) {
    const published = assessment.published || assessment.status === 'published';
    try {
      if (published) await api.unpublishAssessment(idOf(assessment));
      else await api.publishAssessment(idOf(assessment));
      toast(published ? 'Results unpublished — students can no longer see them.' : 'Results published for students.');
      reload();
    } catch (err) {
      toast(err.message || 'Could not change publish state.', 'error');
    }
  }

  async function handleDelete(assessment) {
    const ok = await confirm({
      title: `Delete “${assessment.title}”?`,
      message: 'Entered marks for this assessment will be removed.',
      confirmLabel: 'Delete assessment',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.assessments.remove(idOf(assessment));
      toast('Assessment deleted.');
      if (selectedId === idOf(assessment)) setSelectedId('');
      reload();
    } catch (err) {
      toast(err.message || 'Could not delete the assessment.', 'error');
    }
  }

  return (
    <>
      <PageHeader
        title="Results"
        subtitle="Create assessments, enter marks, then publish when ready."
        actions={
          <button type="button" className="btn btn--primary" onClick={() => setFormState({ mode: 'create' })}>
            <Plus size={18} aria-hidden /> New assessment
          </button>
        }
      />
      <div className="toolbar">
        <SearchInput label="Search assessments" placeholder="Assessment title…" value={list.q} onChange={list.setQ} />
        <Select
          label="Status"
          value={status}
          onChange={(v) => list.setFilter('status', v)}
          allLabel="All statuses"
          options={[
            { value: 'draft', label: 'Draft' },
            { value: 'published', label: 'Published' },
          ]}
        />
      </div>
      {loading && <Skeleton rows={6} label="Loading assessments" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && data?.data.length === 0 && (
        <EmptyState title="No assessments yet" message="Create the first assessment to start entering marks." />
      )}
      {!loading && !error && data?.data.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Assessment</th>
                  <th>Course</th>
                  <th>Date</th>
                  <th>Total marks</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data.data.map((assessment) => {
                  const published = assessment.published || assessment.status === 'published';
                  return (
                    <tr key={idOf(assessment)} className={selectedId === idOf(assessment) ? 'is-selected' : ''}>
                      <td data-label="Assessment">
                        <button
                          type="button"
                          className="table__link table__link--button"
                          onClick={() => setSelectedId(idOf(assessment))}
                        >
                          {assessment.title}
                        </button>
                        <small className="table__sub">
                          {[titleCase(assessment.type || ''), assessment.classGroup].filter(Boolean).join(' · ')}
                        </small>
                      </td>
                      <td data-label="Course">{assessment.courseName || '—'}</td>
                      <td data-label="Date">{formatDate(assessment.assessmentDate || assessment.date)}</td>
                      <td data-label="Total marks" className="num">
                        {assessment.totalMarks ?? '—'}
                      </td>
                      <td data-label="Status">
                        <Badge value={published ? 'published' : 'draft'} />
                      </td>
                      <td className="table__actions">
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() => togglePublish(assessment)}
                        >
                          {published ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                          {published ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Edit ${assessment.title}`}
                          onClick={() => setFormState({ mode: 'edit', record: assessment })}
                        >
                          <Pencil size={18} aria-hidden />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            aria-label={`Delete ${assessment.title}`}
                            onClick={() => handleDelete(assessment)}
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
          <Pagination pagination={data.pagination} onPage={list.setPage} />
        </>
      )}
      {selected && (
        <section className="panel" aria-labelledby="marks-heading">
          <div className="panel__head">
            <h2 id="marks-heading">Marks — {selected.title}</h2>
            <Badge value={selected.published || selected.status === 'published' ? 'published' : 'draft'} />
          </div>
          <MarksEntry key={idOf(selected)} assessment={selected} onSaved={reload} />
        </section>
      )}
      {formState && (
        <FormModal
          title={formState.mode === 'create' ? 'New assessment' : `Edit ${formState.record.title}`}
          fields={fields}
          initial={
            formState.record
              ? {
                  ...formState.record,
                  assessmentDate: (formState.record.assessmentDate || formState.record.date)?.slice(0, 10),
                }
              : {}
          }
          submitLabel={formState.mode === 'create' ? 'Create assessment' : 'Save changes'}
          onClose={() => setFormState(null)}
          onSubmit={async (values) => {
            if (formState.mode === 'create') await api.assessments.create(values);
            else await api.assessments.update(idOf(formState.record), values);
            toast(formState.mode === 'create' ? 'Assessment created as draft.' : 'Assessment updated.');
            reload();
          }}
        />
      )}
    </>
  );
}

export default function ResultsPage() {
  const { isStudent } = useAuth();
  return isStudent ? <StudentResults /> : <StaffResults />;
}
