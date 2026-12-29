import { test, expect } from '@playwright/test';
import { AUTH_STATES, attachRuntimeMonitors } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

// PNG 1x1 válido en memoria para simular evidencia fotográfica del equipo
const SAMPLE_PHOTO_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

test.describe('Ticket Main Flow with Photos (E2E from scratch)', () => {
  test('crea ticket con datos completos, adjunta foto, repara, factura, paga y entrega', async ({ page, browser }) => {
    test.setTimeout(120000);
    const monitors = attachRuntimeMonitors(page);

    const ts = Date.now();
    const customerName = `Cliente Foto ${ts}`;
    const ticketTitle = `Laptop Sin Video ${ts}`;
    const photoName = `ingreso-equipo-${ts}.png`;

    // 1. Crear cliente y ticket con datos completos de ingreso
    await page.goto('/dashboard/tickets/create');
    await expect(page.locator('h1')).toContainText('Nuevo Ticket');

    await page.fill('input[placeholder="Nombre, Teléfono o Email..."]', customerName);
    const createCustomerBtn = page.locator('button:has-text("Crear Nuevo Cliente")');
    await expect(createCustomerBtn).toBeVisible({ timeout: 10000 });
    await createCustomerBtn.click();

    await page.fill('input[placeholder*="Pantalla Rota"]', ticketTitle);
    await page.fill(
      'textarea[placeholder*="Describe los síntomas"]',
      'Equipo enciende LEDs pero no da imagen en pantalla ni por HDMI.'
    );
    await page.fill('input[placeholder="Ej: iPhone 13 Pro"]', 'Dell XPS 15 9520');
    await page.fill('input[placeholder="SN-1234..."]', `SN-DELL-${ts}`);

    const accessoriesInput = page.locator('input[name="accessories"], textarea[name="accessories"]');
    if ((await accessoriesInput.count()) > 0) {
      await accessoriesInput.first().fill('Cargador USB-C original y funda');
    }
    const checkInInput = page.locator('textarea[name="checkInNotes"], input[name="checkInNotes"]');
    if ((await checkInInput.count()) > 0) {
      await checkInInput.first().fill('Rayón leve en tapa superior al ingreso.');
    }

    await page.click('button[type="submit"]:has-text("Registrar Orden de Servicio")');
    await expect(page).toHaveURL(/\/dashboard\/tickets$/, { timeout: 20000 });

    // 2. Buscar el ticket y abrir su detalle
    await page.goto(`/dashboard/tickets?search=${encodeURIComponent(ticketTitle)}`);
    await expect(page.locator(`text=${ticketTitle}`).first()).toBeVisible({ timeout: 10000 });
    await page.locator('a:has-text("Detalle"), a:has-text("Ver Detalles")').first().click();
    await expect(page).toHaveURL(/\/dashboard\/tickets\/[a-zA-Z0-9-]{36}/, { timeout: 10000 });

    const ticketId = page.url().split('/').pop()!;
    expect(ticketId).toBeTruthy();

    // 3. Iniciar reparación (OPEN -> IN_PROGRESS) via Server Action updateTicketStatus
    await page.waitForLoadState('domcontentloaded');
    const startBtn = page.locator('button:has-text("Iniciar Reparación")');
    await expect(startBtn).toBeVisible({ timeout: 10000 });
    await startBtn.click();
    await expect(page.locator('button:has-text("Marcar Resuelto")')).toBeVisible({ timeout: 15000 });
    await page.reload();
    await expect(page.locator('button:has-text("Marcar Resuelto")')).toBeVisible({ timeout: 15000 });

    // 4. Subir y validar evidencia fotográfica (si BLOB_READ_WRITE_TOKEN está configurado)
    await expect(page.getByRole('heading', { name: /Adjuntos \(\d+\)/ })).toBeVisible({
      timeout: 10000,
    });
    const addFileBtn = page.getByRole('button', { name: 'Agregar archivo' });
    await expect(addFileBtn).toBeVisible();

    let attachmentId: string | null = null;
    if (process.env['BLOB_READ_WRITE_TOKEN']) {
      const uploadPromise = page.waitForResponse(
        (res) =>
          res.request().method() === 'POST' &&
          new URL(res.url()).pathname === `/api/tickets/${ticketId}/attachments`
      );

      await page.locator('input[type="file"]').setInputFiles({
        name: photoName,
        mimeType: 'image/png',
        buffer: SAMPLE_PHOTO_PNG,
      });

      const uploadRes = await uploadPromise;
      expect(uploadRes.ok()).toBeTruthy();
      const uploaded = await uploadRes.json();
      attachmentId = uploaded.id as string;

      await expect(page.getByTitle(photoName, { exact: true })).toBeVisible({ timeout: 15000 });

      // Descargar por el proxy autenticado y validar cabecera + magic bytes PNG
      const proxyRes = await page.request.get(uploaded.url as string);
      expect(proxyRes.status()).toBe(200);
      expect(proxyRes.headers()['content-type']).toContain('image/png');
      const imgBytes = await proxyRes.body();
      expect(imgBytes.subarray(0, 4).toString('hex')).toBe('89504e47');

      // Verificar aislamiento cross-tenant: Tenant 2 no puede descargar la foto
      const t2Context = await browser.newContext({ storageState: AUTH_STATES.t2Admin });
      try {
        const crossTenantRes = await t2Context.request.get(uploaded.url as string);
        expect([403, 404]).toContain(crossTenantRes.status());
      } finally {
        await t2Context.close();
      }
    }

    // 5. Agregar repuesto + aprobar, servicio y nota técnica
    await page.locator('button:has-text("Agregar Repuesto")').click();
    const partSelect = page.locator('select[name="partId"]');
    await partSelect.waitFor({ state: 'visible' });
    const partOptions = await partSelect.locator('option').all();
    expect(partOptions.length).toBeGreaterThan(1);
    const firstPartId = await partOptions[1].getAttribute('value');
    await partSelect.selectOption(firstPartId!);
    await page.fill('input[name="quantity"]', '1');
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(partSelect).toBeHidden({ timeout: 10000 });
    await page.reload();

    const approveBtn = page.locator('button:has-text("Aprobar repuestos")');
    await expect(approveBtn).toBeVisible({ timeout: 10000 });
    await approveBtn.click();
    await expect(approveBtn).toBeHidden({ timeout: 10000 });
    await page.reload();

    await page.getByRole('button', { name: '+ Agregar Servicio' }).click();
    const serviceSelect = page.locator('select[name="serviceId"]');
    await serviceSelect.waitFor({ state: 'visible' });
    const serviceOptions = await serviceSelect.locator('option').all();
    expect(serviceOptions.length).toBeGreaterThan(1);
    const firstServiceId = await serviceOptions[1].getAttribute('value');
    await serviceSelect.selectOption(firstServiceId!);
    await page.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(serviceSelect).toBeHidden({ timeout: 10000 });
    await page.reload();

    const noteText = `Diagnóstico y prueba con foto completados (${ts}).`;
    const noteInput = page.locator('textarea[placeholder*="Agregar una nota"]');
    await noteInput.fill(noteText);
    await page.locator('button:has-text("Agregar Nota")').click();
    await expect(page.locator(`text=${noteText}`).first()).toBeVisible({ timeout: 10000 });
    await page.reload();
    await expect(page.locator(`text=${noteText}`).first()).toBeVisible({ timeout: 10000 });

    // 6. Resolver (IN_PROGRESS -> RESOLVED) via Server Action updateTicketStatus
    await page.locator('button:has-text("Marcar Resuelto")').click();
    const resolveTextarea = page
      .locator('textarea[placeholder*="Informe de Resolución"], textarea[placeholder*="Describe brevemente"]')
      .first();
    await resolveTextarea.fill('Limpieza de placa y reemplazo de flex de video.');
    await page.locator('button:has-text("Marcar como Resuelto")').click();
    await expect(resolveTextarea).toBeHidden({ timeout: 15000 });
    await page.reload();
    await expect(page.locator('button:has-text("Entregar y Cerrar")')).toBeVisible({ timeout: 15000 });

    // 7. Facturar y registrar pago
    await page.locator('button:has-text("Generar Factura")').click();
    const invoiceDialog = page.getByRole('dialog').filter({ hasText: 'Generar factura' });
    await expect(invoiceDialog).toBeVisible({ timeout: 10000 });
    await invoiceDialog.getByRole('button', { name: 'Generar Factura' }).click();
    await expect(page.locator('a:has-text("Ver Factura")')).toBeVisible({ timeout: 15000 });

    await page.locator('a:has-text("Ver Factura")').click();
    await expect(page).toHaveURL(/\/dashboard\/invoices\//, { timeout: 10000 });

    await page.locator('button:has-text("Registrar Pago")').click();
    await expect(page.locator('button:has-text("Confirmar Pago")')).toBeVisible({ timeout: 5000 });

    const totalRow = page.locator('div[class*="summaryRow"] span:has-text("TOTAL")').locator('..');
    const totalText = (await totalRow.locator('span').last().textContent()) || '';
    const totalAmount = parseFloat(totalText.replace(/[^0-9.-]/g, ''));
    expect(totalAmount).toBeGreaterThan(0);

    await page.locator('input[type="number"]').fill(totalAmount.toString());
    await page.locator('div[class*="modal"] select').selectOption('TRANSFER');
    await page.locator('button:has-text("Confirmar Pago")').click();
    await expect(page.locator('text=PAGADO')).toBeVisible({ timeout: 10000 });

    // 8. Entregar y cerrar (RESOLVED -> CLOSED) + limpieza de adjunto
    await page.goto(`/dashboard/tickets/${ticketId}`, { waitUntil: 'load' });
    await page.locator('button:has-text("Entregar y Cerrar")').click();
    await expect(page.locator('a:has-text("Comprobante de Entrega")')).toBeVisible({ timeout: 10000 });

    if (attachmentId) {
      await page.request.delete(`/api/tickets/${ticketId}/attachments?attachmentId=${attachmentId}`);
    }

    expect(monitors.pageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });
});
