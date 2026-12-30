import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, CalendarDays, GraduationCap, LayoutGrid, Receipt, Search, UserRound, Users } from 'lucide-react';
import { api } from '../services/api.js';
import { useDebounced } from '../hooks/useResource.js';
import { idOf, titleCase } from '../lib/format.js';

const TYPE_META = {
  student: { icon: GraduationCap, route: (id) => `/students/${id}`, label: 'Student' },
  students: { icon: GraduationCap, route: (id) => `/students/${id}`, label: 'Student' },
  teacher: { icon: UserRound, route: (id) => `/teachers/${id}`, label: 'Teacher' },
  teachers: { icon: UserRound, route: (id) => `/teachers/${id}`, label: 'Teacher' },
  course: { icon: BookOpen, route: (id) => `/courses/${id}`, label: 'Course' },
  courses: { icon: BookOpen, route: (id) => `/courses/${id}`, label: 'Course' },
  class: { icon: Users, route: () => '/classes', label: 'Class' },
  classes: { icon: Users, route: () => '/classes', label: 'Class' },
  feeInvoice: { icon: Receipt, route: (id) => `/fees/${id}`, label: 'Fee invoice' },
  'fee-invoice': { icon: Receipt, route: (id) => `/fees/${id}`, label: 'Fee invoice' },
  feeInvoices: { icon: Receipt, route: (id) => `/fees/${id}`, label: 'Fee invoice' },
  invoice: { icon: Receipt, route: (id) => `/fees/${id}`, label: 'Fee invoice' },
  invoices: { icon: Receipt, route: (id) => `/fees/${id}`, label: 'Fee invoice' },
  timetable: { icon: CalendarDays, route: () => '/timetable', label: 'Timetable' },
};

function normalizeResults(payload) {
  const items = [];
  const push = (type, record) => {
    if (!record || typeof record !== 'object') return;
    const kind = record.type || type;
    const meta = TYPE_META[kind] || { icon: LayoutGrid, route: () => '/dashboard', label: titleCase(kind || 'Result') };
    items.push({
      key: `${kind}-${idOf(record) || record.title || record.name}`,
      typeLabel: meta.label,
      icon: meta.icon,
      title: record.title || record.name || record.studentName || record.code || 'Untitled record',
      subtitle:
        record.subtitle ||
        record.description ||
        [record.rollNumber, record.email, record.classGroup, record.program, record.status].filter(Boolean).join(' · '),
      href: record.href || record.path || meta.route(idOf(record)),
    });
  };
  const list = payload?.results || payload?.data || payload?.items;
  if (Array.isArray(list)) list.forEach((record) => push(record.type, record));
  else if (payload && typeof payload === 'object') {
    Object.entries(payload).forEach(([type, records]) => {
      if (Array.isArray(records)) records.forEach((record) => push(type, record));
    });
  }
  return items.slice(0, 30);
}

export default function SearchPalette({ open, onClose }) {
  const [term, setTerm] = useState('');
  const [rawResults, setResults] = useState([]);
  const results = term.trim().length < 2 ? [] : rawResults;
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const debounced = useDebounced(term, 250);
  const navigate = useNavigate();
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 30);
  }, [open]);

  useEffect(() => {
    if (!open || debounced.trim().length < 2) return undefined;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch lifecycle state
    setLoading(true);
    setError('');
    api
      .search(debounced.trim())
      .then((payload) => {
        if (!cancelled) {
          setResults(normalizeResults(payload));
          setActive(0);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Search failed.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debounced, open]);

  if (!open) return null;

  const choose = (item) => {
    if (!item) return;
    onClose();
    navigate(item.href);
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') onClose();
    else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(results[active]);
    }
  };

  return (
    <div
      className="modal-backdrop modal-backdrop--top"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search GIMS">
        <label className="palette__input">
          <Search size={20} aria-hidden />
          <span className="visually-hidden">Search students, teachers, courses and fee records</span>
          <input
            ref={inputRef}
            type="search"
            value={term}
            placeholder="Search name, roll number, course, invoice…"
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={onKeyDown}
            aria-expanded={results.length > 0}
            aria-controls="palette-results"
            aria-activedescendant={results[active] ? `palette-option-${active}` : undefined}
            role="combobox"
            aria-autocomplete="list"
          />
          <kbd>Esc</kbd>
        </label>
        <div id="palette-results" className="palette__results" role="listbox" aria-label="Search results">
          {loading && (
            <p className="palette__hint" role="status">
              Searching…
            </p>
          )}
          {error && (
            <p className="palette__hint palette__hint--error" role="alert">
              {error}
            </p>
          )}
          {!loading && !error && term.trim().length < 2 && (
            <p className="palette__hint">Type at least 2 characters. Use arrow keys and Enter to open a record.</p>
          )}
          {!loading && !error && term.trim().length >= 2 && results.length === 0 && (
            <p className="palette__hint">No matching records you can access.</p>
          )}
          {results.map((item, index) => (
            <button
              key={item.key}
              id={`palette-option-${index}`}
              type="button"
              role="option"
              aria-selected={index === active}
              className={`palette__item ${index === active ? 'is-active' : ''}`}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(item)}
            >
              <item.icon size={20} aria-hidden />
              <span className="palette__item-text">
                <strong>{item.title}</strong>
                {item.subtitle && <small>{item.subtitle}</small>}
              </span>
              <span className="palette__type">{item.typeLabel}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
