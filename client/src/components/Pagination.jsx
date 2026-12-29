/**
 * Previous/Next pagination for list views. `pagination` is the envelope
 * returned by the API when page/pageSize are supplied:
 * { page, pageSize, total, totalPages, hasPrev, hasNext }.
 */
export default function Pagination({ pagination, onPage, label = 'List' }) {
  if (!pagination || pagination.total === 0) return null;
  const { page, totalPages, total, hasPrev, hasNext } = pagination;
  return (
    <nav className="pagination" aria-label={`${label} pagination`}>
      <p className="pagination__summary" role="status" aria-live="polite">
        Page {page} of {totalPages} · {total} {total === 1 ? 'record' : 'records'}
      </p>
      <div className="pagination__controls">
        <button
          type="button" className="btn btn--ghost btn--small"
          disabled={!hasPrev} onClick={() => onPage(page - 1)}
          aria-label={`Previous page of ${label.toLowerCase()}`}
        >
          ← Previous
        </button>
        <button
          type="button" className="btn btn--ghost btn--small"
          disabled={!hasNext} onClick={() => onPage(page + 1)}
          aria-label={`Next page of ${label.toLowerCase()}`}
        >
          Next →
        </button>
      </div>
    </nav>
  );
}
