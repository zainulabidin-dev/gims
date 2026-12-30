import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, ChevronRight, Download, Inbox, Lock, RotateCcw, Search, X } from 'lucide-react';
import { titleCase } from '../lib/format.js';

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-header">
      <div className="page-header__text">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </div>
  );
}

export function Skeleton({ rows = 5, label = 'Loading' }) {
  return (
    <div className="skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton__row" style={{ width: `${92 - i * 7}%` }} />
      ))}
      <span className="visually-hidden">{label}…</span>
    </div>
  );
}

export function ErrorState({ message, status, onRetry }) {
  const forbidden = status === 403;
  return (
    <div className="state state--error" role="alert">
      {forbidden ? <Lock size={28} aria-hidden /> : <AlertTriangle size={28} aria-hidden />}
      <h2>{forbidden ? 'Not available for your role' : 'Something went wrong'}</h2>
      <p>
        {forbidden
          ? 'Your account does not have access to this information. If you believe this is a mistake, ask the college office.'
          : message}
      </p>
      {onRetry && !forbidden && (
        <button type="button" className="btn btn--ghost" onClick={onRetry}>
          <RotateCcw size={16} aria-hidden /> Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title = 'Nothing here yet', message, action }) {
  return (
    <div className="state">
      <Inbox size={28} aria-hidden />
      <h2>{title}</h2>
      {message && <p>{message}</p>}
      {action}
    </div>
  );
}

const BADGE_TONES = {
  active: 'green',
  paid: 'green',
  present: 'green',
  published: 'green',
  pass: 'green',
  passed: 'green',
  partial: 'amber',
  late: 'amber',
  pending: 'amber',
  draft: 'amber',
  overdue: 'red',
  absent: 'red',
  unpaid: 'red',
  fail: 'red',
  failed: 'red',
  inactive: 'grey',
  graduated: 'grey',
  withdrawn: 'grey',
  suspended: 'red',
  admin: 'purple',
  teacher: 'amber',
  student: 'green',
};

export function Badge({ value, tone }) {
  if (value === null || value === undefined || value === '') return null;
  const key = String(value).toLowerCase();
  return <span className={`badge badge--${tone || BADGE_TONES[key] || 'grey'}`}>{titleCase(value)}</span>;
}

export function Pagination({ pagination, onPage }) {
  if (!pagination || pagination.totalPages <= 1) {
    return pagination?.total ? (
      <p className="pagination__info">
        {pagination.total} record{pagination.total === 1 ? '' : 's'}
      </p>
    ) : null;
  }
  const { page, totalPages, total } = pagination;
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="pagination__info">
        {total} records · page {page} of {totalPages}
      </span>
      <div className="pagination__buttons">
        <button
          type="button"
          className="btn btn--ghost btn--small"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft size={16} aria-hidden /> Previous
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--small"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          Next <ChevronRight size={16} aria-hidden />
        </button>
      </div>
    </nav>
  );
}

export function SearchInput({ value, onChange, label, placeholder }) {
  return (
    <label className="search-input">
      <span className="visually-hidden">{label}</span>
      <Search size={18} aria-hidden />
      <input type="search" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onChange('')}>
          <X size={16} aria-hidden />
        </button>
      )}
    </label>
  );
}

export function Select({ label, value, onChange, options, allLabel }) {
  return (
    <label className="field field--inline">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {allLabel !== undefined && <option value="">{allLabel}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function SortSelect({ value, onChange, options }) {
  return (
    <label className="field field--inline">
      <span>Sort</span>
      <select
        value={`${value.sort}:${value.order}`}
        onChange={(e) => {
          const [sort, order] = e.target.value.split(':');
          onChange({ sort, order });
        }}
      >
        {options.map((option) => (
          <option key={`${option.sort}:${option.order}`} value={`${option.sort}:${option.order}`}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function DownloadLink({ href, children, className = 'btn btn--ghost btn--small' }) {
  const disabled = !href || href === '#';
  return (
    <a
      className={className}
      href={disabled ? undefined : href}
      download={!disabled}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : undefined}
      onClick={disabled ? (e) => e.preventDefault() : undefined}
    >
      <Download size={16} aria-hidden /> {children}
    </a>
  );
}

export function Modal({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const focusable = ref.current.querySelectorAll(
          'button:not(:disabled), input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])',
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    ref.current?.querySelector('input, select, textarea, button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        className={`modal ${wide ? 'modal--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal__head">
          <h2 className="modal__title">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close dialog" onClick={onClose}>
            <X size={20} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateFields(fields, values) {
  const errors = {};
  for (const field of fields) {
    const raw = values[field.name];
    const empty = raw === '' || raw === null || raw === undefined;
    if (field.required && empty) {
      errors[field.name] = `${field.label} is required.`;
      continue;
    }
    if (empty) continue;
    if (field.type === 'email' && !EMAIL_RE.test(String(raw).trim()))
      errors[field.name] = 'Enter a valid email address.';
    if (field.type === 'tel' && !/^[+()\-.\s\d]{7,20}$/.test(String(raw).trim()))
      errors[field.name] = 'Enter a valid phone number.';
    if (field.type === 'number') {
      const n = Number(raw);
      if (!Number.isFinite(n)) errors[field.name] = `${field.label} must be a number.`;
      else if (field.min !== undefined && n < field.min)
        errors[field.name] = `${field.label} must be at least ${field.min}.`;
      else if (field.max !== undefined && n > field.max)
        errors[field.name] = `${field.label} must be at most ${field.max}.`;
    }
    if (field.minLength && String(raw).length < field.minLength) {
      errors[field.name] = `${field.label} must be at least ${field.minLength} characters.`;
    }
    if (!errors[field.name] && field.validate) {
      const message = field.validate(raw, values);
      if (message) errors[field.name] = message;
    }
  }
  return errors;
}

/**
 * Generic create/edit form. fields: [{name,label,type,required,options,
 * min,max,step,minLength,placeholder,help,validate,full}]
 * onSubmit receives cleaned values (numbers converted, blanks omitted).
 */
export function FormModal({ title, fields, initial = {}, submitLabel = 'Save', onSubmit, onClose }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? f.defaultValue ?? ''])),
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const found = validateFields(fields, values);
    setErrors(found);
    if (Object.keys(found).length) return;
    const cleaned = {};
    for (const field of fields) {
      const raw = values[field.name];
      if (raw === '' || raw === null || raw === undefined) continue;
      cleaned[field.name] = field.type === 'number' ? Number(raw) : typeof raw === 'string' ? raw.trim() : raw;
    }
    setSaving(true);
    setFormError('');
    try {
      await onSubmit(cleaned);
      onClose();
    } catch (err) {
      setFormError(err.message || 'Could not save. Please check the form and try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose} wide={fields.length > 6}>
      <form onSubmit={handleSubmit} noValidate>
        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
        <div className="form-grid">
          {fields.map((field) => (
            <label key={field.name} className={`field ${field.full ? 'field--full' : ''}`}>
              <span>
                {field.label}
                {field.required && <span aria-hidden> *</span>}
              </span>
              {field.type === 'select' ? (
                <select
                  value={values[field.name]}
                  required={field.required}
                  aria-invalid={Boolean(errors[field.name])}
                  onChange={(e) => setValues((v) => ({ ...v, [field.name]: e.target.value }))}
                >
                  <option value="">{field.placeholder || `Select ${field.label.toLowerCase()}`}</option>
                  {(field.options || []).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : field.type === 'textarea' ? (
                <textarea
                  rows={3}
                  value={values[field.name]}
                  placeholder={field.placeholder}
                  aria-invalid={Boolean(errors[field.name])}
                  onChange={(e) => setValues((v) => ({ ...v, [field.name]: e.target.value }))}
                />
              ) : (
                <input
                  type={field.type || 'text'}
                  value={values[field.name]}
                  placeholder={field.placeholder}
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  autoComplete={field.autoComplete}
                  aria-invalid={Boolean(errors[field.name])}
                  onChange={(e) => setValues((v) => ({ ...v, [field.name]: e.target.value }))}
                />
              )}
              {field.help && !errors[field.name] && <small className="field__help">{field.help}</small>}
              {errors[field.name] && (
                <small className="field__error" role="alert">
                  {errors[field.name]}
                </small>
              )}
            </label>
          ))}
        </div>
        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function StatCard({ icon: Icon, label, value, hint, to }) {
  const content = (
    <>
      <span className="stat-card__icon">{Icon && <Icon size={20} aria-hidden />}</span>
      <span className="stat-card__value">{value}</span>
      <span className="stat-card__label">{label}</span>
      {hint && <span className="stat-card__hint">{hint}</span>}
    </>
  );
  return to ? (
    <Link className="stat-card" to={to}>
      {content}
    </Link>
  ) : (
    <div className="stat-card">{content}</div>
  );
}

export function DetailList({ items }) {
  return (
    <dl className="detail-list">
      {items
        .filter((item) => item.value !== undefined && item.value !== null && item.value !== '')
        .map((item) => (
          <div key={item.label}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
    </dl>
  );
}
