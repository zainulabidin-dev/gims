export function Loading({ label = 'Loading…' }) {
  return (
    <div className="state" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="state state--error" role="alert">
      <p className="state__title">Could not load this section</p>
      <p>{message}</p>
      {onRetry && <button type="button" className="btn btn--primary" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function EmptyState({ title, hint }) {
  return (
    <div className="state">
      <p className="state__title">{title}</p>
      {hint && <p>{hint}</p>}
    </div>
  );
}

export function StatusPill({ status, overdue }) {
  const label = overdue ? 'Overdue' : status.replace(/-/g, ' ');
  return <span className={`pill pill--${overdue ? 'overdue' : status}`}>{label}</span>;
}
