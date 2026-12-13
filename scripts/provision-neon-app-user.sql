-- =============================================================================
-- #88: Provision dedicated non-owner runtime role `app_user` for Neon / PostgreSQL
--
-- IMPORTANT (Neon-specific):
-- Do NOT create `app_user` via Neon Console, CLI, or API. Neon automatically
-- grants `neon_superuser` (which includes BYPASSRLS) to console/API-created roles.
-- Execute this script as `neondb_owner` using psql or Neon SQL Editor, replacing
-- <STRONG_PASSWORD> before running.
-- =============================================================================

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user
      WITH LOGIN
      PASSWORD '<STRONG_PASSWORD>'
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      NOBYPASSRLS;
  ELSE
    ALTER ROLE app_user
      WITH LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      NOBYPASSRLS;
  END IF;
END $$;

-- Schema and existing objects
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_user;

-- Protect Prisma migration history from runtime tampering
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON TABLE public._prisma_migrations FROM app_user;
  END IF;
END $$;

-- Ensure future migrations executed by neondb_owner grant runtime access to app_user
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;

ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_user;

ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO app_user;

COMMIT;

-- Verification check: both rolsuper and rolbypassrls MUST be false, and
-- neon_superuser MUST NOT appear in member_of.
SELECT
  r.rolname,
  r.rolsuper,
  r.rolbypassrls,
  r.rolcanlogin,
  COALESCE(
    ARRAY(
      SELECT m.rolname
      FROM pg_auth_members am
      JOIN pg_roles m ON m.oid = am.roleid
      WHERE am.member = r.oid
    ),
    ARRAY[]::text[]
  ) AS member_of
FROM pg_roles r
WHERE r.rolname = 'app_user';
