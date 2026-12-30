/**
 * Dependency-free PDF report generator.
 *
 * Produces real, selectable text (Helvetica, WinAnsi) with correct xref
 * offsets — not an image and not a renamed text file. Multi-page when the
 * line list overflows one A4 page. Callers pass plain lines; the first
 * lines are the institutional header they build (including the demo-data
 * notice when the store is demo), so a printed report is self-labelling.
 */

const PAGE_WIDTH = 595; // A4 points
const PAGE_HEIGHT = 842;
const MARGIN = 48;
const LINES_PER_PAGE = 44;

// WinAnsi-safe text: transliterate the punctuation our data uses, drop the rest.
function pdfText(value) {
  return String(value ?? '')
    .replace(/[·•]/g, '-')
    .replace(/[—–]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function pageStream(title, lines, pageNumber, pageCount) {
  const commands = [];
  let y = PAGE_HEIGHT - MARGIN;
  commands.push('BT /F2 16 Tf', `${MARGIN} ${y} Td`, `(${pdfText(title)}) Tj`, 'ET');
  y -= 26;
  commands.push('BT /F1 11 Tf');
  for (const line of lines) {
    const bold = line.startsWith('## ');
    const text = bold ? line.slice(3) : line;
    commands.push(bold ? '/F2 11 Tf' : '/F1 11 Tf');
    commands.push(`1 0 0 1 ${MARGIN} ${y} Tm`, `(${pdfText(text)}) Tj`);
    y -= 16;
  }
  commands.push('ET');
  commands.push(
    'BT /F1 9 Tf',
    `1 0 0 1 ${MARGIN} ${MARGIN - 16} Tm`,
    `(GIMS - page ${pageNumber} of ${pageCount}) Tj`,
    'ET',
  );
  return commands.join('\n');
}

/**
 * buildPdf({ title, lines }) -> Buffer starting with %PDF.
 * Lines prefixed with "## " render bold (section headings).
 */
export function buildPdf({ title, lines = [] }) {
  const pages = [];
  for (let i = 0; i < lines.length; i += LINES_PER_PAGE) {
    pages.push(lines.slice(i, i + LINES_PER_PAGE));
  }
  if (pages.length === 0) pages.push([]);

  const objects = [];
  const addObject = (body) => {
    objects.push(body);
    return objects.length; // 1-based object number
  };

  // 1: catalog, 2: pages (filled after page objects exist), 3/4: fonts.
  addObject('<< /Type /Catalog /Pages 2 0 R >>');
  addObject(''); // placeholder for /Pages
  addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pageObjectNumbers = [];
  pages.forEach((pageLines, index) => {
    const stream = pageStream(title, pageLines, index + 1, pages.length);
    const contentNumber = addObject(
      `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    );
    const pageNumber = addObject(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNumber} 0 R >>`,
    );
    pageObjectNumbers.push(pageNumber);
  });
  objects[1] = `<< /Type /Pages /Kids [${pageObjectNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjectNumbers.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
