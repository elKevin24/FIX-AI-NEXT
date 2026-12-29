import { test, expect } from '@playwright/test';
import { AUTH_STATES, attachRuntimeMonitors } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

// PNG 1x1 válido en memoria para adjuntos de evidencia fotográfica
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

test.describe('Full Ticket Lifecycle', () => {
  test('should complete full lifecycle from creation and fuzzy search to delivery and payment', async ({ page }) => {
    test.setTimeout(120000);
    const monitors = attachRuntimeMonitors(page);

    const timestamp = Date.now();
    const customerName = `E2E Lifecycle ${timestamp}`;
    const ticketTitle = `Pantalla Rota ${timestamp}`;

    // ── 1. Create Ticket ──
    await page.goto('/dashboard/tickets/create');
    await expect(page.locator('h1')).toContainText('Nuevo Ticket');

    await page.fill('input[placeholder="Nombre, Teléfono o Email..."]', customerName);
    const createCustomerBtn = page.locator('button:has-text("Crear Nuevo Cliente")');
    await expect(createCustomerBtn).toBeVisible({ timeout: 10000 });
    await createCustomerBtn.click();

    await page.fill('input[placeholder*="Pantalla Rota"]', ticketTitle);
    await page.fill('textarea[placeholder*="Describe los síntomas"]', 'Pantalla estrellada, táctil no responde en la parte inferior.');
    await page.fill('input[placeholder="Ej: iPhone 13 Pro"]', 'Samsung Galaxy S25');
    await page.fill('input[placeholder="SN-1234..."]', `SN-${timestamp}`);

    await page.click('button[type="submit"]:has-text("Registrar Orden de Servicio")');
    await expect(page).toHaveURL(/\/dashboard\/tickets$/, { timeout: 20000 });

    // ── 2. Fuzzy search for the new ticket and open it ──
    await page.goto(`/dashboard/tickets?search=${encodeURIComponent(ticketTitle)}`);
    await expect(page.locator(`text=${ticketTitle}`).first()).toBeVisible({ timeout: 10000 });

    const firstLink = page.locator('a:has-text("Detalle"), a:has-text("Ver Detalles")').first();
    await expect(firstLink).toBeVisible({ timeout: 10000 });
    await firstLink.click();

    // Assert duro (#121): sin fallback silencioso que oculte una redirección rota.
    await expect(page).toHaveURL(/\/dashboard\/tickets\/[a-zA-Z0-9-]{36}/, { timeout: 8000 });

    const ticketUrl = page.url();
    const ticketId = ticketUrl.split('/').pop();
    expect(ticketId).toBeTruthy();

    // ── 3. Start Repair (OPEN → IN_PROGRESS) ──
    await page.waitForLoadState('domcontentloaded');
    const startBtn = page.locator('button:has-text("Iniciar Reparación")');
    await expect(startBtn).toBeVisible({ timeout: 10000 });
    await Promise.all([
      page.waitForResponse((res) => res.url().includes(ticketId!) && res.request().method() === 'POST'),
      startBtn.click(),
    ]);
    await page.reload();
    await expect(page.locator('button:has-text("Marcar Resuelto")')).toBeVisible({ timeout: 15000 });

    // ── 4. Add a Part ──
    await page.locator('button:has-text("Agregar Repuesto")').click();
    const partSelect = page.locator('select[name="partId"]');
    await partSelect.waitFor({ state: 'visible' });
    const partOptions = await partSelect.locator('option').all();
    // Assert duro (#121): el ciclo debe ejercitar repuestos reales, no saltarlos en silencio.
    expect(partOptions.length).toBeGreaterThan(1);
    const firstPartValue = await partOptions[1].getAttribute('value');
    expect(firstPartValue).toBeTruthy();
    await partSelect.selectOption(firstPartValue!);
    await page.fill('input[name="quantity"]', '1');
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(partSelect).toBeHidden({ timeout: 10000 });
    await page.reload();

    const approveBtn = page.locator('button:has-text("Aprobar repuestos")');
    // Assert duro (#121): si se agregó un repuesto, la aprobación debe ejercitarse.
    await expect(approveBtn).toBeVisible({ timeout: 10000 });
    await approveBtn.click();
    await expect(approveBtn).toBeHidden({ timeout: 10000 });
    await page.reload();

    // ── 5. Add a Service ──
    await page.getByRole('button', { name: '+ Agregar Servicio' }).click();
    const serviceSelect = page.locator('select[name="serviceId"]');
    await serviceSelect.waitFor({ state: 'visible' });
    const serviceOptions = await serviceSelect.locator('option').all();
    // Assert duro (#121): servicios reales disponibles, sin skip silencioso.
    expect(serviceOptions.length).toBeGreaterThan(1);
    const firstServiceValue = await serviceOptions[1].getAttribute('value');
    expect(firstServiceValue).toBeTruthy();
    await serviceSelect.selectOption(firstServiceValue!);
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(serviceSelect).toBeHidden({ timeout: 10000 });
    await page.reload();

    // ── 6. Add a Note ──
    const noteText = `Diagnóstico completo. Se reemplazó pantalla y se probó funcionalidad. Todo OK. - ${timestamp}`;
    const noteInput = page.locator('textarea[placeholder*="Agregar una nota"]');
    await expect(noteInput).toBeVisible({ timeout: 10000 });
    await noteInput.click();
    await noteInput.fill(noteText);
    const addNoteBtn = page.locator('button:has-text("Agregar Nota")');
    await expect(addNoteBtn).toBeEnabled({ timeout: 10000 });
    await addNoteBtn.click();
    await expect(page.locator(`text=${noteText}`).first()).toBeVisible({ timeout: 10000 });
    await page.reload();
    await expect(page.locator(`text=${noteText}`).first()).toBeVisible({ timeout: 10000 });

    // ── 6b. Upload & Verify Photo Attachment ──
    await expect(page.getByRole('heading', { name: /Adjuntos \(\d+\)/ })).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByRole('button', { name: 'Agregar archivo' })).toBeVisible();

    let uploadedAttachmentId: string | null = null;
    if (process.env['BLOB_READ_WRITE_TOKEN']) {
      const photoName = `evidencia-${timestamp}.png`;
      const uploadResPromise = page.waitForResponse(
        (res) =>
          res.request().method() === 'POST' &&
          new URL(res.url()).pathname === `/api/tickets/${ticketId}/attachments`
      );

      await page.locator('input[type="file"]').setInputFiles({
        name: photoName,
        mimeType: 'image/png',
        buffer: TINY_PNG,
      });

      const uploadRes = await uploadResPromise;
      expect(uploadRes.ok()).toBeTruthy();
      const uploaded = await uploadRes.json();
      uploadedAttachmentId = uploaded.id as string;

      await expect(page.getByTitle(photoName, { exact: true })).toBeVisible({ timeout: 15000 });

      // Verificar descarga vía proxy autenticado (magic bytes PNG)
      const proxyRes = await page.request.get(uploaded.url as string);
      expect(proxyRes.status()).toBe(200);
      expect(proxyRes.headers()['content-type']).toContain('image/png');
      const bodyBuf = await proxyRes.body();
      expect(bodyBuf.subarray(0, 4).toString('hex')).toBe('89504e47');
    }

    // ── 7. Resolve (IN_PROGRESS → RESOLVED) ──
    await page.locator('button:has-text("Marcar Resuelto")').click();
    await page.locator('textarea[placeholder*="Informe de Resolución"], textarea[placeholder*="Describe brevemente"]').first().fill('Reparación completada: pantalla reemplazada, prueba de funcionamiento exitosa.');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes(ticketId!) && res.request().method() === 'POST'),
      page.locator('button:has-text("Marcar como Resuelto")').click(),
    ]);
    await page.reload();
    await expect(page.locator('button:has-text("Entregar y Cerrar")')).toBeVisible({ timeout: 15000 });

    // ── 8. Generate Invoice ──
    // El confirm nativo se migró a ConfirmDialog accesible (#112): hay que confirmar en el diálogo.
    await page.locator('button:has-text("Generar Factura")').click();
    const invoiceDialog = page.getByRole('dialog').filter({ hasText: 'Generar factura' });
    await expect(invoiceDialog).toBeVisible({ timeout: 10000 });
    await invoiceDialog.getByRole('button', { name: 'Generar Factura' }).click();
    await expect(page.locator('a:has-text("Ver Factura")')).toBeVisible({ timeout: 15000 });

    // ── 9. View Invoice ──
    await page.locator('a:has-text("Ver Factura")').click();
    await expect(page).toHaveURL(/\/dashboard\/invoices\//, { timeout: 10000 });

    // ── 10. Register Payment ──
    await page.locator('button:has-text("Registrar Pago")').click();
    await expect(page.locator('button:has-text("Confirmar Pago")')).toBeVisible({ timeout: 5000 });

    const totalLocator = page.locator('div[class*="summaryRow"] span:has-text("TOTAL")');
    const parentRow = totalLocator.locator('..');
    const totalValueSpan = parentRow.locator('span').last();
    const totalText = await totalValueSpan.textContent() || '';
    const totalAmount = parseFloat(totalText.replace(/[^0-9.-]/g, ''));

    // Assert duro (#121): factura con total > 0; nunca registrar pago en silencio sin monto.
    expect(totalAmount).toBeGreaterThan(0);
    await page.locator('input[type="number"]').fill(totalAmount.toString());

    await page.locator('div[class*="modal"] select').selectOption('TRANSFER');
    await page.locator('button:has-text("Confirmar Pago")').click();
    await expect(page.locator('text=PAGADO')).toBeVisible({ timeout: 10000 });

    // ── 11. Return to ticket & Deliver and Close (RESOLVED → CLOSED) ──
    await page.goto(`/dashboard/tickets/${ticketId}`, { waitUntil: 'load' });
    await page.locator('button:has-text("Entregar y Cerrar")').click();
    await expect(page.locator('a:has-text("Comprobante de Entrega")')).toBeVisible({ timeout: 10000 });
    await page.reload();
    await expect(page.locator('a:has-text("Comprobante de Entrega")')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('a:has-text("Ver Factura")')).toBeVisible();

    if (uploadedAttachmentId) {
      await page.request.delete(
        `/api/tickets/${ticketId}/attachments?attachmentId=${uploadedAttachmentId}`
      );
    }

    expect(monitors.pageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });
});
