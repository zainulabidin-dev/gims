export default function StatCard({ label, value, hint, accent = false }) {
  return (
    <article className={`stat-card${accent ? ' stat-card--accent' : ''}`}>
      <p className="stat-card__label">{label}</p>
      <p className="stat-card__value">{value}</p>
      {hint && <p className="stat-card__hint">{hint}</p>}
    </article>
  );
}
