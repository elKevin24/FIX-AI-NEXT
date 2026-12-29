import { test, expect, type Page } from '@playwright/test';
import { AUTH_STATES, attachRuntimeMonitors } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

// PNG 1x1 válido en memoria (mismo buffer que documents-exports-audit.spec.ts).
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

async function getFirstTicketId(page: Page): Promise<string> {
  const res = await page.request.get('/api/tickets');
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const tickets = Array.isArray(body) ? body : body.tickets || [];
  expect(tickets.length).toBeGreaterThan(0);
  return tickets[0].id as string;
}

test.describe('Adjuntos de ticket (Vercel Blob + proxy autenticado)', () => {
  test('muestra la sección de adjuntos en el detalle del ticket', async ({ page }) => {
    const monitors = attachRuntimeMonitors(page);
    const ticketId = await getFirstTicketId(page);

    await page.goto(`/dashboard/tickets/${ticketId}`);

    await expect(page.getByRole('heading', { name: /Adjuntos \(\d+\)/ })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByRole('button', { name: 'Agregar archivo' })).toBeVisible();

    expect(monitors.pageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });

  test('sube, lista, descarga y elimina un adjunto PNG', async ({ page }) => {
    // Igual que en documents-exports-audit.spec.ts: sin Blob configurado la
    // subida real no puede validarse (el endpoint responde 503 en producción).
    test.skip(
      !process.env['BLOB_READ_WRITE_TOKEN'],
      'BLOB_READ_WRITE_TOKEN no configurado: no se puede validar la subida real a Vercel Blob'
    );
    test.setTimeout(120000);

    const monitors = attachRuntimeMonitors(page);
    const ticketId = await getFirstTicketId(page);
    const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const filename = `qa-e2e-${runId}.png`;

    await page.goto(`/dashboard/tickets/${ticketId}`);
    await expect(page.getByRole('heading', { name: /Adjuntos \(\d+\)/ })).toBeVisible({
      timeout: 15000,
    });

    let attachmentId: string | null = null;
    let deleted = false;
    try {
      // 1. Subida por UI (input file oculto de AttachmentsSection).
      const uploadResponsePromise = page.waitForResponse(
        (res) =>
          res.request().method() === 'POST' &&
          new URL(res.url()).pathname === `/api/tickets/${ticketId}/attachments`
      );

      await page.locator('input[type="file"]').setInputFiles({
        name: filename,
        mimeType: 'image/png',
        buffer: TINY_PNG,
      });

      const uploadResponse = await uploadResponsePromise;
      expect(uploadResponse.ok()).toBeTruthy();
      const uploaded = await uploadResponse.json();
      attachmentId = uploaded.id as string;
      expect(uploaded.url).toBe(`/api/tickets/${ticketId}/attachments/${attachmentId}`);

      await expect(page.getByText('Archivo adjuntado correctamente')).toBeVisible({
        timeout: 10000,
      });

      // 2. Aparece en la lista tras router.refresh().
      await expect(page.getByTitle(filename, { exact: true })).toBeVisible({ timeout: 15000 });

      // 3. Descarga por el proxy autenticado (nunca la URL cruda del blob).
      const downloadRes = await page.request.get(uploaded.url as string);
      expect(downloadRes.status()).toBe(200);
      expect(downloadRes.headers()['content-type']).toContain('image/png');
      const downloaded = await downloadRes.body();
      expect(downloaded.subarray(0, 4).toString('hex')).toBe('89504e47');

      // 4. Borrado por UI con diálogo de confirmación.
      const card = page
        .locator('div')
        .filter({ has: page.getByTitle(filename, { exact: true }) })
        .filter({ has: page.getByRole('button', { name: 'Eliminar adjunto' }) })
        .last();
      await card.getByRole('button', { name: 'Eliminar adjunto' }).click();

      const dialog = page
        .getByRole('dialog')
        .filter({ has: page.getByRole('heading', { name: 'Eliminar Adjunto' }) });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Eliminar', exact: true }).click();

      await expect(page.getByText('Archivo eliminado')).toBeVisible({ timeout: 10000 });
      await expect(page.getByTitle(filename, { exact: true })).toHaveCount(0, {
        timeout: 15000,
      });
      deleted = true;
    } finally {
      // Limpieza si la UI falló a mitad: no dejar adjuntos huérfanos en el ticket.
      if (attachmentId && !deleted) {
        await page.request.delete(
          `/api/tickets/${ticketId}/attachments?attachmentId=${attachmentId}`
        );
      }
    }

    expect(monitors.pageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });
});
