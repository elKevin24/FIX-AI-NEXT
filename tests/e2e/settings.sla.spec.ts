import { test, expect } from '@playwright/test';
import { AUTH_STATES } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

/**
 * F18 (nomenclatura de la tarea; F19 en la matriz de FLOW_TEST_PLAN):
 * configuración SLA del tenant como ADMIN.
 *
 * Los umbrales SLA son estado compartido del tenant: el test se ejecuta una
 * sola vez (proyecto chromium de escritorio) para que el ciclo
 * leer → cambiar → restaurar no compita entre workers de Playwright.
 */
test.describe('Configuración SLA (ADMIN)', () => {
  test('guarda un umbral, persiste tras recargar y restaura el valor original', async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'chromium',
      'Configuración SLA compartida en BD del tenant: se ejecuta una vez para evitar carreras entre proyectos.'
    );
    test.setTimeout(90000);

    await page.goto('/dashboard/settings/sla');

    const warningInput = page.locator('input[name="slaWarningPercent"]');
    const criticalInput = page.locator('input[name="slaCriticalPercent"]');
    await expect(warningInput).toBeVisible({ timeout: 20000 });

    const originalWarning = Number(await warningInput.inputValue());
    const originalCritical = Number(await criticalInput.inputValue());

    // Valor distinto por ±1, dentro de 1..99 y menor que el crítico
    // (UpdateSLASettingsSchema). En el caso límite 1/2 se sube también el crítico.
    const nextWarning = originalWarning > 1 ? originalWarning - 1 : originalWarning + 1;
    let nextCritical = originalCritical;
    if (nextWarning >= nextCritical) {
      nextCritical = Math.min(100, nextWarning + 1);
    }
    expect(nextWarning).not.toBe(originalWarning);

    const save = async (warning: number, critical: number) => {
      await page.locator('input[name="slaWarningPercent"]').fill(String(warning));
      await page.locator('input[name="slaCriticalPercent"]').fill(String(critical));
      await page.getByRole('button', { name: 'Guardar Configuración SLA' }).click();
      await expect(
        page.getByRole('alert').filter({ hasText: 'Settings updated successfully' })
      ).toBeVisible({ timeout: 20000 });
    };

    try {
      await save(nextWarning, nextCritical);

      // Persistió en BD: el servidor devuelve el valor guardado tras recargar.
      await page.reload();
      await expect(page.locator('input[name="slaWarningPercent"]')).toHaveValue(
        String(nextWarning),
        { timeout: 20000 }
      );
    } finally {
      // Restaurar el valor original para no contaminar otras specs.
      try {
        await page.goto('/dashboard/settings/sla');
        await save(originalWarning, originalCritical);
        await page.reload();
        await expect(page.locator('input[name="slaWarningPercent"]')).toHaveValue(
          String(originalWarning),
          { timeout: 20000 }
        );
      } catch {
        // La restauración no debe ocultar el fallo original.
      }
    }
  });
});
