import { shortDay } from '../lib/format.js';

/** Lightweight CSS/SVG charts — no chart library needed. */

export function AttendanceBars({ overview }) {
  if (!overview?.length) return <p className="muted">No attendance recorded yet.</p>;
  return (
    <div className="bars" role="img" aria-label={`Attendance over the last ${overview.length} days`}>
      {overview.map((day) => (
        <div className="bars__col" key={day.date}>
          <span className="bars__value">{day.presentPercent}%</span>
          <div className="bars__track">
            <div className="bars__fill" style={{ height: `${Math.max(day.presentPercent, 4)}%` }} />
          </div>
          <span className="bars__label">{shortDay(day.date)}</span>
        </div>
      ))}
    </div>
  );
}

export function FeeDonut({ collected, outstanding }) {
  const total = collected + outstanding;
  const percent = total ? Math.round((collected / total) * 100) : 0;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="donut" role="img" aria-label={`${percent}% of invoiced fees collected`}>
      <svg viewBox="0 0 140 140" width="140" height="140" aria-hidden="true">
        <circle cx="70" cy="70" r={radius} className="donut__track" />
        <circle
          cx="70" cy="70" r={radius} className="donut__fill"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
          transform="rotate(-90 70 70)"
        />
      </svg>
      <div className="donut__center">
        <strong>{percent}%</strong>
        <span>collected</span>
      </div>
    </div>
  );
}

export function ProgramBars({ rows }) {
  if (!rows?.length) return <p className="muted">No active students yet.</p>;
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <ul className="program-bars">
      {rows.map((row) => (
        <li key={row.program}>
          <span className="program-bars__label">{row.program}</span>
          <span className="program-bars__track">
            <span className="program-bars__fill" style={{ width: `${(row.count / max) * 100}%` }} />
          </span>
          <span className="program-bars__count">{row.count}</span>
        </li>
      ))}
    </ul>
  );
}
