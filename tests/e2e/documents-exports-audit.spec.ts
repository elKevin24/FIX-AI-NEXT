import { test, expect } from '@playwright/test';
import { AUTH_STATES, attachRuntimeMonitors } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

// Minimal valid 1x1 PNG buffer (with PNG magic header 89 50 4E 47)
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

test.describe('Documents, PDFs, Exports, Vercel Blob Attachments, Print Views & Audit Logs', () => {
  test('should upload and delete real attachment via Vercel Blob and download valid PDFs and exports', async ({ page, browser }) => {
    test.setTimeout(90000);
    const monitors = attachRuntimeMonitors(page);

    // 1. Get a real ticket ID
    const ticketsRes = await page.request.get('/api/tickets');
    expect(ticketsRes.ok()).toBeTruthy();
    const ticketsBody = await ticketsRes.json();
    const tickets = Array.isArray(ticketsBody) ? ticketsBody : ticketsBody.tickets || [];
    expect(tickets.length).toBeGreaterThan(0);
    const ticketId = tickets[0].id as string;

    // 2. Upload PNG attachment to Vercel Blob and clean it up in finally.
    // Sin BLOB_READ_WRITE_TOKEN (CI/self-host) el endpoint responde 503,
    // así que el flujo de Blob solo se valida cuando hay storage configurado.
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      test.info().annotations.push({
        type: 'blob-upload-skipped',
        description: 'BLOB_READ_WRITE_TOKEN no configurado',
      });
    } else {
      let attachmentId: string | null = null;
      try {
        const uploadRes = await page.request.post(`/api/tickets/${ticketId}/attachments`, {
          multipart: {
            file: {
              name: 'qa-e2e-test.png',
              mimeType: 'image/png',
              buffer: TINY_PNG,
            },
          },
        });
        expect(uploadRes.ok()).toBeTruthy();
        const uploaded = await uploadRes.json();
        attachmentId = uploaded.id;
        expect(uploaded.url).toBeTruthy();
        expect(uploaded.url).toMatch(/^\/api\/tickets\//);

        const authDownloadRes = await page.request.get(uploaded.url);
        expect(authDownloadRes.status()).toBe(200);
        expect(authDownloadRes.headers()['content-type']).toContain('image/png');

        const anonContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
        try {
          const unauthDownloadRes = await anonContext.request.get(uploaded.url);
          expect(unauthDownloadRes.status()).toBe(401);
        } finally {
          await anonContext.close();
        }
      } finally {
        if (attachmentId) {
          const delRes = await page.request.delete(`/api/tickets/${ticketId}/attachments`, {
            data: { attachmentId },
          });
          expect(delRes.ok()).toBeTruthy();
        }
      }
    }

    // 3. Validate Ticket PDFs (HTTP 200, application/pdf, %PDF magic bytes)
    for (const pdfPath of [
      `/api/tickets/${ticketId}/pdf/work-order`,
      `/api/tickets/${ticketId}/pdf/half-letter`,
    ]) {
      const pdfRes = await page.request.get(pdfPath);
      expect(pdfRes.status()).toBe(200);
      expect(pdfRes.headers()['content-type']).toContain('application/pdf');
      const buf = await pdfRes.body();
      expect(buf.byteLength).toBeGreaterThan(100);
      expect(buf.subarray(0, 4).toString('utf8')).toBe('%PDF');
    }

    const closedTicket = tickets.find((t: any) => t.status === 'RESOLVED' || t.status === 'CLOSED');
    const deliveryRes = await page.request.get(`/api/tickets/${(closedTicket || tickets[0]).id}/pdf/delivery-receipt`);
    if (closedTicket) {
      expect(deliveryRes.status()).toBe(200);
      expect(deliveryRes.headers()['content-type']).toContain('application/pdf');
    } else {
      expect([200, 400]).toContain(deliveryRes.status());
    }

    // 4. Validate Exports
    for (const exportPath of [
      '/api/export/inventory',
      '/api/export/quotations',
      '/api/export/sales',
      '/api/export/tickets',
    ]) {
      const expRes = await page.request.get(exportPath);
      expect(expRes.status()).toBe(200);
      const buf = await expRes.body();
      expect(buf.byteLength).toBeGreaterThan(0);
    }

    // 5. Validate Print Views & QR Code
    await page.goto(`/dashboard/tickets/${ticketId}/ticket80mm`);
    await expect(page.locator('svg[role="img"], img, canvas').first()).toBeVisible({ timeout: 10000 });

    await page.goto(`/dashboard/tickets/${ticketId}/print-half-letter`);
    await expect(page.locator('body')).toContainText(/ORDEN DE SERVICIO|RECIBO|FIX/i);

    // 6. Validate Audit Logs & Global Search
    await page.goto('/dashboard/admin/audit-logs');
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });

    await page.goto('/dashboard/search?q=Laptop');
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });

    expect(monitors.pageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });

  test('BUG-07: print-half-letter should render a QR code like ticket80mm', async ({ page }) => {
    const ticketsRes = await page.request.get('/api/tickets');
    const ticketsBody = await ticketsRes.json();
    const tickets = Array.isArray(ticketsBody) ? ticketsBody : ticketsBody.tickets || [];
    const ticketId = tickets[0].id as string;

    await page.goto(`/dashboard/tickets/${ticketId}/print-half-letter`);
    await expect(page.locator('svg[role="img"][aria-label*="QR"], img[alt*="QR"], canvas').first()).toBeVisible();
  });
});
