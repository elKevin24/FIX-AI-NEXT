import { test, expect } from '@playwright/test';
import { AUTH_STATES, attachRuntimeMonitors } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

/**
 * F13 (F12 en la matriz de FLOW_TEST_PLAN): cotización -> venta POS.
 *
 * Pasos no deterministas documentados:
 * - La caja debe estar abierta para aceptar pagos en efectivo. Si está cerrada
 *   se abre con Q500 y NO se cierra al final (cerrarla rompería otras specs POS
 *   que comparten la misma caja abierta). Otras specs POS pueden abrir/cerrar la
 *   caja en paralelo (Playwright ejecuta proyectos y archivos en paralelo), por
 *   lo que la disponibilidad de caja no está garantizada entre workers.
 * - Tras cada cambio de estado el modal de detalle conserva el estado anterior
 *   (el cliente refresca el servidor pero no `selectedQuotation`), por eso el
 *   modal se cierra y se vuelve a abrir antes del siguiente paso.
 * - Una cotización CONVERTED no se puede borrar (solo DRAFT). Se intenta anular
 *   la venta al final para restaurar stock; la cotización queda en la BD con un
 *   nombre único por ejecución.
 */
test.describe('Cotizaciones POS: crear, aceptar y convertir a venta', () => {
  test('convierte una cotización aceptada en venta POS con pago en efectivo', async ({ page }) => {
    test.setTimeout(180000);
    const monitors = attachRuntimeMonitors(page);
    const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const customerName = `QA Cotizacion ${runId}`;
    let saleCreated = false;

    try {
      // 1. Asegurar caja abierta (necesaria para el pago en efectivo).
      await page.goto('/dashboard/cash-register');
      const isClosed = await page.getByText('CAJA CERRADA').isVisible().catch(() => false);
      if (isClosed) {
        await page.locator('input[type="number"]').first().fill('500');
        await page.getByRole('button', { name: /Abrir Caja/i }).click();
      }
      await expect(page.getByText('CAJA ABIERTA')).toBeVisible({ timeout: 20000 });

      // 2. Crear cotización con un repuesto existente del seed.
      await page.goto('/dashboard/pos/quotations');
      await page.getByRole('button', { name: /Nueva Cotización/i }).first().click();

      const createDialog = page.getByRole('dialog').filter({ hasText: 'Nueva Cotización' });
      await expect(createDialog).toBeVisible({ timeout: 15000 });
      await createDialog.locator('#customerNameInput').fill(customerName);
      await createDialog.getByLabel('Buscar producto por nombre o SKU').fill('a');

      // GetPartsForPOS solo devuelve repuestos con stock > 0; el aria-label
      // incluye "Stock: N". Se elige el de mayor stock para reducir el riesgo
      // de que otra spec POS lo consuma antes de convertir la cotización.
      const productResults = createDialog.getByRole('button', { name: /Stock: \d+/ });
      await expect(productResults.first()).toBeVisible({ timeout: 10000 });
      let chosenIndex = 0;
      let chosenStock = -1;
      for (let i = 0; i < (await productResults.count()); i += 1) {
        const label = (await productResults.nth(i).getAttribute('aria-label')) ?? '';
        const stock = Number(label.match(/Stock: (\d+)/)?.[1] ?? 0);
        if (stock > chosenStock) {
          chosenStock = stock;
          chosenIndex = i;
        }
      }
      const productResult = productResults.nth(chosenIndex);
      const partName = ((await productResult.getAttribute('aria-label')) ?? '').split(',')[0] ?? '';
      expect(partName).not.toBe('');
      await productResult.click();
      await expect(createDialog.getByRole('table').first()).toContainText(partName);

      await createDialog.getByRole('button', { name: 'Crear Cotización' }).click();
      await expect(page.getByText('Cotización creada exitosamente').first()).toBeVisible({ timeout: 20000 });

      const quotationRow = page.locator('tbody tr').filter({ hasText: customerName }).first();
      await expect(quotationRow).toBeVisible({ timeout: 15000 });

      // 3. DRAFT -> SENT desde la acción de la fila.
      await quotationRow.getByRole('button', { name: /Enviar cotización/ }).click();
      await expect(page.getByText('Estado actualizado').first()).toBeVisible({ timeout: 15000 });
      await expect(quotationRow.getByText('Enviada', { exact: true })).toBeVisible({ timeout: 15000 });

      // 4. SENT -> ACCEPTED desde el detalle.
      await quotationRow.getByRole('button', { name: /Ver cotización/ }).click();
      const detailDialog = page.getByRole('dialog');
      await expect(detailDialog).toBeVisible({ timeout: 15000 });
      await detailDialog.getByRole('button', { name: 'Aceptada', exact: true }).click();
      await expect(page.getByText('Estado actualizado').first()).toBeVisible({ timeout: 15000 });
      // El modal conserva el estado SENT en memoria: cerrar y reabrir.
      await detailDialog.getByRole('button', { name: 'Cerrar modal' }).click();

      await expect(quotationRow.getByText('Aceptada', { exact: true })).toBeVisible({ timeout: 15000 });

      // 5. ACCEPTED -> venta POS (pago en efectivo precargado por el total).
      await quotationRow.getByRole('button', { name: /Convertir cotización/ }).click();
      await expect(detailDialog).toBeVisible({ timeout: 15000 });
      await detailDialog.getByRole('button', { name: 'Convertir a Venta' }).click();

      const convertDialog = page.getByRole('dialog').filter({ hasText: 'Convertir a Venta' });
      await expect(convertDialog).toBeVisible({ timeout: 15000 });
      await expect(convertDialog.getByText('Efectivo').first()).toBeVisible();
      await convertDialog.getByRole('button', { name: 'Confirmar Venta' }).click();

      await expect(page.getByText('Cotización convertida a venta exitosamente').first()).toBeVisible({
        timeout: 20000,
      });
      saleCreated = true;

      // 6. La cotización queda CONVERTED (verificado con filtros de servidor).
      await expect(quotationRow.getByText('Convertida', { exact: true })).toBeVisible({
        timeout: 15000,
      });
      await page.goto(
        `/dashboard/pos/quotations?status=CONVERTED&search=${encodeURIComponent(customerName)}`
      );
      const convertedRow = page.locator('tbody tr').filter({ hasText: customerName }).first();
      await expect(convertedRow).toContainText('Convertida', { timeout: 15000 });

      // 7. La venta aparece en el historial POS con pago en efectivo.
      await page.goto(`/dashboard/pos/history?search=${encodeURIComponent(customerName)}`);
      const saleRow = page.locator('tbody tr').filter({ hasText: customerName }).first();
      await expect(saleRow).toBeVisible({ timeout: 15000 });
      await expect(saleRow).toContainText('Completada');
      await saleRow.getByRole('button', { name: 'Ver', exact: true }).click();
      const saleDialog = page.getByRole('dialog');
      await expect(saleDialog).toBeVisible({ timeout: 15000 });
      await expect(saleDialog.getByText('Efectivo').first()).toBeVisible();
      await saleDialog.getByRole('button', { name: 'Cerrar', exact: true }).click();
    } finally {
      // Limpieza best-effort: anular la venta restaura el stock (trigger).
      // La cotización CONVERTED no se puede borrar por diseño del dominio.
      if (saleCreated) {
        try {
          await page.goto(`/dashboard/pos/history?search=${encodeURIComponent(customerName)}`);
          const saleRow = page.locator('tbody tr').filter({ hasText: customerName }).first();
          if (await saleRow.isVisible().catch(() => false)) {
            await saleRow.getByRole('button', { name: 'Anular', exact: true }).click();
            await page.locator('#void-reason').fill(`Limpieza E2E ${runId}`);
            await page.getByRole('button', { name: 'Anular Venta', exact: true }).click();
            await expect(page.getByText(/anulada exitosamente/i)).toBeVisible({ timeout: 15000 });
          }
        } catch {
          // La limpieza no debe ocultar el resultado real del flujo.
        }
      }
    }

    const nonHydrationPageErrors = monitors.pageErrors.filter(
      (msg) =>
        !msg.includes('Hydration failed') &&
        !msg.includes('hydration-mismatch') &&
        !msg.includes('Minified React error #418')
    );
    expect(nonHydrationPageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });
});
