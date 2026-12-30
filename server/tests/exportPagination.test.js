import assert from 'node:assert/strict';
import test, { before, after } from 'node:test';
import { MemoryStore } from '../src/store/memoryStore.js';
import { CollegeService, DEMO_DATA_NOTICE } from '../src/services/collegeService.js';
import { createApp } from '../src/app.js';
import { escapeCsvCell, toCsv } from '../src/utils/csv.js';
import { paginate } from '../src/utils/pagination.js';

const fresh = () => new CollegeService(new MemoryStore());
const lines = (csv) =>
  csv
    .replace(/^\uFEFF/, '')
    .trimEnd()
    .split('\r\n');

test('csv cells are quoted and formula-injection guarded', () => {
  assert.equal(escapeCsvCell('plain'), 'plain');
  assert.equal(escapeCsvCell('a,b'), '"a,b"');
  assert.equal(escapeCsvCell('say "hi"'), '"say ""hi"""');
  assert.equal(escapeCsvCell('line1\nline2'), '"line1\nline2"');
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('@cmd'), "'@cmd");
  assert.equal(escapeCsvCell(null), '');
  assert.ok(toCsv(['a'], [[1]]).startsWith('\uFEFFa\r\n1\r\n'));
});

test('paginate is opt-in and validates page/pageSize', () => {
  const items = [1, 2, 3, 4, 5];
  assert.deepEqual(paginate(items), items); // backward compatible plain array
  const page2 = paginate(items, { page: '2', pageSize: '2' });
  assert.deepEqual(page2.data, [3, 4]);
  assert.deepEqual(page2.pagination, {
    page: 2,
    pageSize: 2,
    total: 5,
    totalPages: 3,
    hasPrev: true,
    hasNext: true,
  });
  const beyond = paginate(items, { page: 9, pageSize: 2 });
  assert.deepEqual(beyond.data, []);
  assert.equal(beyond.pagination.hasNext, false);
  assert.throws(() => paginate(items, { page: 0 }), /page must be/);
  assert.throws(() => paginate(items, { pageSize: 101 }), /pageSize must be/);
  assert.throws(() => paginate(items, { page: 'x' }), /page must be/);
});

test('student list pagination + CSV export honours filters and demo label', async () => {
  const service = fresh();
  const all = await service.listStudents();
  assert.ok(Array.isArray(all) && all.length > 8);

  const first = await service.listStudents({ page: 1, pageSize: 8 });
  assert.equal(first.data.length, 8);
  assert.equal(first.pagination.total, all.length);
  const second = await service.listStudents({ page: 2, pageSize: 8 });
  assert.equal(second.data.length, all.length - 8);
  assert.ok(!second.data.some((s) => first.data.some((f) => f.id === s.id)));

  const csv = await service.exportStudentsCsv({ status: 'graduated' });
  const rows = lines(csv);
  assert.match(
    rows[0],
    /^id,roll_number,name,email,phone,program,class_group,year,status,enrolled_at,guardian_name,guardian_phone,data_notice$/,
  );
  assert.equal(rows.length, 2); // header + the one graduated demo student
  assert.ok(rows[1].includes(DEMO_DATA_NOTICE));
  assert.ok(rows[1].includes('graduated'));

  // Search filter applies to export; pagination params never truncate it.
  const searched = lines(await service.exportStudentsCsv({ q: 'computer science', page: 1, pageSize: 1 }));
  assert.ok(searched.length > 2);
});

test('invoice CSV export includes student, overdue flag and demo label', async () => {
  const service = fresh();
  const overdue = await service.listInvoices({ status: 'overdue' });
  assert.ok(overdue.length > 0);
  const rows = lines(await service.exportInvoicesCsv({ status: 'overdue' }));
  assert.match(
    rows[0],
    /roll_number,student_name,class_group,subtotal_pkr,discount_pkr,fine_pkr,total_pkr,paid_pkr,balance_pkr,status,overdue/,
  );
  assert.equal(rows.length, overdue.length + 1);
  assert.ok(rows.slice(1).every((r) => r.includes(',yes,') && r.includes(DEMO_DATA_NOTICE)));

  const paged = await service.listInvoices({ page: 1, pageSize: 3 });
  assert.equal(paged.data.length, 3);
  assert.ok(paged.pagination.total > 3);
  await assert.rejects(() => service.listInvoices({ pageSize: 0 }), /pageSize must be/);
});

let server;
let base;
let cookie;
before(async () => {
  const app = createApp(fresh(), { mode: 'memory' });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  // CSV export is admin-only; sign in as the demo admin first.
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@gims.demo', password: 'demo-admin-123' }),
  });
  cookie = (login.headers.get('set-cookie') || '').split(';')[0];
});
const authed = (path) => fetch(`${base}${path}`, { headers: { Cookie: cookie } });
after(() => server.close());

test('HTTP export endpoints send CSV attachment; list pagination envelope', async () => {
  const students = await authed('/api/students/export.csv?status=active');
  assert.equal(students.status, 200);
  assert.match(students.headers.get('content-type'), /text\/csv/);
  assert.match(students.headers.get('content-disposition'), /attachment; filename="gims-students\.csv"/);
  const studentRows = lines(await students.text());
  assert.ok(studentRows.length > 1);
  assert.ok(studentRows[1].includes(DEMO_DATA_NOTICE));

  const fees = await authed('/api/invoices/export.csv');
  assert.equal(fees.status, 200);
  assert.match(fees.headers.get('content-disposition'), /gims-fees\.csv/);
  assert.match(lines(await fees.text())[0], /^id,title,roll_number,student_name/);

  const paged = await (await authed('/api/students?page=2&pageSize=5')).json();
  assert.equal(paged.data.length, 5);
  assert.equal(paged.pagination.page, 2);

  const plain = await (await authed('/api/students')).json();
  assert.ok(Array.isArray(plain)); // no pagination params = original shape

  const invalid = await authed('/api/students?pageSize=999');
  assert.equal(invalid.status, 400);
});
