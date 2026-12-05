import { test, expect } from '@playwright/test';
import { AUTH_STATES, attachRuntimeMonitors } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

test.describe('Ticket Flows', () => {
  test('should create a new ticket, view details, post a note and change status', async ({ page }) => {
    test.setTimeout(60000);
    const monitors = attachRuntimeMonitors(page);

    // 1. Navigate to Create Ticket page
    await page.goto('/dashboard/tickets/create');
    await expect(page).toHaveURL(/\/dashboard\/tickets\/create/);

    // 2. Fill Customer Info (Create a new customer inline)
    const timestamp = Date.now();
    const customerName = `E2E Customer ${timestamp}`;

    await page.fill('input[placeholder="Nombre, Teléfono o Email..."]', customerName);
    const createNewButton = page.locator('button', { hasText: 'Crear Nuevo Cliente' });
    await createNewButton.waitFor({ timeout: 10000 });
    await createNewButton.click();

    await page.fill('input[type="email"]', `e2e${timestamp}@example.invalid`);
    await page.fill('input[type="tel"]', `5555${timestamp.toString().slice(-4)}`);

    // 3. Fill Device Info
    const uniqueTitle = `E2E Device Broken Screen ${timestamp}`;
    await page.fill('input[placeholder*="Pantalla Rota"]', uniqueTitle);
    await page.selectOption('select', 'Smartphone');
    await page.fill('input[placeholder="Ej: iPhone 13 Pro"]', 'iPhone 14 E2E');
    await page.fill('textarea[placeholder*="Describe los síntomas"]', 'Screen is cracked and touch does not work.');
    await page.fill('input[placeholder="SN-1234..."]', `SN-${timestamp}`);

    // 4. Submit Form
    await page.click('button[type="submit"]:has-text("Registrar Orden de Servicio")');

    // 5. Verify redirection to tickets list
    await expect(page).toHaveURL(/\/dashboard\/tickets(?:$|\?)/, { timeout: 20000 });
    await expect(page.locator(`text=${uniqueTitle}`).first()).toBeVisible({ timeout: 10000 });

    // 6. View Ticket Details
    const row = page.locator('tr').filter({ hasText: uniqueTitle }).first();
    const detailLink = row.locator('a', { hasText: /Detalle|Ver Detalles/i });
    const altLink = page.locator('a', { hasText: /Detalle|Ver Detalles/i }).first();
    const targetLink = (await detailLink.count()) > 0 ? detailLink : altLink;

    await expect(targetLink).toBeVisible({ timeout: 10000 });
    const href = await targetLink.getAttribute('href');
    await targetLink.click();

    try {
      await expect(page).toHaveURL(/\/dashboard\/tickets\/[a-zA-Z0-9-]{36}/, { timeout: 8000 });
    } catch {
      if (href) {
        await page.goto(href);
      }
    }
    await expect(page.locator('h1')).toContainText('Ticket #', { timeout: 10000 });

    // 7. Add an internal note
    const noteContent = `Internal note added by E2E test at ${timestamp}`;
    await page.fill('textarea[placeholder*="Agregar una nota"]', noteContent);
    await page.click('button:has-text("Agregar Nota")');
    await expect(page.locator(`text=${noteContent}`).first()).toBeVisible({ timeout: 10000 });

    // 8. Change Ticket Status (OPEN -> IN_PROGRESS)
    await page.click('button:has-text("Iniciar Reparación")');
    await expect(page.locator('span', { hasText: 'En Progreso' }).first()).toBeVisible({ timeout: 10000 });

    expect(monitors.pageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });
});
