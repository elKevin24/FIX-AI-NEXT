import { test, expect } from '@playwright/test';

// Flujo público: sin sesión previa (mismo patrón que login.spec.ts).
test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Registro público de taller (self-signup)', () => {
  test('crea un taller nuevo y permite iniciar sesión con el admin recién creado', async ({ page }) => {
    test.setTimeout(90000);

    // Datos únicos por ejecución: los 5 proyectos de navegador corren en paralelo,
    // así que el sufijo aleatorio evita colisiones de slug/email en el mismo ms.
    const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const workshopName = `Taller E2E ${runId}`;
    const slug = `taller-e2e-${runId}`;
    const adminName = `Admin E2E ${runId}`;
    const email = `admin-e2e-${runId}@example.invalid`;
    const password = `E2eAdmin#${runId}`;

    // 1. Formulario público de registro (campos reales de src/app/register/page.tsx).
    await page.goto('/register');
    await expect(page.getByRole('heading', { name: 'Registrar Taller' })).toBeVisible();

    await page.fill('input[name="workshopName"]', workshopName);
    await page.fill('input[name="slug"]', slug);
    await page.fill('input[name="adminName"]', adminName);
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="phone"]', '+502 5555-0000');
    await page.fill('input[name="password"]', password);

    await page.getByRole('button', { name: /Crear Taller y Cuenta/i }).click();

    // 2. Mensaje de éxito (role="status"), sin importar si el correo de
    // verificación pudo enviarse: ambos textos contienen el mismo prefijo.
    const success = page.getByRole('status');
    await expect(success).toContainText(/Taller registrado exitosamente/i, { timeout: 30000 });

    // 3. Login con el ADMIN recién creado y llegada al dashboard.
    await page.getByRole('link', { name: /Ir a Iniciar Sesión/i }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 25000 });
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });
  });
});
