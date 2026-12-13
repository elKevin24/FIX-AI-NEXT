-- #87 (i18n ES/EN): preferencia de idioma por usuario y por taller.
-- Idempotente: las bases ya desplegadas pueden re-ejecutar la migración sin error.
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "locale" TEXT NOT NULL DEFAULT 'es';

ALTER TABLE "tenant_settings"
  ADD COLUMN IF NOT EXISTS "locale" TEXT NOT NULL DEFAULT 'es';
