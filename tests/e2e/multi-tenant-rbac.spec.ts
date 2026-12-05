import { test, expect } from '@playwright/test';
import { AUTH_STATES, attachRuntimeMonitors } from './helpers/qa-helpers';

test.describe('Multi-Tenant Isolation (IDOR) & RBAC Matrix', () => {
  test('Tenant 1 Admin cannot access Tenant 2 tickets, customers, parts, or API endpoints', async ({ browser }) => {
    // 1. Discover real Tenant 2 IDs using Tenant 2 Admin context
    const t2Context = await browser.newContext({ storageState: AUTH_STATES.t2Admin });
    const t2TicketsRes = await t2Context.request.get('/api/tickets');
    expect(t2TicketsRes.ok()).toBeTruthy();
    const t2TicketsBody = await t2TicketsRes.json();
    const t2Tickets = Array.isArray(t2TicketsBody) ? t2TicketsBody : t2TicketsBody.tickets || [];
    expect(t2Tickets.length).toBeGreaterThan(0);
    const t2TicketId = t2Tickets[0].id as string;

    const t2CustomersRes = await t2Context.request.get('/api/customers');
    expect(t2CustomersRes.ok()).toBeTruthy();
    const t2CustomersBody = await t2CustomersRes.json();
    const t2Customers = Array.isArray(t2CustomersBody) ? t2CustomersBody : t2CustomersBody.customers || [];
    expect(t2Customers.length).toBeGreaterThan(0);
    const t2CustomerId = t2Customers[0].id as string;
    const t2CustomerName = t2Customers[0].name as string;

    const t2UsersRes = await t2Context.request.get('/api/users');
    expect(t2UsersRes.ok()).toBeTruthy();
    const t2UsersBody = await t2UsersRes.json();
    const t2Users = Array.isArray(t2UsersBody) ? t2UsersBody : t2UsersBody.users || [];
    expect(t2Users.length).toBeGreaterThan(0);
    const t2UserId = t2Users[0].id as string;

    await t2Context.close();

    // 2. Attempt Cross-Tenant access as Tenant 1 Admin
    const t1Context = await browser.newContext({ storageState: AUTH_STATES.t1Admin });
    const page = await t1Context.newPage();
    const monitors = attachRuntimeMonitors(page);

    // API IDOR checks must return 404 (not 200 and not 500)
    const apiTicketRes = await t1Context.request.get(`/api/tickets/${t2TicketId}`);
    expect(apiTicketRes.status()).toBe(404);

    const apiCustomerRes = await t1Context.request.get(`/api/customers/${t2CustomerId}`);
    expect(apiCustomerRes.status()).toBe(404);

    const apiUserRes = await t1Context.request.get(`/api/users/${t2UserId}`);
    expect(apiUserRes.status()).toBe(404);

    // UI IDOR checks must block/404/redirect without leaking Tenant 2 data
    const ticketPageRes = await page.goto(`/dashboard/tickets/${t2TicketId}`);
    expect([200, 404]).toContain(ticketPageRes?.status() ?? 404);
    const ticketBody = await page.locator('body').innerText().catch(() => '');
    expect(ticketBody).not.toContain(t2Tickets[0].title);
    expect(ticketBody).not.toContain('TechRepair Pro');

    const custPageRes = await page.goto(`/dashboard/customers/${t2CustomerId}/edit`);
    expect([200, 404]).toContain(custPageRes?.status() ?? 404);
    const custBody = await page.locator('body').innerText().catch(() => '');
    expect(custBody).not.toContain(t2CustomerName);

    expect(monitors.http5xx).toEqual([]);
    await t1Context.close();
  });

  test('RBAC matrix enforces access for SUPER_ADMIN, ADMIN, MANAGER, TECHNICIAN, and VIEWER', async ({ browser }) => {
    test.setTimeout(90000);
    const matrix = [
      { role: 'superAdmin', state: AUTH_STATES.superAdmin, allow: ['/dashboard/reports', '/dashboard/users', '/dashboard/settings/business', '/dashboard/admin/audit-logs'], deny: [] as string[] },
      { role: 't1Admin', state: AUTH_STATES.t1Admin, allow: ['/dashboard/reports', '/dashboard/users', '/dashboard/settings/business', '/dashboard/cash-register', '/dashboard/pos'], deny: [] as string[] },
      { role: 't1Manager', state: AUTH_STATES.t1Manager, allow: ['/dashboard/users', '/dashboard/pos'], deny: [] as string[] },
      { role: 't1Tech', state: AUTH_STATES.t1Tech, allow: ['/dashboard/tickets', '/dashboard/tickets/pool'], deny: ['/dashboard/reports', '/dashboard/users'] },
      { role: 't1Viewer', state: AUTH_STATES.t1Viewer, allow: ['/dashboard/tickets', '/dashboard/customers'], deny: ['/dashboard/users'] },
    ] as const;

    for (const entry of matrix) {
      const context = await browser.newContext({ storageState: entry.state });
      const page = await context.newPage();

      for (const route of entry.allow) {
        const res = await page.goto(route);
        expect(res?.status()).toBeLessThan(500);
        await expect(page).not.toHaveURL(/\/login/);
      }

      for (const route of entry.deny) {
        await page.goto(route, { waitUntil: 'networkidle' });
        const currentUrl = page.url();
        const isRedirected = !currentUrl.includes(route);
        if (!isRedirected) {
          const errorBoundary = await page.getByText(/Ocurrió un error al procesar esta sección/i).isVisible().catch(() => false);
          if (errorBoundary) {
            throw new Error(`Error boundary rendered on denied route ${route} for role ${entry.role}`);
          }
          await expect(
            page.getByText(/Acceso denegado|No tienes permiso|No tienes permisos|Unauthorized|Permisos insuficientes/i).first()
          ).toBeVisible({ timeout: 10000 });
        }
      }

      await context.close();
    }
  });

  test.fixme('BUG-06: MANAGER and VIEWER should not crash /dashboard/reports (getReportData throws uncaught Error)', async ({ browser }) => {
    for (const state of [AUTH_STATES.t1Manager, AUTH_STATES.t1Viewer]) {
      const context = await browser.newContext({ storageState: state });
      const page = await context.newPage();
      const res = await page.goto('/dashboard/reports');
      expect(res?.status()).toBeLessThan(500);
      await expect(page.getByText(/Ocurrió un error al procesar esta sección/i)).toBeHidden();
      await context.close();
    }
  });

  test.fixme('BUG-09: MANAGER, TECHNICIAN, and VIEWER should be denied access to /dashboard/settings/business (missing canManageTenantSettings check)', async ({ browser }) => {
    for (const state of [AUTH_STATES.t1Manager, AUTH_STATES.t1Tech, AUTH_STATES.t1Viewer]) {
      const context = await browser.newContext({ storageState: state });
      const page = await context.newPage();
      await page.goto('/dashboard/settings/business');
      await expect(page.getByText(/Acceso denegado|No tienes permiso|Unauthorized/i).first()).toBeVisible();
      await context.close();
    }
  });

  test('Secondary auth pages render cleanly (/forgot-password, /reset-password, /dashboard/profile/change-password)', async ({ browser }) => {
    const anonContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const anonPage = await anonContext.newPage();
    const anonMonitors = attachRuntimeMonitors(anonPage);

    await anonPage.goto('/forgot-password');
    await expect(anonPage.locator('input[type="email"]')).toBeVisible({ timeout: 10000 });
    await anonPage.fill('input[type="email"]', `qa-${Date.now()}@example.invalid`);
    await anonPage.click('button[type="submit"]');
    await expect(anonPage.getByText(/Si el correo corresponde|recibirás/i).first()).toBeVisible({ timeout: 15000 });

    await anonPage.goto('/reset-password?token=invalid-token&email=qa@example.invalid');
    await expect(anonPage.locator('body')).toBeVisible();
    expect(anonMonitors.http5xx).toEqual([]);
    await anonContext.close();

    const adminContext = await browser.newContext({ storageState: AUTH_STATES.t1Admin });
    const adminPage = await adminContext.newPage();
    const adminMonitors = attachRuntimeMonitors(adminPage);

    await adminPage.goto('/dashboard/profile/change-password');
    await expect(adminPage.locator('input[type="password"]').first()).toBeVisible({ timeout: 10000 });
    expect(adminMonitors.http5xx).toEqual([]);
    await adminContext.close();
  });
});
