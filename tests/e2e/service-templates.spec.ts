import { test, expect } from '@playwright/test';
import { AUTH_STATES } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

test.describe('Service Templates', () => {
  test('should view the list of service templates', async ({ page }) => {
    test.setTimeout(30000);
    await page.goto('/dashboard/settings/service-templates');
    await expect(page).toHaveURL(/\/dashboard\/settings\/service-templates/);
    await expect(page.locator('h1', { hasText: 'Plantillas de Servicio' })).toBeVisible({ timeout: 10000 });
  });
});
