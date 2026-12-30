import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api, normalizeList } from '../services/api.js';
import { useAuth } from '../app/AuthContext.jsx';
import { useFeedback } from '../app/FeedbackContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { useListParams } from '../hooks/useListParams.js';
import { EmptyState, ErrorState, FormModal, PageHeader, Select, Skeleton } from '../components/ui.jsx';
import { DAYS, dayName, idOf } from '../lib/format.js';

function useOptions(loader, enabled = true) {
  const { data } = useResource(async () => (enabled ? normalizeList(await loader()).data : []), [enabled]);
  return data || [];
}

export default function TimetablePage() {
  const { user, isAdmin, isTeacher, isStudent } = useAuth();
  const { toast, confirm } = useFeedback();
  const list = useListParams({ defaultSort: 'dayOfWeek' });
  const [formState, setFormState] = useState(null);
  const classId = list.filter('classId');
  const teacherId = list.filter('teacherId');

  const classes = useOptions(() => api.classes.list({ pageSize: 100, sort: 'name' }), !isStudent);
  const teachers = useOptions(() => api.teachers.list({ pageSize: 100, sort: 'name' }), isAdmin);
  const courses = useOptions(() => api.courses.list({ pageSize: 100, sort: 'name' }), isAdmin);

  const { data, error, errorStatus, loading, reload } = useResource(
    async () =>
      normalizeList(
        await api.timetable.list({
          classId: classId || undefined,
          teacherId: teacherId || (isTeacher ? user?.teacherId : undefined),
          studentId: isStudent ? user?.studentId : undefined,
          pageSize: 100,
          sort: 'startTime',
          order: 'asc',
        }),
      ),
    [classId, teacherId, isTeacher, isStudent, user?.teacherId, user?.studentId],
  );

  const byDay = useMemo(() => {
    const grouped = Object.fromEntries(DAYS.map((day) => [day, []]));
    (data?.data || []).forEach((entry) => {
      const day = dayName(entry.dayOfWeek ?? entry.day);
      if (!grouped[day]) grouped[day] = [];
      grouped[day].push(entry);
    });
    Object.values(grouped).forEach((entries) =>
      entries.sort((a, b) => String(a.startTime || '').localeCompare(String(b.startTime || ''))),
    );
    return grouped;
  }, [data]);

  const visibleDays = DAYS.filter((day) => day !== 'Sunday' || byDay[day]?.length);
  const total = data?.data.length || 0;

  const fields = [
    {
      name: 'dayOfWeek',
      label: 'Day',
      type: 'select',
      required: true,
      options: DAYS.slice(0, 6).map((day) => ({ value: day, label: day })),
    },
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
      required: true,
      options: classes.map((c) => ({ value: idOf(c), label: c.name || c.classGroup })),
      placeholder: classes.length ? 'Select class' : 'No classes available',
    },
    {
      name: 'teacherId',
      label: 'Teacher',
      type: 'select',
      options: teachers.map((t) => ({ value: idOf(t), label: t.name })),
      placeholder: teachers.length ? 'Select teacher' : 'No teachers available',
    },
    { name: 'startTime', label: 'Starts', type: 'time', required: true },
    {
      name: 'endTime',
      label: 'Ends',
      type: 'time',
      required: true,
      validate: (value, values) =>
        values.startTime && value <= values.startTime ? 'End time must be after the start time.' : null,
    },
    { name: 'room', label: 'Room' },
  ];

  async function handleDelete(entry) {
    const ok = await confirm({
      title: 'Delete this timetable entry?',
      message: `${entry.courseName || 'Class'} on ${dayName(entry.dayOfWeek ?? entry.day)} at ${entry.startTime || ''} will be removed.`,
      confirmLabel: 'Delete entry',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.timetable.remove(idOf(entry));
      toast('Timetable entry deleted.');
      reload();
    } catch (err) {
      toast(err.message || 'Could not delete the entry.', 'error');
    }
  }

  return (
    <>
      <PageHeader
        title="Timetable"
        subtitle={
          isStudent
            ? 'Your weekly class schedule.'
            : isTeacher
              ? 'Your teaching week. Filter by class to see a full class schedule.'
              : 'Weekly schedule by class and teacher. Clashes are rejected when saving.'
        }
        actions={
          isAdmin && (
            <button type="button" className="btn btn--primary" onClick={() => setFormState({ mode: 'create' })}>
              <Plus size={18} aria-hidden /> Add entry
            </button>
          )
        }
      />
      {!isStudent && (
        <div className="toolbar">
          {classes.length > 0 && (
            <Select
              label="Class"
              value={classId}
              onChange={(v) => list.setFilter('classId', v)}
              allLabel="All classes"
              options={classes.map((c) => ({ value: idOf(c), label: c.name || c.classGroup }))}
            />
          )}
          {isAdmin && teachers.length > 0 && (
            <Select
              label="Teacher"
              value={teacherId}
              onChange={(v) => list.setFilter('teacherId', v)}
              allLabel="All teachers"
              options={teachers.map((t) => ({ value: idOf(t), label: t.name }))}
            />
          )}
        </div>
      )}
      {loading && <Skeleton rows={8} label="Loading timetable" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && total === 0 && (
        <EmptyState title="No timetable entries" message="Nothing is scheduled for this selection yet." />
      )}
      {!loading && !error && total > 0 && (
        <div className="timetable-grid">
          {visibleDays.map((day) => (
            <section key={day} className="timetable-day" aria-label={day}>
              <h2>{day}</h2>
              {byDay[day]?.length ? (
                byDay[day].map((entry) => (
                  <article key={idOf(entry)} className="timetable-entry">
                    <p className="timetable-entry__time">
                      {entry.startTime}
                      {entry.endTime ? `–${entry.endTime}` : ''}
                    </p>
                    <h3>{entry.courseName || entry.course?.name || entry.title || 'Class'}</h3>
                    <p>
                      {[entry.classGroup || entry.className, entry.teacherName, entry.room && `Room ${entry.room}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {isAdmin && (
                      <div className="timetable-entry__actions">
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Edit ${entry.courseName || 'entry'} on ${day}`}
                          onClick={() =>
                            setFormState({
                              mode: 'edit',
                              record: { ...entry, dayOfWeek: dayName(entry.dayOfWeek ?? entry.day) },
                            })
                          }
                        >
                          <Pencil size={16} aria-hidden />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn--danger"
                          aria-label={`Delete ${entry.courseName || 'entry'} on ${day}`}
                          onClick={() => handleDelete(entry)}
                        >
                          <Trash2 size={16} aria-hidden />
                        </button>
                      </div>
                    )}
                  </article>
                ))
              ) : (
                <p className="timetable-day__empty">No classes</p>
              )}
            </section>
          ))}
        </div>
      )}
      {formState && (
        <FormModal
          title={formState.mode === 'create' ? 'Add timetable entry' : 'Edit timetable entry'}
          fields={fields}
          initial={formState.record || {}}
          submitLabel={formState.mode === 'create' ? 'Add entry' : 'Save changes'}
          onClose={() => setFormState(null)}
          onSubmit={async (values) => {
            // A clash (teacher, room or class double-booked) comes back as a
            // server error and is shown at the top of this form.
            if (formState.mode === 'create') await api.timetable.create(values);
            else await api.timetable.update(idOf(formState.record), values);
            toast(formState.mode === 'create' ? 'Timetable entry added.' : 'Timetable entry updated.');
            reload();
          }}
        />
      )}
    </>
  );
}
