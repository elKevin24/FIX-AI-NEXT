import { test, expect, type Locator } from '@playwright/test';
import { AUTH_STATES } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

async function countControls(section: Locator) {
  const inputs = await section.locator('input').count();
  const selects = await section.locator('select').count();
  const buttons = await section.locator('button').count();
  return inputs + selects + buttons;
}

test.describe('Miller heuristic UI validation', () => {
  test('Ticket search filters respect 7±2 grouping', async ({ page }) => {
    await page.goto('/dashboard/tickets');
    await expect(page).not.toHaveURL(/\/login/);

    const primary = page.getByRole('region', { name: /Búsqueda y Estado/i });
    await expect(primary).toBeVisible({ timeout: 10000 });
    const primaryCount = await countControls(primary);
    expect(primaryCount).toBeGreaterThan(0);
    expect(primaryCount).toBeLessThanOrEqual(9);

    const toggleAdvanced = page.getByRole('button', { name: /Más Filtros/i });
    if (await toggleAdvanced.isVisible().catch(() => false)) {
      await toggleAdvanced.click();
    }

    const advanced = page.getByRole('region', { name: /Más Filtros/i });
    if (await advanced.isVisible().catch(() => false)) {
      for (const groupName of [/Rango de Fechas/i, /Técnico Asignado/i, /Tipo de Dispositivo/i]) {
        const group = advanced.getByRole('group', { name: groupName });
        if (await group.isVisible().catch(() => false)) {
          const count = await countControls(group);
          expect(count).toBeGreaterThan(0);
          expect(count).toBeLessThanOrEqual(9);
        }
      }
    }
  });

  test('Part search filters respect 7±2 grouping', async ({ page }) => {
    await page.goto('/dashboard/parts');
    await expect(page).not.toHaveURL(/\/login/);

    const primary = page.getByRole('region', { name: /Búsqueda de Partes|Búsqueda/i });
    await expect(primary).toBeVisible({ timeout: 10000 });
    const count = await countControls(primary);
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(9);
  });

  test('Customer search filters respect 7±2 grouping', async ({ page }) => {
    await page.goto('/dashboard/customers');
    await expect(page).not.toHaveURL(/\/login/);

    const searchInput = page.locator('input[placeholder*="Buscar"], input[type="search"]').first();
    await expect(searchInput).toBeVisible({ timeout: 10000 });
    const filterContainer = searchInput.locator('..').locator('..');
    const count = await countControls(filterContainer);
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(9);
  });

  test('Large forms are split into sections ≤9 fields (real customer UUID)', async ({ page }) => {
    const res = await page.request.get('/api/customers');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    const customers = Array.isArray(body) ? body : body.customers || [];
    expect(customers.length).toBeGreaterThan(0);

    const customerId = customers[0].id;
    await page.goto(`/dashboard/customers/${customerId}/edit`);
    await expect(page).not.toHaveURL(/\/login/);

    const form = page.locator('form').first();
    await expect(form).toBeVisible({ timeout: 10000 });
    const groups = await form.locator('section').all();
    if (groups.length > 0) {
      for (const group of groups) {
        const count = await countControls(group);
        expect(count).toBeLessThanOrEqual(9);
      }
    } else {
      const totalControls = await countControls(form);
      expect(totalControls).toBeGreaterThan(0);
      expect(totalControls).toBeLessThanOrEqual(9);
    }
  });
});
