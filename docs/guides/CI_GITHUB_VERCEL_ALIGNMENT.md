---
title: Alineación de pruebas locales, GitHub Actions y Vercel
fecha: 2026-12-10
version: 1.0
autor: Equipo de Desarrollo FIX-AI-NEXT
estado: Activo
---

# Alineación de pruebas locales, GitHub Actions y Vercel

## 1. Propósito

Dejar trazabilidad de los commits del 10 de diciembre de 2026 que corrigieron progresivamente la instalación, las pruebas y el arranque de la aplicación en entornos remotos.

Este documento también explica por qué una suite local puede terminar al 100 % y, aun así, GitHub Actions puede fallar. Un resultado local es válido para su entorno, pero no certifica por sí solo el estado de CI ni el despliegue.

## 2. Estado verificado al corte

- **Commit de referencia:** `186cb40464b1c40090459013e70946e22749621b` (`186cb40`).
- **Vercel:** producción en estado `Ready` en <https://fix-ai-next.vercel.app>.
- **Disponibilidad:** la página principal responde HTTP 200; `/api/health` devuelve `status: ok` y `/api/ready` confirma `database: connected`.
- **GitHub Actions:** el run [`48612418546`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48612418546) de `CI Pipeline` terminó en `failure`.
- **Job que sí pasó:** `Typecheck, Lint, Test & Security Audit`.
- **Job pendiente:** `E2E & PostgreSQL Integration`, en el paso `Run Playwright E2E suite`.

Por tanto, **producción está operativa, pero CI todavía no está completamente verde**.

## 3. Requisitos que debe cumplir el mismo commit

| Plataforma | Requisitos principales |
| --- | --- |
| Vercel, integración Git | `npm ci` debe poder instalar desde un lockfile sincronizado; después se ejecuta `npx prisma generate && next build` según `vercel.json`. |
| GitHub, validación | Ubuntu, Node.js 22, `npm ci`, Prisma Client, TypeScript, ESLint, Vitest y `next build`. |
| GitHub, integración | PostgreSQL 18 limpio, migraciones con `prisma migrate deploy`, suite `tests/integration`, seed y build. |
| GitHub, E2E | Smoke checks de salud, Chromium y Playwright con `CI=true`, un worker y hasta dos reintentos. |
| GitHub, despliegue manual a Vercel | El job `Deploy to Vercel` solo se ejecuta cuando la conclusión de `CI Pipeline` es `success`. |

Fuentes: [`ci.yml`](../../.github/workflows/ci.yml), [`vercel-deploy.yml`](../../.github/workflows/vercel-deploy.yml) y [`vercel.json`](../../vercel.json).

## 4. Historial de commits y evidencia remota

Los commits aparecen en orden cronológico. Cada corrección permitió avanzar a la siguiente etapa; un fallo posterior no significa necesariamente que la corrección anterior haya dejado de funcionar.

| Commit | Cambio documentado | Resultado observado en remoto |
| --- | --- | --- |
| `fba38ef` | Añadió mantenimiento cron, cambios de CI/CD y el conjunto funcional de las olas 5 y 6. | El run [`48557870901`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48557870901) falló durante `npm ci`: `package.json` y `package-lock.json` no estaban sincronizados. Vercel falló en la misma etapa. |
| `c5063ee` | Primera sincronización amplia de `package-lock.json`. | Fue una iteración inicial del lockfile; `18e14d3` completó después las dependencias que aún faltaban. No debe usarse como evidencia final de instalación limpia. |
| `42f44b5` | Marcó `npm audit --audit-level=high` como `continue-on-error: true` para que advisories sin corrección disponible no bloquearan CI. | El run [`48599046687`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48599046687) siguió fallando antes de las pruebas porque al lockfile le faltaban `@next/bundle-analyzer` y dependencias transitivas. Esto no lo resuelve la política de audit. |
| `18e14d3` | Regeneró el lockfile con todas las dependencias de `package.json`. | Desbloqueó la instalación limpia. El run [`48601467335`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48601467335) llegó a Vitest y falló en `src/app/globals.test.ts` por tokens CSS inyectados por `next/font`. |
| `b38971f` | Permitió `--font-display` y `--font-sans` en la auditoría de `globals.css`. | El run [`48602963569`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48602963569) avanzó a integración con PostgreSQL; `neon-concurrency.integration.test.ts` superó el timeout de 5000 ms. |
| `db15cc3` | Amplió el timeout de la prueba de concurrencia para evitar cortes por latencia. | El run [`48604646194`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48604646194) superó ese timeout y mostró el siguiente problema: la aserción no aceptaba todos los tipos de error producidos por PostgreSQL bajo concurrencia. |
| `1917375` | Hizo la prueba compatible con los errores de serialización/concurrencia que puede devolver PostgreSQL. | El run [`48605894687`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48605894687) llegó a Playwright y falló porque `http://localhost:3000` ya estaba en uso. |
| `970e164` | Aumentó la espera del smoke check de Next.js de 30 a 90 segundos. | El run [`48608011048`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48608011048) también llegó a Playwright, pero continuó el conflicto de puerto 3000. El timeout y el conflicto de servidor eran problemas distintos. |
| `820734c` | Estableció `reuseExistingServer: true` en `playwright.config.ts` para reutilizar el servidor disponible en CI. | El run [`48610350908`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48610350908) superó el conflicto de puerto y llegó a la carga de pruebas; falló porque no existía el paquete `@axe-core/playwright`. |
| `186cb40` | Añadió `@axe-core/playwright` a `devDependencies` y al lockfile. | El run [`48612418546`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48612418546) cargó Playwright y llegó a autenticación. Su CI E2E falló en el login QA. |
| `9a98fda` | Cambió `reuseExistingServer` para reutilizar el servidor solamente fuera de CI. | El run [`48633457698`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48633457698) demostró que el conflicto del puerto 3000 reapareció; Playwright no llegó a ejecutar las pruebas. Fue revertido. |
| `fc559ff` | Restauró `reuseExistingServer: true` tras la evidencia remota anterior. | Devuelve la configuración que anteriormente permitió superar el conflicto de puerto. Requiere un nuevo run para volver a verificar el punto de fallo de autenticación. |

## 5. Fallo pendiente en GitHub Actions

La prueba de setup `tests/e2e/auth.setup.ts:29` intenta autenticar los perfiles QA y guardar su `storageState`.

```text
Expected pattern: /\/dashboard/
Received string: "http://localhost:3000/login"
Timeout: 25000ms
```

Resultado del run `48612418546`:

- El setup falló en el intento inicial y en dos reintentos.
- Una prueba de setup falló.
- Otras 35 pruebas no se ejecutaron porque dependen de ese setup.
- El fallo anterior de `@axe-core/playwright` ya no aparece.

El log demuestra el **síntoma de autenticación**, no todavía su causa raíz. Antes de cambiar código hay que revisar el screenshot, `error-context.md`, el trace y la correspondencia entre el seed y las credenciales QA. No se debe ocultar el problema aumentando el timeout o eliminando aserciones sin diagnosticar esa causa.

## 6. Por qué lo local pudo pasar al 100 %

| Aspecto | Entorno local observado | GitHub Actions |
| --- | --- | --- |
| Estado del código | Existe una modificación no commiteada en `playwright.config.ts`. | Se ejecuta exactamente el SHA enviado a GitHub. |
| Node.js | `v24.19.0`. | Node.js 22. |
| Sistema operativo | Windows. | Ubuntu. |
| Dependencias | Puede reutilizar un `node_modules` ya poblado. | Instalación limpia con `npm ci`; no puede depender del estado anterior. |
| Prisma | Puede reutilizar o no tener actualizado el cliente generado. | Ejecuta explícitamente `npx prisma generate`. |
| Base de datos | Puede contener datos y usuarios de ejecuciones anteriores. | PostgreSQL 18 efímero, migraciones y seed en cada run. |
| Variables | Carga `.env.local`. | Usa las variables definidas por el workflow. |
| Playwright | Sin `CI`, utiliza cuatro workers y no repite pruebas; normalmente usa `next dev`. | Con `CI`, utiliza un worker, dos reintentos y `next start` sobre un build de producción. |
| Cobertura de la validación | `npm test` no ejecuta Playwright y no sustituye el job de PostgreSQL. | Integración y E2E son pasos independientes y obligatorios. |

### Diferencia concreta incorporada después del corte remoto

En el commit `186cb40` consta:

```ts
reuseExistingServer: true
```

En el commit posterior `9a98fda`, incluido junto con esta documentación, consta:

```ts
reuseExistingServer: !process.env['CI']
```

El ajuste `9a98fda` volvió a reutilizar el servidor solamente fuera de CI, pero el run [`48633457698`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48633457698) confirmó que el conflicto del puerto 3000 reapareció antes de ejecutar las pruebas. El commit `fc559ff` revirtió ese ajuste y restauró `reuseExistingServer: true`. Una ejecución local previa no certifica el comportamiento en GitHub Actions; la configuración vigente debe validarse con un nuevo run remoto.

## 7. Vercel y GitHub no representan el mismo estado

Existe una integración de Vercel con Git que clona y despliega los pushes de `master`. Esa integración produjo el despliegue `Ready` del commit `186cb40` mientras CI todavía estaba ejecutándose.

Por separado, el workflow `Vercel Deploy` de GitHub se dispara cuando `CI Pipeline` termina:

- Si CI falla, `Deploy to Vercel` queda `skipped`.
- `Notify CI Failure` registra el fallo y puede terminar en `success`.
- En consecuencia, el workflow general `Vercel Deploy` puede aparecer verde aunque su job de despliegue no se haya ejecutado.

Ejemplo comprobado: en el run [`48613665000`](https://github.com/elKevin24/FIX-AI-NEXT/actions/runs/48613665000), `Deploy to Vercel` quedó `skipped` y `Notify CI Failure` terminó en `success`.

**Regla operativa:** revisar la conclusión de cada job y verificar el despliegue directamente con Vercel CLI. No interpretar el nombre `Vercel Deploy` ni su check verde como prueba de promoción a producción.

## 8. Checklist previo al push

### 8.1 Confirmar qué se va a validar

```bash
git status --short
git diff
git diff --cached
git rev-parse HEAD
```

El resultado debe ser intencional. Si hay cambios no commiteados, la validación local no representa únicamente el SHA que se desplegará.

### 8.2 Reproducir la validación base de CI con Node.js 22

En una copia limpia del commit:

```bash
npm ci
npx prisma generate
npx tsc --noEmit
npm run lint
npm test
npm run build
npm audit --audit-level=high
```

Notas:

- Después de modificar dependencias, actualizar `package-lock.json` y volver a comprobar `npm ci`.
- `prisma generate` debe ejecutarse antes del build si el cliente no está generado.
- El audit actualmente es informativo en CI; que el job termine en verde no significa que no existan vulnerabilidades.

### 8.3 Reproducir integración y E2E, no solo Vitest

Usar la misma base PostgreSQL 18 limpia, migraciones, seed y variables definidas en `.github/workflows/ci.yml`:

```bash
npx prisma migrate deploy
npx vitest run tests/integration
npx prisma db seed
npm run build
npx playwright install --with-deps chromium
CI=true npx playwright test --project=chromium
```

En PowerShell, `CI=true` se define como `$env:CI = 'true'` antes de invocar Playwright. Para paridad real también deben configurarse las demás variables del workflow y ejecutarse los smoke checks definidos en este.

### 8.4 Verificar los resultados remotos

```bash
git push origin master
gh run list --limit 10
gh run watch <run-id> --exit-status
gh run view <run-id> --log-failed
vercel inspect https://fix-ai-next.vercel.app
curl.exe --fail https://fix-ai-next.vercel.app/api/health
curl.exe --fail https://fix-ai-next.vercel.app/api/ready
```

## 9. Criterio de terminado y decisiones pendientes

Para cerrar esta estabilización se necesita:

1. Diagnosticar y corregir el login del setup E2E en PostgreSQL limpio.
2. Obtener `CI Pipeline` completo en `success`, no solo el job de validación.
3. Comprobar que `Deploy to Vercel` se ejecuta cuando se use la vía GitHub Actions.
4. Confirmar producción `Ready` y los endpoints de salud después del despliegue.
5. Conservar junto al commit los enlaces al run de GitHub y al deployment de Vercel.

Decisión de plataforma recomendada: definir una única vía autoritativa para promover producción. Si la promoción debe quedar bloqueada por CI, la integración automática de Vercel no debe promover `master` independientemente; si se mantiene esa integración, debe documentarse que un CI rojo no impide el despliegue nativo.

## 10. Comandos de diagnóstico usados

```bash
git log -15 --oneline
gh run list --limit 40
gh run view 48612418546 --log-failed
gh api repos/elKevin24/FIX-AI-NEXT/commits/master/check-runs
vercel ls --yes
vercel inspect https://fix-ai-next.vercel.app --logs
```

Esta guía registra el estado al 2026-12-10. Debe actualizarse cuando el setup E2E quede resuelto y exista un run completo de CI en verde.
