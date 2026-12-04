-- Production Go/No-Go Hardening Migration
-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS "unaccent";

-- 2. Enum Additions
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'CUSTOMER_BUDGET_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'CUSTOMER_BUDGET_REJECTED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'TENANT_CREATED';
ALTER TYPE "AuditModule" ADD VALUE IF NOT EXISTS 'SYSTEM';

-- 3. Public Access Token for Tickets & Optional Author on Public Ticket Notes
ALTER TABLE "tickets"
  ADD COLUMN IF NOT EXISTS "publicAccessToken" UUID NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX IF NOT EXISTS "tickets_publicAccessToken_key"
  ON "tickets"("publicAccessToken");

ALTER TABLE "ticket_notes"
  ALTER COLUMN "authorId" DROP NOT NULL;

-- 4. Security Hardening: Remove Hardcoded Trigger Admin & Revoke Public View Access
DROP TRIGGER IF EXISTS trigger_auto_create_admin_user ON tenants;
DROP FUNCTION IF EXISTS auto_create_admin_user();

DO $$
BEGIN
    IF to_regclass('public.user_management_view') IS NOT NULL THEN
        REVOKE SELECT ON "user_management_view" FROM PUBLIC;
    END IF;
END $$;

-- 5. RLS Alignment (Option 1B): Disable FORCE ROW LEVEL SECURITY for owner role
--    while keeping ENABLE ROW LEVEL SECURITY and tenant_isolation_policy intact
--    so a dedicated non-owner runtime role (app_user) can enforce RLS in Phase 5.
DO $$
DECLARE
    t_name text;
    tables text[] := ARRAY[
        'users', 'customers', 'tickets', 'ticket_attachments', 'parts',
        'purchase_orders', 'purchase_items', 'audit_logs', 'ticket_notes',
        'service_templates', 'template_default_parts', 'ticket_services',
        'technician_specializations', 'technician_unavailabilities',
        'notifications', 'invoices', 'payments', 'cash_registers',
        'cash_transactions', 'tenant_settings', 'invoice_history',
        'pos_sales', 'pos_sale_items', 'pos_sale_payments', 'pos_quotations',
        'pos_quotation_items', 'credit_notes', 'credit_note_items',
        'session_logs', 'user_presence'
    ];
BEGIN
    FOREACH t_name IN ARRAY tables LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = t_name
        ) THEN
            EXECUTE format('ALTER TABLE %I NO FORCE ROW LEVEL SECURITY;', t_name);
        END IF;
    END LOOP;
END $$;

-- 6. Audit Log Maintenance Function (referenced by RunLogsMaintenanceUseCase)
CREATE OR REPLACE FUNCTION purge_old_audit_data(retention_days INTEGER DEFAULT 90)
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM "audit_logs"
    WHERE "createdAt" < NOW() - make_interval(days => retention_days);
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- 7. POS Trigger Concurrency & Void-Delete Safety Hardening
CREATE TABLE IF NOT EXISTS "pos_sale_sequences" (
    "tenant_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "last_value" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "pos_sale_sequences_pkey" PRIMARY KEY ("tenant_id", "year"),
    CONSTRAINT "pos_sale_sequences_tenant_id_fkey"
        FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "pos_sale_sequences" ("tenant_id", "year", "last_value")
SELECT
    "tenantId",
    EXTRACT(YEAR FROM COALESCE("createdAt", NOW()))::INTEGER,
    COALESCE(MAX(CAST(SUBSTRING("saleNumber" FROM '[0-9]+$') AS INTEGER)), 0)
FROM "pos_sales"
WHERE "saleNumber" ~ '^S-\d+$'
GROUP BY "tenantId", EXTRACT(YEAR FROM COALESCE("createdAt", NOW()))::INTEGER
ON CONFLICT ("tenant_id", "year") DO NOTHING;

CREATE OR REPLACE FUNCTION assign_sale_number()
RETURNS TRIGGER AS $$
DECLARE
    v_year INTEGER;
    next_num INTEGER;
BEGIN
    IF NEW."saleNumber" IS NULL OR NEW."saleNumber" = '' THEN
        v_year := EXTRACT(YEAR FROM COALESCE(NEW."createdAt", NOW()))::INTEGER;
        INSERT INTO "pos_sale_sequences" ("tenant_id", "year", "last_value")
        VALUES (NEW."tenantId", v_year, 1)
        ON CONFLICT ("tenant_id", "year")
        DO UPDATE SET "last_value" = "pos_sale_sequences"."last_value" + 1
        RETURNING "last_value" INTO next_num;

        NEW."saleNumber" := 'S-' || next_num;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION prevent_negative_stock()
RETURNS TRIGGER AS $$
DECLARE
    current_stock INTEGER;
    delta INTEGER;
BEGIN
    IF (TG_OP = 'UPDATE') THEN
        delta := NEW.quantity - OLD.quantity;
        IF delta <= 0 THEN
            RETURN NEW;
        END IF;
    ELSE
        delta := NEW.quantity;
    END IF;

    SELECT quantity INTO current_stock FROM parts WHERE id = NEW."partId" FOR UPDATE;

    IF current_stock IS NULL THEN
        RETURN NEW;
    END IF;

    IF (current_stock - delta) < 0 THEN
        RAISE EXCEPTION 'Stock insuficiente para la parte % (Actual: %, Solicitado: %)',
            NEW."partId", current_stock, delta;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION update_stock_on_pos_sale_item()
RETURNS TRIGGER AS $$
DECLARE
    sale_status TEXT;
    delta INTEGER;
BEGIN
    IF (TG_OP = 'INSERT') THEN
        UPDATE parts SET quantity = quantity - NEW.quantity, "updatedAt" = NOW() WHERE id = NEW."partId";
    ELSIF (TG_OP = 'UPDATE') THEN
        delta := NEW.quantity - OLD.quantity;
        IF delta <> 0 THEN
            UPDATE parts SET quantity = quantity - delta, "updatedAt" = NOW() WHERE id = NEW."partId";
        END IF;
    ELSIF (TG_OP = 'DELETE') THEN
        SELECT status::text INTO sale_status FROM pos_sales WHERE id = OLD."saleId";
        IF sale_status IS DISTINCT FROM 'VOIDED' THEN
            UPDATE parts SET quantity = quantity + OLD.quantity, "updatedAt" = NOW() WHERE id = OLD."partId";
        END IF;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_stock_on_pos_item ON pos_sale_items;
CREATE TRIGGER trg_update_stock_on_pos_item
AFTER INSERT OR UPDATE OR DELETE ON pos_sale_items
FOR EACH ROW EXECUTE FUNCTION update_stock_on_pos_sale_item();

-- 8. Missing Multi-Tenant & Foreign Key Indexes
CREATE INDEX IF NOT EXISTS "tickets_tenantId_idx" ON "tickets"("tenantId");
CREATE INDEX IF NOT EXISTS "tickets_tenantId_status_idx" ON "tickets"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "tickets_tenantId_createdAt_idx" ON "tickets"("tenantId", "createdAt");
CREATE INDEX IF NOT EXISTS "tickets_customerId_idx" ON "tickets"("customerId");

CREATE INDEX IF NOT EXISTS "purchase_items_purchaseOrderId_idx" ON "purchase_items"("purchaseOrderId");
CREATE INDEX IF NOT EXISTS "purchase_items_partId_idx" ON "purchase_items"("partId");

CREATE INDEX IF NOT EXISTS "part_usages_ticketId_idx" ON "part_usages"("ticketId");
CREATE INDEX IF NOT EXISTS "part_usages_partId_idx" ON "part_usages"("partId");

CREATE INDEX IF NOT EXISTS "ticket_notes_ticketId_idx" ON "ticket_notes"("ticketId");
CREATE INDEX IF NOT EXISTS "ticket_notes_authorId_idx" ON "ticket_notes"("authorId");

CREATE INDEX IF NOT EXISTS "pos_sales_customerId_idx" ON "pos_sales"("customerId");
CREATE INDEX IF NOT EXISTS "pos_sales_cashRegisterId_idx" ON "pos_sales"("cashRegisterId");

CREATE INDEX IF NOT EXISTS "pos_sale_items_saleId_idx" ON "pos_sale_items"("saleId");
CREATE INDEX IF NOT EXISTS "pos_sale_items_partId_idx" ON "pos_sale_items"("partId");

CREATE INDEX IF NOT EXISTS "pos_sale_payments_saleId_idx" ON "pos_sale_payments"("saleId");

CREATE INDEX IF NOT EXISTS "pos_quotation_items_quotationId_idx" ON "pos_quotation_items"("quotationId");
CREATE INDEX IF NOT EXISTS "pos_quotation_items_partId_idx" ON "pos_quotation_items"("partId");

CREATE INDEX IF NOT EXISTS "credit_notes_posSaleId_idx" ON "credit_notes"("posSaleId");
CREATE INDEX IF NOT EXISTS "credit_notes_customerId_idx" ON "credit_notes"("customerId");

CREATE INDEX IF NOT EXISTS "credit_note_items_creditNoteId_idx" ON "credit_note_items"("creditNoteId");
CREATE INDEX IF NOT EXISTS "credit_note_items_partId_idx" ON "credit_note_items"("partId");

CREATE INDEX IF NOT EXISTS "PasswordResetToken_expires_idx" ON "PasswordResetToken"("expires");
