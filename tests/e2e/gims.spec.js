import { expect, test } from '@playwright/test';

const API = 'http://127.0.0.1:4001';
const stamp = Date.now().toString().slice(-6);
const studentName = `E2E Student ${stamp}`;
const rollNumber = `E2E-${stamp}`;

function watchErrors(page, errors) {
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => {
    errors.push(`requestfailed: ${request.method()} ${request.url()} ${request.failure()?.errorText || ''}`);
  });
}

async function login(page, role) {
  await page.goto('/login');
  await page.locator('.login-demo__btn', { hasText: role }).first().click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login$/);
  await page.waitForLoadState('networkidle');
  if (!page.url().endsWith('/dashboard')) await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: /Welcome,/ })).toBeVisible();
}

async function logout(page) {
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
}

test.describe.serial('GIMS main flows', () => {
  test('admin: student, fees, attendance, timetable conflict, results', async ({ page }) => {
    const errors = [];
    watchErrors(page, errors);
    await login(page, 'Admin');
    await expect(page.getByText('Students', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Fees collected')).toBeVisible();

    // Create + search a student.
    await page.goto('/students');
    await page.getByRole('button', { name: 'Add student' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Roll number').fill(rollNumber);
    await dialog.getByLabel('Full name').fill(studentName);
    await dialog.getByLabel('Email').fill(`e2e${stamp}@example.com`);
    await dialog.getByLabel('Program').fill('BS Computer Science');
    await dialog.getByLabel('Class group').fill('CS-1A');
    await dialog.getByLabel('Year').fill('1');
    await dialog.getByRole('button', { name: 'Add student' }).click();
    await expect(page.getByText('Student added.')).toBeVisible();
    await page.getByLabel('Search students').fill(rollNumber);
    await expect(page.getByRole('link', { name: studentName })).toBeVisible();
    await page.getByRole('link', { name: studentName }).click();
    await expect(page.getByRole('heading', { name: studentName })).toBeVisible();

    // Global search finds the fee/student record quickly.
    await page.keyboard.press('Control+k');
    await page
      .getByPlaceholder(/Search/)
      .last()
      .fill(rollNumber);
    await expect(page.getByText(studentName).first()).toBeVisible();
    await page.keyboard.press('Escape');

    // Fee invoice + part payment + receipt PDF.
    await page.goto('/fees');
    await page.getByRole('button', { name: 'New invoice' }).click();
    const feeDialog = page.getByRole('dialog');
    const studentValue = await feeDialog.getByLabel('Student').evaluate((select, name) => {
      const option = [...select.options].find((o) => o.textContent.includes(name));
      return option?.value;
    }, studentName);
    await feeDialog.getByLabel('Student').selectOption(studentValue);
    await feeDialog.getByLabel('Invoice title').fill(`E2E tuition ${stamp}`);
    await feeDialog.getByLabel('Subtotal (PKR)').fill('10000');
    await feeDialog.getByLabel('Discount (PKR)').fill('1000');
    await feeDialog.getByLabel('Due date').fill('2027-01-31');
    await feeDialog.getByRole('button', { name: 'Create invoice' }).click();
    await expect(page.getByText('Invoice created.')).toBeVisible();
    await page.getByLabel('Search fee invoices').fill(`E2E tuition ${stamp}`);
    const row = page.locator('tr', { hasText: `E2E tuition ${stamp}` });
    await expect(row).toContainText('9,000');
    await row.getByRole('button', { name: 'Record payment' }).click();
    const payDialog = page.getByRole('dialog');
    await payDialog.getByLabel('Amount received (PKR)').fill('4000');
    await payDialog.getByRole('button', { name: 'Record payment' }).click();
    await expect(page.getByText('Payment recorded.')).toBeVisible();
    await expect(row).toContainText('5,000');
    await row.getByRole('link', { name: `E2E tuition ${stamp}` }).click();
    await expect(page.getByText(/Receipt|Payment history/).first()).toBeVisible();
    const receiptHref = await page
      .getByRole('link', { name: /Receipt PDF/ })
      .first()
      .getAttribute('href');
    const receipt = await page.request.get(receiptHref);
    expect(receipt.status()).toBe(200);
    expect(receipt.headers()['content-type']).toContain('application/pdf');
    expect((await receipt.body()).subarray(0, 5).toString()).toBe('%PDF-');

    // Attendance: flip the first visible student to Absent and save.
    await page.goto('/attendance');
    const firstRow = page.locator('tbody tr').first();
    const firstName = (await firstRow.locator('td').first().innerText()).split('\n')[0];
    await firstRow.getByRole('button', { name: 'Absent' }).click();
    await page.getByRole('button', { name: /Save attendance/ }).click();
    await expect(page.getByText(/Attendance saved/)).toBeVisible();
    const attendance = await (await page.request.get(`${API}/api/attendance`)).json();
    expect(attendance.rows.find((r) => r.name === firstName)?.status).toBe('absent');

    // Timetable conflict: duplicate an existing entry exactly.
    const timetable = await (await page.request.get(`${API}/api/timetable?pageSize=100`)).json();
    const existing = (timetable.data || timetable)[0];
    await page.goto('/timetable');
    await page.getByRole('button', { name: 'Add entry' }).first().click();
    const ttDialog = page.getByRole('dialog');
    const dayLabel =
      {
        Mon: 'Monday',
        Tue: 'Tuesday',
        Wed: 'Wednesday',
        Thu: 'Thursday',
        Fri: 'Friday',
        Sat: 'Saturday',
        Sun: 'Sunday',
      }[existing.dayOfWeek] || existing.dayOfWeek;
    await ttDialog.getByLabel(/^Day\b/).selectOption({ label: dayLabel });
    await ttDialog.getByLabel(/^Course\b/).selectOption(existing.courseId);
    await ttDialog.getByLabel(/^Class\b/).selectOption(existing.classId);
    if (existing.teacherId) await ttDialog.getByLabel('Teacher').selectOption(existing.teacherId);
    await ttDialog.getByLabel('Starts').fill(existing.startTime);
    await ttDialog.getByLabel('Ends').fill(existing.endTime);
    if (existing.room) await ttDialog.getByLabel('Room').fill(existing.room);
    await ttDialog.getByRole('button', { name: 'Add entry' }).click();
    await expect(ttDialog.getByText(/conflict|already|booked|overlap/i).first()).toBeVisible();
    await ttDialog
      .getByRole('button', { name: /Cancel|Close/ })
      .first()
      .click();

    // Results: create assessment, enter a mark, publish.
    await page.goto('/results');
    await page.getByRole('button', { name: 'New assessment' }).click();
    const resultDialog = page.getByRole('dialog');
    await resultDialog.getByLabel('Assessment title').fill(`E2E assessment ${stamp}`);
    const courseSelect = resultDialog.getByLabel(/^Course\b/);
    const courseValue = await courseSelect.locator('option').nth(1).getAttribute('value');
    await courseSelect.selectOption(courseValue);
    await resultDialog.getByLabel('Total marks').fill('100');
    await resultDialog.getByLabel('Passing marks').fill('40');
    await resultDialog.getByRole('button', { name: 'Create assessment' }).click();
    await expect(page.getByText('Assessment created as draft.')).toBeVisible();
    await page.getByLabel('Search assessments').fill(`E2E assessment ${stamp}`);
    await page.getByRole('button', { name: `E2E assessment ${stamp}`, exact: true }).click();
    const marksInput = page.locator('.marks-input').first();
    await expect(marksInput).toBeVisible();
    await marksInput.fill('88');
    const bulkResponse = page.waitForResponse((res) => res.url().includes('/api/results/bulk'));
    await page.getByRole('button', { name: 'Save marks' }).click();
    const bulk = await bulkResponse;
    expect(bulk.status(), await bulk.text()).toBe(200);
    await expect(page.getByText(/Marks saved/)).toBeVisible();
    const resultRow = page.locator('tr', { hasText: `E2E assessment ${stamp}` });
    await resultRow.getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByText(/Results published/)).toBeVisible();
    const assessments = await (
      await page.request.get(`${API}/api/assessments?q=${encodeURIComponent(`E2E assessment ${stamp}`)}`)
    ).json();
    expect((assessments.data || assessments)[0].status).toBe('published');

    await logout(page);
    // Exact allowlist: the signed-out session check (401) and the deliberate
    // timetable conflict probe (409) are expected resource errors.
    expect(errors).toEqual([
      'console: Failed to load resource: the server responded with a status of 401 (Unauthorized)',
      'console: Failed to load resource: the server responded with a status of 409 (Conflict)',
    ]);
  });

  test('teacher scope: no fees, assigned records only', async ({ page }) => {
    const errors = [];
    watchErrors(page, errors);
    await login(page, 'Teacher');
    await expect(page.getByRole('link', { name: 'Fees' })).toHaveCount(0);
    const fees = await page.request.get(`${API}/api/fee-invoices`);
    expect(fees.status()).toBe(403);
    const students = await (await page.request.get(`${API}/api/students?pageSize=100`)).json();
    const all = await page.request.get(`${API}/api/students/std-6`);
    expect([403, 404]).toContain(all.status());
    expect((students.data || students).length).toBeLessThan(12);
    await page.goto('/fees');
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Fees', exact: true })).toHaveCount(0);
    await logout(page);
    // The deliberate 403 probes log resource errors in the browser; the UI
    // itself must not produce console/page errors.
    expect(errors.filter((e) => !e.includes('403') && !e.includes('401'))).toEqual([]);
  });

  test('student scope: own records only, logout/login', async ({ page }) => {
    const errors = [];
    watchErrors(page, errors);
    await login(page, 'Student');
    const me = await (await page.request.get(`${API}/api/auth/me`)).json();
    expect(me.user.studentId).toBeTruthy();
    const other = await page.request.get(`${API}/api/students/std-2`);
    expect([403, 404]).toContain(other.status());
    const write = await page.request.post(`${API}/api/students`, {
      headers: { Origin: 'http://127.0.0.1:4173' },
      data: { name: 'Nope', email: 'nope@example.com', program: 'BS', classGroup: 'CS-1A', year: 1 },
    });
    expect(write.status()).toBe(403);
    await page.goto('/results');
    await expect(page.getByRole('heading', { name: 'My results' })).toBeVisible();
    await logout(page);
    await login(page, 'Student');
    await logout(page);
    expect(errors.filter((e) => !e.includes('403') && !e.includes('401'))).toEqual([]);
  });
});
