import { useState } from 'react';

/**
 * Modal create/edit form driven by a field schema:
 * { name, label, type?: text|email|number|date|select, options?, required?, min?, max? }
 * Client-side checks mirror the server validation; server errors surface inline.
 */
export default function EntityForm({ title, fields, initial = {}, submitLabel = 'Save', onSubmit, onClose }) {
  const [values, setValues] = useState(() => {
    const start = {};
    for (const field of fields) start[field.name] = initial[field.name] ?? field.default ?? '';
    return start;
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (name, value) => setValues((prev) => ({ ...prev, [name]: value }));

  async function handleSubmit(event) {
    event.preventDefault();
    for (const field of fields) {
      const value = String(values[field.name] ?? '').trim();
      if (field.required !== false && !value) {
        setError(`${field.label} is required.`);
        return;
      }
      if (field.type === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        setError('Enter a valid email address.');
        return;
      }
    }
    setSaving(true);
    setError('');
    try {
      const payload = { ...values };
      for (const field of fields) {
        if (field.type === 'number') payload[field.name] = Number(payload[field.name]);
      }
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal" role="dialog" aria-modal="true" aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal__head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close form">✕</button>
        </div>
        <form onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            {fields.map((field) => (
              <label key={field.name} className={field.wide ? 'form-field form-field--wide' : 'form-field'}>
                <span>{field.label}{field.required !== false ? ' *' : ''}</span>
                {field.type === 'select' ? (
                  <select
                    value={values[field.name]} required={field.required !== false}
                    onChange={(event) => set(field.name, event.target.value)}
                  >
                    <option value="">Select…</option>
                    {field.options.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={field.type || 'text'} value={values[field.name]}
                    min={field.min} max={field.max} placeholder={field.placeholder || ''}
                    onChange={(event) => set(field.name, event.target.value)}
                  />
                )}
              </label>
            ))}
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Saving…' : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
