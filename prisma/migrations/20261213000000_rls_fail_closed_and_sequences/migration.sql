-- =============================================================================
-- #88: Physical PostgreSQL / Neon Row-Level Security (RLS) Fail-Closed Hardening
-- 1. Makes app_tenant_rls_check() fail-closed when app.current_tenant_id is empty
--    (unless app.bypass_rls = 'on'). Owner role (neondb_owner) still bypasses RLS
--    via NO FORCE ROW LEVEL SECURITY for migrations and admin tasks.
-- 2. Enables RLS policies on the 6 tenant sequence tables (tenant_id column).
-- 3. Enables RLS policies on the 12 child tables via parent tenantId ownership.
-- =============================================================================

CREATE OR REPLACE FUNCTION app_tenant_rls_check(row_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT
    COALESCE(current_setting('app.bypass_rls', true), 'off') = 'on'
    OR row_tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '');
$$;

-- 1. Sequence tables (column name: "tenant_id")
DO $$
DECLARE
  seq_tbl TEXT;
  sequence_tables TEXT[] := ARRAY[
    'ticket_sequences',
    'pos_sale_sequences',
    'invoice_sequences',
    'payment_sequences',
    'quotation_sequences',
    'credit_note_sequences'
  ];
BEGIN
  FOREACH seq_tbl IN ARRAY sequence_tables LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = seq_tbl
    ) THEN
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', seq_tbl);
      EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY', seq_tbl);
      EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', seq_tbl);
      EXECUTE format(
        'CREATE POLICY tenant_isolation_policy ON %I USING (app_tenant_rls_check("tenant_id")) WITH CHECK (app_tenant_rls_check("tenant_id"))',
        seq_tbl
      );
    END IF;
  END LOOP;
END $$;

-- 2. Child tables without direct tenantId column (isolated via parent table)
DO $$
DECLARE
  child_cfg RECORD;
BEGIN
  FOR child_cfg IN
    SELECT * FROM (VALUES
      ('ticket_notes',               'ticketId',      'tickets'),
      ('ticket_attachments',         'ticketId',      'tickets'),
      ('ticket_services',            'ticketId',      'tickets'),
      ('part_usages',                'ticketId',      'tickets'),
      ('purchase_items',             'purchaseOrderId','purchase_orders'),
      ('template_default_parts',     'templateId',    'service_templates'),
      ('technician_specializations', 'userId',        'users'),
      ('invoice_history',            'invoiceId',     'invoices'),
      ('pos_sale_items',             'saleId',        'pos_sales'),
      ('pos_sale_payments',          'saleId',        'pos_sales'),
      ('pos_quotation_items',        'quotationId',   'pos_quotations'),
      ('credit_note_items',          'creditNoteId',  'credit_notes')
    ) AS t(child_tbl, fk_col, parent_tbl)
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = child_cfg.child_tbl
    ) THEN
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', child_cfg.child_tbl);
      EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY', child_cfg.child_tbl);
      EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', child_cfg.child_tbl);
      EXECUTE format(
        'CREATE POLICY tenant_isolation_policy ON %I USING (
          COALESCE(current_setting(''app.bypass_rls'', true), ''off'') = ''on''
          OR EXISTS (
            SELECT 1 FROM %I parent
            WHERE parent.id = %I.%I
              AND app_tenant_rls_check(parent."tenantId")
          )
        ) WITH CHECK (
          COALESCE(current_setting(''app.bypass_rls'', true), ''off'') = ''on''
          OR EXISTS (
            SELECT 1 FROM %I parent
            WHERE parent.id = %I.%I
              AND app_tenant_rls_check(parent."tenantId")
          )
        )',
        child_cfg.child_tbl,
        child_cfg.parent_tbl,
        child_cfg.child_tbl,
        child_cfg.fk_col,
        child_cfg.parent_tbl,
        child_cfg.child_tbl,
        child_cfg.fk_col
      );
    END IF;
  END LOOP;
END $$;
