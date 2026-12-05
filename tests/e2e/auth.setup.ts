import fs from 'fs';
import { test as setup, expect } from '@playwright/test';
import { AUTH_DIR, AUTH_STATES, CREDENTIALS } from './helpers/qa-helpers';

setup.describe.configure({ mode: 'serial' });

const PROFILES = [
  { key: 'superAdmin', file: AUTH_STATES.superAdmin, creds: CREDENTIALS.superAdmin },
  { key: 't1Admin', file: AUTH_STATES.t1Admin, creds: CREDENTIALS.t1Admin },
  { key: 't1Manager', file: AUTH_STATES.t1Manager, creds: CREDENTIALS.t1Manager },
  { key: 't1Tech', file: AUTH_STATES.t1Tech, creds: CREDENTIALS.t1Tech },
  { key: 't1Viewer', file: AUTH_STATES.t1Viewer, creds: CREDENTIALS.t1Viewer },
  { key: 't2Admin', file: AUTH_STATES.t2Admin, creds: CREDENTIALS.t2Admin },
] as const;

setup('authenticate QA roles and persist storageState', async ({ browser }) => {
  setup.setTimeout(120000);
  fs.mkdirSync(AUTH_DIR, { recursive: true });

  for (const profile of PROFILES) {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.fill('input[name="email"]', profile.creds.email);
    await page.fill('input[name="password"]', profile.creds.password);
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 25000 });
    await context.storageState({ path: profile.file });
    await context.close();
  }
});
