-- =============================================================================
-- Ola 6 (#88): Physical PostgreSQL / Neon Row-Level Security (RLS) Preparation
-- Idempotent migration enabling RLS policies on all tenant-scoped tables for
-- dedicated non-owner `app_user` connections (`app.current_tenant_id` / `app.bypass_rls`).
-- =============================================================================

CREATE OR REPLACE FUNCTION app_tenant_rls_check(row_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT
    COALESCE(current_setting('app.bypass_rls', true), 'off') = 'on'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR row_tenant_id::text = current_setting('app.current_tenant_id', true);
$$;

DO $$
DECLARE
  tbl TEXT;
  tenanted_tables TEXT[] := ARRAY[
    'users',
    'customers',
    'tickets',
    'parts',
    'purchase_orders',
    'service_templates',
    'invoices',
    'payments',
    'pos_sales',
    'pos_quotations',
    'credit_notes',
    'cash_registers',
    'cash_transactions',
    'notifications',
    'audit_logs',
    'session_logs',
    'user_presence',
    'tenant_settings',
    'technician_unavailabilities'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenanted_tables LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);
      EXECUTE format(
        'CREATE POLICY tenant_isolation_policy ON %I USING (app_tenant_rls_check("tenantId")) WITH CHECK (app_tenant_rls_check("tenantId"))',
        tbl
      );
    END IF;
  END LOOP;
END $$;
