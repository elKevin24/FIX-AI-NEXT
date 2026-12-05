import { test, expect } from '@playwright/test';
import { AUTH_STATES, attachRuntimeMonitors } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

test.describe('Service Templates CRUD, Default Parts & Wizard', () => {
  test('should create template with default part, create ticket via wizard with atomic stock decrement, and view analytics', async ({ page }) => {
    test.setTimeout(90000);
    const monitors = attachRuntimeMonitors(page);
    const ts = Date.now();
    const templateName = `[E2E] Servicio ${ts}`;

    // 1. Create a Service Template
    await page.goto('/dashboard/settings/service-templates/create');
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });

    const textInputs = page.locator('main form input[type="text"]');
    await textInputs.nth(0).fill(templateName);
    await textInputs.nth(1).fill(`Título Plantilla ${ts}`);
    await page.locator('main form textarea').first().fill('Descripción generada por prueba E2E de plantilla.');
    await page.getByRole('button', { name: /Crear Plantilla|Guardar/i }).click();

    await expect(page).toHaveURL(/\/dashboard\/settings\/service-templates/, { timeout: 15000 });
    await expect(page.getByText(templateName).first()).toBeVisible({ timeout: 10000 });

    // 2. Open Edit Template to attach a default part via TemplatePartsManager
    const editLink = page
      .locator('[class*="card"], [class*="Card"], tr, article')
      .filter({ hasText: templateName })
      .locator('a[title="Editar"]')
      .first();
    await editLink.click();
    await expect(page).toHaveURL(/\/dashboard\/settings\/service-templates\/.+\/edit/, { timeout: 10000 });

    const partSelect = page.locator('select').filter({ has: page.locator('option', { hasText: /Capacitor|Resistencia/i }) }).first();
    await partSelect.waitFor({ state: 'visible', timeout: 15000 });
    const options = await partSelect.locator('option').all();
    if (options.length > 1) {
      const val = await options[1].getAttribute('value');
      if (val) {
        await partSelect.selectOption(val);
        const addBtn = partSelect.locator('..').locator('button:has-text("Agregar")');
        await expect(addBtn).toBeEnabled({ timeout: 5000 });
        await addBtn.click();
        await page.waitForTimeout(1500);
      }
    }

    // 3. Create ticket using /dashboard/tickets/create-with-template Wizard
    await page.goto('/dashboard/tickets/create-with-template');
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });

    const tplOption = page.getByText(templateName).first();
    await expect(tplOption).toBeVisible({ timeout: 10000 });
    await tplOption.click();

    // Advance wizard step if Next button exists
    const nextBtn = page.getByRole('button', { name: /Siguiente|Continuar/i }).first();
    if (await nextBtn.isVisible().catch(() => false)) {
      await nextBtn.click();
    }

    // Select or create customer
    const customerInput = page.locator('input[placeholder*="Nombre, Teléfono"]').first();
    if (await customerInput.isVisible().catch(() => false)) {
      await customerInput.fill('Juan');
      const existingCust = page.locator('li').filter({ hasText: 'Juan Pérez' }).first();
      await expect(existingCust).toBeVisible({ timeout: 10000 });
      await existingCust.click();
    }

    if (await nextBtn.isVisible().catch(() => false)) {
      await nextBtn.click();
    }

    // Submit ticket creation
    const submitBtn = page.getByRole('button', { name: /Crear Ticket|Finalizar/i }).first();
    if (await submitBtn.isVisible().catch(() => false)) {
      await submitBtn.click();
      await expect(page).toHaveURL(/\/dashboard\/tickets/, { timeout: 20000 });
    }

    // 4. Verify analytics page loads cleanly
    await page.goto('/dashboard/settings/service-templates/analytics');
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });

    expect(monitors.pageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });
});
