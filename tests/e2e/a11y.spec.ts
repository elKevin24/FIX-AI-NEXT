import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { AUTH_STATES } from './helpers/qa-helpers';

const PUBLIC_ROUTES = ['/', '/login', '/tickets/status'];
const PROTECTED_ROUTES = [
  '/dashboard',
  '/dashboard/tickets',
  '/dashboard/invoices',
  '/dashboard/customers',
  '/dashboard/parts',
];

test.describe('Accesibilidad WCAG AA (@axe-core/playwright)', () => {
  for (const route of PUBLIC_ROUTES) {
    test(`pantalla pública ${route} sin violaciones críticas o serias`, async ({ page }) => {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      const blockers = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(blockers, JSON.stringify(blockers, null, 2)).toEqual([]);
    });
  }
});

test.describe('Accesibilidad WCAG AA en rutas autenticadas', () => {
  test.use({ storageState: AUTH_STATES.t1Admin });

  for (const route of PROTECTED_ROUTES) {
    test(`pantalla autenticada ${route} sin violaciones críticas o serias`, async ({ page }) => {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      const blockers = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(blockers, JSON.stringify(blockers, null, 2)).toEqual([]);
    });
  }
});
