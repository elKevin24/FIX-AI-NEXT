import { test, expect } from '@playwright/test';
import { attachRuntimeMonitors } from './helpers/qa-helpers';

// Página pública: no requiere sesión.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Verificación de correo (F7, mínimo sin BD)', () => {
  test('sin token muestra el estado inválido y el enlace de reenvío', async ({ page }) => {
    const monitors = attachRuntimeMonitors(page);

    await page.goto('/verify-email');

    await expect(page.getByRole('heading', { name: 'Verificación de Correo' })).toBeVisible();
    const error = page.locator('div[role="alert"]:not(#__next-route-announcer__)');
    await expect(error).toContainText(/enlace de verificación es inválido/i);
    await expect(page.getByRole('link', { name: /Iniciar Sesión y Reenviar/i })).toBeVisible();

    expect(monitors.pageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });

  test('con token inválido muestra el estado inválido sin error 500', async ({ page }) => {
    const monitors = attachRuntimeMonitors(page);

    await page.goto('/verify-email?token=invalid-token');

    await expect(page.getByRole('heading', { name: 'Verificación de Correo' })).toBeVisible();
    const error = page.locator('div[role="alert"]:not(#__next-route-announcer__)');
    await expect(error).toContainText(/enlace de verificación es inválido/i);

    expect(monitors.pageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });
});
