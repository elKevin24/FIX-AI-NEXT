-- #86 (self-signup): verificación informativa de email (no bloquea el login).
-- Idempotente: las bases ya desplegadas pueden re-ejecutar la migración sin error.
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMP(3);
