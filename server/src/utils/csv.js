/**
 * Minimal RFC 4180 CSV writer for the export endpoints.
 * Cells containing commas, quotes or newlines are quoted (quotes doubled).
 * Cells starting with =, +, -, @, tab or carriage return are prefixed with
 * an apostrophe so spreadsheet apps cannot interpret exported demo/user
 * text as a formula (CSV injection guard).
 */
const FORMULA_START = /^[=+\-@\t\r]/;

export function escapeCsvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** headers: string[]; rows: array of arrays aligned with headers. */
export function toCsv(headers, rows) {
  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  // BOM so Excel opens the UTF-8 file with the right encoding; CRLF rows.
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
