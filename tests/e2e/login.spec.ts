import { test, expect } from '@playwright/test';
import { CREDENTIALS } from './helpers/qa-helpers';

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Login Flow', () => {
  test('should login successfully as Admin (uppercase email normalized)', async ({ page }) => {
    await page.goto('/login');

    await page.fill('input[name="email"]', CREDENTIALS.t1Admin.email.toUpperCase());
    await page.fill('input[name="password"]', CREDENTIALS.t1Admin.password);
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 20000 });
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });
  });

  test('should show error with invalid credentials without locking seed account', async ({ page }) => {
    await page.goto('/login');

    await page.fill('input[name="email"]', `wrong-${Date.now()}@electrofix.com`);
    await page.fill('input[name="password"]', 'WrongPassword123!');
    await page.click('button[type="submit"]');

    const errorMessage = page.locator('div[role="alert"]:not(#__next-route-announcer__)');
    await expect(errorMessage).toBeVisible({ timeout: 15000 });
    await expect(errorMessage).toContainText(/credenciales|incorrect|invalid|Something went wrong/i);
    await expect(page).toHaveURL(/\/login/);
  });

  test('should block deactivated user (exemployee@techrepair.com)', async ({ page }) => {
    await page.goto('/login');

    await page.fill('input[name="email"]', CREDENTIALS.t2Inactive.email);
    await page.fill('input[name="password"]', CREDENTIALS.t2Inactive.password);
    await page.click('button[type="submit"]');

    const errorMessage = page.locator('div[role="alert"]:not(#__next-route-announcer__)');
    await expect(errorMessage).toBeVisible({ timeout: 15000 });
    await expect(errorMessage).toContainText(/credenciales|incorrect|invalid|desactiv|Something went wrong/i);
    await expect(page).toHaveURL(/\/login/);
  });

  test.fixme('BUG-03: clicking Cerrar Sesión should update browser URL to /login', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[name="email"]', CREDENTIALS.t1Admin.email);
    await page.fill('input[name="password"]', CREDENTIALS.t1Admin.password);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 20000 });

    await page.getByRole('button', { name: /Cerrar Sesión/i }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });
});
