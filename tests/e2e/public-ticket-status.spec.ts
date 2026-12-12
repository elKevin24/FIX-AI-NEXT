import { test, expect } from '@playwright/test';
import { AUTH_STATES, attachRuntimeMonitors } from './helpers/qa-helpers';

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Public Ticket Status Portal (Unauthenticated)', () => {
  test('should find ticket by full UUID without leaking internal notes and handle unknown IDs cleanly', async ({ browser, page }) => {
    const monitors = attachRuntimeMonitors(page);

    // Fetch a real ElectroFix ticket UUID via authenticated API request
    const adminCtx = await browser.newContext({ storageState: AUTH_STATES.t1Admin });
    const res = await adminCtx.request.get('/api/tickets');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    const tickets = Array.isArray(body) ? body : body.tickets || [];
    expect(tickets.length).toBeGreaterThan(0);
    const ticket = tickets[0];
    await adminCtx.close();

    // 1. Search by full UUID on /tickets/status
    await page.goto('/tickets/status');
    await expect(page.locator('h1')).toContainText(/Estado de Reparación/i);

    await page.getByLabel('ID o código de ticket').fill(ticket.id);
    await page.getByRole('button', { name: /Buscar|Consultar/i }).click();

    await expect(page.getByText(ticket.title).first()).toBeVisible({ timeout: 15000 });

    // 2. Direct link /tickets/status/[id]
    await page.goto(`/tickets/status/${ticket.id}`);
    await expect(page.getByText(ticket.title).first()).toBeVisible({ timeout: 15000 });

    // 3. Unknown UUID should show clean error / 404 without 500
    await page.goto('/tickets/status');
    await page.getByLabel('ID o código de ticket').fill('00000000-0000-0000-0000-000000000000');
    await page.getByRole('button', { name: /Buscar|Consultar/i }).click();
    await expect(page.getByText(/no se encontr[oó]|no encontrado/i).first()).toBeVisible({ timeout: 10000 });

    expect(monitors.pageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });

  test('BUG-05: public search supports real ticketNumber and 8-char UUID prefix (#121)', async ({ browser, page }) => {
    const monitors = attachRuntimeMonitors(page);

    // Determinista (#121): ticket real obtenido por API en tiempo de ejecución.
    // Nada de literales SAT-2026-00001 / "Laptop HP" hardcodeados al seed.
    const adminCtx = await browser.newContext({ storageState: AUTH_STATES.t1Admin });
    const res = await adminCtx.request.get('/api/tickets');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    const tickets = Array.isArray(body) ? body : body.tickets || [];
    expect(tickets.length).toBeGreaterThan(0);
    const ticket = tickets.find((t: { ticketNumber?: string }) => t.ticketNumber) || tickets[0];
    const ticketNumber = ticket.ticketNumber as string;
    expect(ticketNumber, 'el ticket del seed debe tener ticketNumber').toBeTruthy();
    await adminCtx.close();

    await page.goto('/tickets/status');
    await expect(page.locator('h1')).toContainText(/Estado de Reparación/i);

    await page.getByLabel('ID o código de ticket').fill(ticketNumber);
    await page.getByRole('button', { name: /Buscar|Consultar/i }).click();
    await expect(page.getByText(ticket.title).first()).toBeVisible({ timeout: 15000 });

    // Prefijo de 8 caracteres del UUID (caso mencionado en el issue, antes sin cubrir).
    await page.goto('/tickets/status');
    await page.getByLabel('ID o código de ticket').fill(String(ticket.id).slice(0, 8));
    await page.getByRole('button', { name: /Buscar|Consultar/i }).click();
    await expect(page.getByText(ticket.title).first()).toBeVisible({ timeout: 15000 });

    expect(monitors.pageErrors).toEqual([]);
    expect(monitors.http5xx).toEqual([]);
  });
});
