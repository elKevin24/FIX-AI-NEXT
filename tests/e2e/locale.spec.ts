import { test, expect } from '@playwright/test';
import { AUTH_STATES } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

/**
 * i18n ES/EN (F9 en la nomenclatura de la tarea). Es un flujo transversal:
 * no mapea a ninguna fila de la matriz F1-F20 de FLOW_TEST_PLAN.
 *
 * La preferencia efectiva se resuelve cookie → usuario → taller (src/lib/locale.ts),
 * y `updateLocalePreference` escribe en User.locale y TenantSettings.locale.
 * Como esa preferencia es estado compartido del tenant, el test se ejecuta una
 * sola vez (proyecto chromium de escritorio) para que el ciclo ES→EN→ES no
 * compita entre workers de Playwright.
 */
test.describe('i18n: cambio de idioma ES/EN', () => {
  test('cambia a inglés, persiste tras recargar y vuelve a español', async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'chromium',
      'Preferencia de idioma compartida en BD del tenant: se ejecuta una vez para evitar carreras entre proyectos.'
    );
    test.setTimeout(90000);

    await page.goto('/dashboard');

    const switcher = page.getByRole('button', { name: /^(Idioma|Language): (ES|EN)$/ });
    await expect(switcher).toBeVisible({ timeout: 20000 });

    const currentLocale = async (): Promise<'es' | 'en'> => {
      const label = (await switcher.getAttribute('aria-label')) ?? '';
      return /: EN$/.test(label) ? 'en' : 'es';
    };

    // El action remoto es fire-and-forget: se espera su respuesta (RSC con
    // "locale") para no cerrar el contexto con la escritura en BD en vuelo.
    const waitForLocalePersistence = () =>
      page
        .waitForResponse(
          async (res) => {
            if (res.request().method() !== 'POST') return false;
            const body = await res.text().catch(() => '');
            return body.includes('"locale"');
          },
          { timeout: 15000 }
        )
        .catch(() => null);

    const setLocale = async (target: 'es' | 'en') => {
      if ((await currentLocale()) !== target) {
        const persisted = waitForLocalePersistence();
        await switcher.click();
        await persisted;
      }
      await expect(switcher).toHaveAttribute(
        'aria-label',
        target === 'es' ? 'Idioma: ES' : 'Language: EN'
      );
    };

    try {
      // Estado inicial normalizado a ES: una ejecución previa fallida pudo dejar EN.
      await setLocale('es');
      await expect(page.locator('html')).toHaveAttribute('lang', 'es');
      await expect(page.getByRole('link', { name: 'Cambiar contraseña' })).toBeVisible();

      // ES → EN sin recargar: cambia el texto visible del TopNav y del menú.
      // setLocale espera la respuesta del action para que la escritura EN
      // termine antes de restaurar ES (evita respuestas fuera de orden).
      await setLocale('en');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.getByRole('link', { name: 'Change password' })).toBeVisible();

      // Persistencia local: cookie y localStorage NEXT_LOCALE.
      const cookie = (await page.context().cookies()).find((c) => c.name === 'NEXT_LOCALE');
      expect(cookie?.value).toBe('en');
      expect(await page.evaluate(() => window.localStorage.getItem('NEXT_LOCALE'))).toBe('en');

      // Recarga: el servidor resuelve el idioma desde la cookie y renderiza EN.
      await page.reload();
      await expect(switcher).toHaveAttribute('aria-label', 'Language: EN', { timeout: 20000 });
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.getByRole('link', { name: 'Change password' })).toBeVisible();
    } finally {
      // Restaurar ES para no contaminar el resto de la suite.
      try {
        await page.goto('/dashboard');
        await setLocale('es');
      } catch {
        // La restauración no debe ocultar el fallo original.
      }
    }
  });
});
