import { test, expect } from '@playwright/test';
import { AUTH_STATES } from './helpers/qa-helpers';

test.describe('Reports RBAC Flow', () => {
  test('ADMIN should be able to access reports', async ({ browser }) => {
    const context = await browser.newContext({ storageState: AUTH_STATES.t1Admin });
    const page = await context.newPage();

    await page.goto('/dashboard/reports');
    await expect(page).toHaveURL(/\/dashboard\/reports/);
    await expect(page.locator('h1', { hasText: /Reportes|Financial/i }).or(page.locator('h1'))).toBeVisible({ timeout: 15000 });

    await context.close();
  });

  test('TECHNICIAN should be denied access to reports', async ({ browser }) => {
    const context = await browser.newContext({ storageState: AUTH_STATES.t1Tech });
    const page = await context.newPage();

    await page.goto('/dashboard/reports');

    const accessDenied = page.getByText(/Acceso denegado|No tienes permiso|Unauthorized/i);
    const isRedirected = !page.url().includes('/dashboard/reports');

    if (!isRedirected) {
      await expect(accessDenied).toBeVisible({ timeout: 10000 });
    }

    await context.close();
  });
});
