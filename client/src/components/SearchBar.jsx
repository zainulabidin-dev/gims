export default function SearchBar({ value, onChange, placeholder, filter, onFilter, filterLabel, options }) {
  return (
    <div className="toolbar">
      <label className="search">
        <span className="sr-only">{placeholder}</span>
        <input
          type="search" value={value} placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      {options && (
        <label className="filter">
          <span className="sr-only">{filterLabel}</span>
          <select value={filter} onChange={(event) => onFilter(event.target.value)} aria-label={filterLabel}>
            {options.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
