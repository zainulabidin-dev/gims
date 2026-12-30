import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:4173';
const outDir = path.resolve('docs/screenshots');
const widths = [360, 375, 430, 768, 1024, 1280, 1440, 1920];
const screenshotWidths = new Set([375, 768, 1440]);

await mkdir(outDir, { recursive: true });
const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath });
const results = [];

try {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: width < 600 ? 844 : 1000 } });
    const errors = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
    const demoAdmin = page.locator('.login-demo__btn', { hasText: 'Admin' }).first();
    if (await demoAdmin.count()) await demoAdmin.click();
    await page.getByLabel(/email/i).fill('admin@gims.demo');
    await page.getByLabel(/password/i).fill('demo-admin-123');
    await page.getByRole('button', { name: /sign in/i }).click();
    await page.waitForURL(/dashboard|\/$/, { timeout: 15_000 });
    await page.waitForLoadState('networkidle');
    await page.getByText('Fees collected').waitFor({ timeout: 15000 });
    await page.waitForTimeout(400);

    const overflow = await page.evaluate(() => ({
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
    }));
    const hasOverflow = Math.max(overflow.scrollWidth, overflow.bodyScrollWidth) > overflow.innerWidth + 1;
    results.push({ width, ...overflow, hasOverflow, errors });

    if (screenshotWidths.has(width)) {
      await page.screenshot({ path: path.join(outDir, `gims-${width}.png`), fullPage: false });
    }
    await page.close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
if (results.some((result) => result.hasOverflow)) process.exitCode = 1;
