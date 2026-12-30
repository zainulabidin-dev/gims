import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const CLIENT_PORT = 4173;
const API_PORT = 4001;
const BASE_URL = `http://127.0.0.1:${CLIENT_PORT}`;

function findChromiumExecutable() {
  const fromEnv = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const cacheDir = path.join(homedir(), '.cache', 'ms-playwright');
  if (!existsSync(cacheDir)) return undefined;
  const candidates = [];
  for (const entry of readdirSync(cacheDir)) {
    const match = entry.match(/^chromium(?:_headless_shell)?-(\d+)$/);
    if (!match) continue;
    for (const relative of [
      'chrome-headless-shell-linux64/chrome-headless-shell',
      'chrome-linux/chrome',
      'chrome-linux64/chrome',
    ]) {
      const candidate = path.join(cacheDir, entry, relative);
      if (existsSync(candidate)) candidates.push({ revision: Number(match[1]), candidate });
    }
  }
  candidates.sort((a, b) => b.revision - a.revision);
  return candidates[0]?.candidate;
}

const executablePath = findChromiumExecutable();

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  outputDir: path.join(homedir(), '.cache', 'gims-e2e-results'),
  use: {
    baseURL: BASE_URL,
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: `PORT=${API_PORT} CLIENT_ORIGIN=${BASE_URL} SEED_DEMO_ACCOUNTS=true node server/src/index.js`,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command:
        `VITE_SERVER_URL=http://127.0.0.1:${API_PORT} npm run build && ` +
        `npm --prefix client run preview -- --host 127.0.0.1 --port ${CLIENT_PORT}`,
      url: BASE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
