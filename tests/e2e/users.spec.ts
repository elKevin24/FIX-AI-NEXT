import { test, expect } from '@playwright/test';
import { AUTH_STATES } from './helpers/qa-helpers';

test.use({ storageState: AUTH_STATES.t1Admin });

/**
 * F16 (nomenclatura de la tarea; F19 en la matriz de FLOW_TEST_PLAN):
 * alta, edición, especialización, desactivación/reactivación y limpieza de un
 * usuario TÉCNICO como ADMIN.
 *
 * Datos únicos por ejecución (timestamp + sufijo aleatorio) para que los 5
 * proyectos de Playwright corran en paralelo sin colisionar. La limpieza usa
 * `DELETE /api/users/[id]`, que aplica las mismas reglas de borrado que la UI
 * (#116): si el usuario tuviera histórico asociado, el borrado falla y se deja
 * documentado el email único (el test no lo fuerza).
 */
test.describe('Administración de usuarios (ADMIN)', () => {
  test('crea, edita, especializa, desactiva/reactiva y limpia un técnico', async ({ page }) => {
    test.setTimeout(180000);

    const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const email = `qa-tech-${runId}@example.invalid`;
    const firstName = 'QA';
    const lastName = `Tecnico ${runId}`;
    const updatedLastName = `Tecnico Editado ${runId}`;
    let userId: string | undefined;

    try {
      // 1. Alta desde la UI (contraseña temporal generada automáticamente).
      await page.goto('/dashboard/users/create');
      await page.fill('input[name="firstName"]', firstName);
      await page.fill('input[name="lastName"]', lastName);
      await page.fill('input[name="email"]', email);
      await page.locator('select[name="role"]').selectOption('TECHNICIAN');
      await page.getByRole('button', { name: 'Crear Usuario' }).click();

      await expect(page).toHaveURL(/\/dashboard\/users$/, { timeout: 30000 });

      const userRow = page.locator('tbody tr').filter({ hasText: email }).first();
      await expect(userRow).toBeVisible({ timeout: 20000 });
      await expect(userRow).toContainText(lastName);

      // 2. Edición de nombre/apellido.
      await userRow.getByRole('link', { name: 'Editar' }).click();
      await expect(page).toHaveURL(/\/dashboard\/users\/[^/]+\/edit/);
      userId = page.url().match(/\/dashboard\/users\/([^/]+)\/edit/)?.[1];
      expect(userId).toBeTruthy();
      await expect(page.locator('input[name="email"]')).toHaveValue(email);

      await page.locator('input[name="lastName"]').fill(updatedLastName);
      await page.getByRole('button', { name: 'Guardar Cambios' }).click();
      await expect(page).toHaveURL(/\/dashboard\/users$/, { timeout: 30000 });
      await expect(userRow).toContainText(updatedLastName, { timeout: 20000 });

      // 3. Especialización desde la página de edición (solo TECHNICIAN).
      await userRow.getByRole('link', { name: 'Editar' }).click();
      await expect(page).toHaveURL(/\/dashboard\/users\/[^/]+\/edit/);
      const laptopsButton = page.getByRole('button', { name: /Laptops/ });
      await expect(laptopsButton).toHaveAttribute('aria-pressed', 'false');
      await laptopsButton.click();
      await expect(
        page.getByRole('alert').filter({ hasText: 'Especialización agregada' })
      ).toBeVisible({ timeout: 10000 });
      await expect(laptopsButton).toHaveAttribute('aria-pressed', 'true');

      // Persistió en BD: tras recargar sigue marcada.
      await page.reload();
      await expect(page.getByRole('button', { name: /Laptops/ })).toHaveAttribute(
        'aria-pressed',
        'true',
        { timeout: 20000 }
      );

      // 4. Desactivar y reactivar desde el listado.
      await page.goto('/dashboard/users');
      await expect(userRow).toBeVisible({ timeout: 20000 });
      await userRow.getByRole('button', { name: 'Desactivar' }).click();

      const deactivateDialog = page.getByRole('dialog').filter({ hasText: 'Desactivar Usuario' });
      await expect(deactivateDialog).toBeVisible();
      await deactivateDialog.getByRole('button', { name: 'Desactivar', exact: true }).click();
      await expect(page.locator('tbody tr').filter({ hasText: email })).toHaveCount(0, {
        timeout: 20000,
      });

      // El filtro por defecto oculta inactivos: el control es un checkbox
      // controlado por el parámetro de URL, así que se navega con ?inactive=true
      // (evita la carrera de check() contra el round-trip del servidor).
      await page.goto('/dashboard/users?inactive=true');
      await expect(userRow).toBeVisible({ timeout: 20000 });
      await expect(userRow.getByText('Inactivo', { exact: true }).first()).toBeVisible();

      await userRow.getByRole('button', { name: 'Reactivar' }).click();
      const reactivateDialog = page.getByRole('dialog').filter({ hasText: 'Reactivar Usuario' });
      await expect(reactivateDialog).toBeVisible();
      await reactivateDialog.getByRole('button', { name: 'Reactivar', exact: true }).click();
      await expect(userRow.getByText('Activo', { exact: true })).toBeVisible({ timeout: 20000 });
    } finally {
      // Limpieza best-effort del usuario creado (mismas reglas #116 que la UI).
      try {
        if (!userId) {
          const listRes = await page.request.get('/api/users');
          if (listRes.ok()) {
            const users = (await listRes.json()) as Array<{ id: string; email: string }>;
            userId = users.find((user) => user.email === email)?.id;
          }
        }
        if (userId) {
          const deleteRes = await page.request.delete(`/api/users/${userId}`);
          if (!deleteRes.ok()) {
            console.warn(
              `[users.spec] No se pudo borrar ${email} (HTTP ${deleteRes.status()}); queda con email único documentado.`
            );
          }
        }
      } catch {
        // La limpieza no debe ocultar el fallo original.
      }
    }
  });
});
