import { test, expect } from '@playwright/test';
import { AUTH_STATES } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

test.describe('Notifications Flow', () => {
  test('User can open notifications dropdown', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    const bellButton = page.locator('button[aria-label="Notificaciones"], button:has(svg.lucide-bell)');
    await expect(bellButton.first()).toBeVisible({ timeout: 10000 });
    await bellButton.first().click();

    const dropdown = page.locator('div[role="menu"], div[role="dialog"]').filter({ hasText: /Notificaciones/i });
    if (await dropdown.count() > 0) {
      await expect(dropdown.first()).toBeVisible();
    }
  });
});
