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
  setup.setTimeout(180000);
  fs.mkdirSync(AUTH_DIR, { recursive: true });

  // baseURL explícito (#121): no depender solo de la herencia del proyecto.
  const baseURL = process.env['PLAYWRIGHT_BASE_URL'] || 'http://localhost:3000';
  const failed: string[] = [];

  for (const profile of PROFILES) {
    let context: Awaited<ReturnType<typeof browser.newContext>> | undefined;
    try {
      context = await browser.newContext({ baseURL });
      const page = await context.newPage();

      await page.goto('/login', { waitUntil: 'domcontentloaded' });
      await page.fill('input[name="email"]', profile.creds.email);
      await page.fill('input[name="password"]', profile.creds.password);
      await page.click('button[type="submit"]');

      await expect(page).toHaveURL(/\/dashboard/, { timeout: 25000 });
      await context.storageState({ path: profile.file });
    } catch (error) {
      // No abortar el resto de perfiles: registrar y seguir (#121).
      failed.push(profile.key);
      console.error(`[auth.setup] Perfil ${profile.key} falló:`, error);
    } finally {
      await context?.close().catch(() => undefined);
    }
  }

  if (failed.length > 0) {
    throw new Error(
      `Fallaron perfiles E2E: ${failed.join(', ')}. ` +
      'Revisar: seed de superadmin en CI (scripts/seed-superadmin.ts con SUPERADMIN_*), ' +
      'credenciales de tests/e2e/helpers/qa-helpers.ts y servidor en baseURL.',
    );
  }
});
