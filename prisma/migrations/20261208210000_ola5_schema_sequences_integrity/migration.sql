-- ============================================================================
-- Ola 5 Consolidated Migration: Atomic Sequences, Multi-Tenant Integrity,
-- Referential Rules (onDelete), Composite Indexes & Enum Alignment
-- Covers: #94, #115, #116, #118
-- ============================================================================

-- 1. (#94) Add tenantId column to technician_unavailabilities with safe backfill
ALTER TABLE "technician_unavailabilities"
  ADD COLUMN IF NOT EXISTS "tenantId" UUID;

UPDATE "technician_unavailabilities" tu
SET "tenantId" = u."tenantId"
FROM "users" u
WHERE tu."userId" = u."id" AND tu."tenantId" IS NULL;

ALTER TABLE "technician_unavailabilities"
  ALTER COLUMN "tenantId" SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'technician_unavailabilities_tenantId_fkey'
  ) THEN
    ALTER TABLE "technician_unavailabilities"
      ADD CONSTRAINT "technician_unavailabilities_tenantId_fkey"
      FOREIGN KEY ("tenantId") REFERENCES "tenants"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "technician_unavailabilities_tenantId_idx"
  ON "technician_unavailabilities"("tenantId");
CREATE INDEX IF NOT EXISTS "technician_unavailabilities_tenantId_userId_isActive_idx"
  ON "technician_unavailabilities"("tenantId", "userId", "isActive");

-- 2. (#115) Atomic Document Sequences for INV-, PAY-, COT-, NC-
CREATE TABLE IF NOT EXISTS "invoice_sequences" (
  "tenant_id" UUID NOT NULL,
  "year" INTEGER NOT NULL,
  "last_value" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "invoice_sequences_pkey" PRIMARY KEY ("tenant_id", "year"),
  CONSTRAINT "invoice_sequences_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "payment_sequences" (
  "tenant_id" UUID NOT NULL,
  "year" INTEGER NOT NULL,
  "last_value" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "payment_sequences_pkey" PRIMARY KEY ("tenant_id", "year"),
  CONSTRAINT "payment_sequences_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "quotation_sequences" (
  "tenant_id" UUID NOT NULL,
  "year" INTEGER NOT NULL,
  "last_value" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "quotation_sequences_pkey" PRIMARY KEY ("tenant_id", "year"),
  CONSTRAINT "quotation_sequences_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "credit_note_sequences" (
  "tenant_id" UUID NOT NULL,
  "year" INTEGER NOT NULL,
  "last_value" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "credit_note_sequences_pkey" PRIMARY KEY ("tenant_id", "year"),
  CONSTRAINT "credit_note_sequences_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Backfill sequence counters from existing records
INSERT INTO "invoice_sequences" ("tenant_id", "year", "last_value")
SELECT
  "tenantId",
  EXTRACT(YEAR FROM COALESCE("createdAt", NOW()))::INTEGER,
  COALESCE(MAX(CAST(SUBSTRING("invoiceNumber" FROM '[0-9]+$') AS INTEGER)), 0)
FROM "invoices"
WHERE "invoiceNumber" ~ '[0-9]+$'
GROUP BY "tenantId", EXTRACT(YEAR FROM COALESCE("createdAt", NOW()))::INTEGER
ON CONFLICT ("tenant_id", "year") DO NOTHING;

INSERT INTO "payment_sequences" ("tenant_id", "year", "last_value")
SELECT
  "tenantId",
  EXTRACT(YEAR FROM COALESCE("createdAt", NOW()))::INTEGER,
  COALESCE(MAX(CAST(SUBSTRING("paymentNumber" FROM '[0-9]+$') AS INTEGER)), 0)
FROM "payments"
WHERE "paymentNumber" ~ '[0-9]+$'
GROUP BY "tenantId", EXTRACT(YEAR FROM COALESCE("createdAt", NOW()))::INTEGER
ON CONFLICT ("tenant_id", "year") DO NOTHING;

INSERT INTO "quotation_sequences" ("tenant_id", "year", "last_value")
SELECT
  "tenantId",
  EXTRACT(YEAR FROM COALESCE("createdAt", NOW()))::INTEGER,
  COALESCE(MAX(CAST(SUBSTRING("quotationNumber" FROM '[0-9]+$') AS INTEGER)), 0)
FROM "pos_quotations"
WHERE "quotationNumber" ~ '[0-9]+$'
GROUP BY "tenantId", EXTRACT(YEAR FROM COALESCE("createdAt", NOW()))::INTEGER
ON CONFLICT ("tenant_id", "year") DO NOTHING;

INSERT INTO "credit_note_sequences" ("tenant_id", "year", "last_value")
SELECT
  "tenantId",
  EXTRACT(YEAR FROM COALESCE("createdAt", NOW()))::INTEGER,
  COALESCE(MAX(CAST(SUBSTRING("creditNoteNumber" FROM '[0-9]+$') AS INTEGER)), 0)
FROM "credit_notes"
WHERE "creditNoteNumber" ~ '[0-9]+$'
GROUP BY "tenantId", EXTRACT(YEAR FROM COALESCE("createdAt", NOW()))::INTEGER
ON CONFLICT ("tenant_id", "year") DO NOTHING;

-- Safety triggers so direct inserts without pre-assigned numbers remain atomic
CREATE OR REPLACE FUNCTION assign_invoice_number()
RETURNS TRIGGER AS $$
DECLARE
  v_year INTEGER;
  next_num INTEGER;
BEGIN
  IF NEW."invoiceNumber" IS NULL OR NEW."invoiceNumber" = '' THEN
    v_year := EXTRACT(YEAR FROM COALESCE(NEW."createdAt", NOW()))::INTEGER;
    INSERT INTO "invoice_sequences" ("tenant_id", "year", "last_value")
    VALUES (NEW."tenantId", v_year, 1)
    ON CONFLICT ("tenant_id", "year")
    DO UPDATE SET "last_value" = "invoice_sequences"."last_value" + 1
    RETURNING "last_value" INTO next_num;
    NEW."invoiceNumber" := 'INV-' || LPAD(next_num::TEXT, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_invoice_number ON "invoices";
CREATE TRIGGER trg_assign_invoice_number
BEFORE INSERT ON "invoices"
FOR EACH ROW EXECUTE FUNCTION assign_invoice_number();

CREATE OR REPLACE FUNCTION assign_payment_number()
RETURNS TRIGGER AS $$
DECLARE
  v_year INTEGER;
  next_num INTEGER;
BEGIN
  IF NEW."paymentNumber" IS NULL OR NEW."paymentNumber" = '' THEN
    v_year := EXTRACT(YEAR FROM COALESCE(NEW."createdAt", NOW()))::INTEGER;
    INSERT INTO "payment_sequences" ("tenant_id", "year", "last_value")
    VALUES (NEW."tenantId", v_year, 1)
    ON CONFLICT ("tenant_id", "year")
    DO UPDATE SET "last_value" = "payment_sequences"."last_value" + 1
    RETURNING "last_value" INTO next_num;
    NEW."paymentNumber" := 'PAY-' || LPAD(next_num::TEXT, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_payment_number ON "payments";
CREATE TRIGGER trg_assign_payment_number
BEFORE INSERT ON "payments"
FOR EACH ROW EXECUTE FUNCTION assign_payment_number();

CREATE OR REPLACE FUNCTION assign_quotation_number()
RETURNS TRIGGER AS $$
DECLARE
  v_year INTEGER;
  next_num INTEGER;
BEGIN
  IF NEW."quotationNumber" IS NULL OR NEW."quotationNumber" = '' THEN
    v_year := EXTRACT(YEAR FROM COALESCE(NEW."createdAt", NOW()))::INTEGER;
    INSERT INTO "quotation_sequences" ("tenant_id", "year", "last_value")
    VALUES (NEW."tenantId", v_year, 1)
    ON CONFLICT ("tenant_id", "year")
    DO UPDATE SET "last_value" = "quotation_sequences"."last_value" + 1
    RETURNING "last_value" INTO next_num;
    NEW."quotationNumber" := 'COT-' || v_year::TEXT || '-' || LPAD(next_num::TEXT, 5, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_quotation_number ON "pos_quotations";
CREATE TRIGGER trg_assign_quotation_number
BEFORE INSERT ON "pos_quotations"
FOR EACH ROW EXECUTE FUNCTION assign_quotation_number();

CREATE OR REPLACE FUNCTION assign_credit_note_number()
RETURNS TRIGGER AS $$
DECLARE
  v_year INTEGER;
  next_num INTEGER;
BEGIN
  IF NEW."creditNoteNumber" IS NULL OR NEW."creditNoteNumber" = '' THEN
    v_year := EXTRACT(YEAR FROM COALESCE(NEW."createdAt", NOW()))::INTEGER;
    INSERT INTO "credit_note_sequences" ("tenant_id", "year", "last_value")
    VALUES (NEW."tenantId", v_year, 1)
    ON CONFLICT ("tenant_id", "year")
    DO UPDATE SET "last_value" = "credit_note_sequences"."last_value" + 1
    RETURNING "last_value" INTO next_num;
    NEW."creditNoteNumber" := 'NC-' || v_year::TEXT || '-' || LPAD(next_num::TEXT, 5, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_credit_note_number ON "credit_notes";
CREATE TRIGGER trg_assign_credit_note_number
BEFORE INSERT ON "credit_notes"
FOR EACH ROW EXECUTE FUNCTION assign_credit_note_number();

-- 3. (#118) User unique per tenant, PasswordResetToken table map, ServiceTemplate.defaultPriority enum
DROP INDEX IF EXISTS "users_email_key";
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_tenantId_key" ON "users"("email", "tenantId");

DO $$
BEGIN
  IF to_regclass('public."PasswordResetToken"') IS NOT NULL
     AND to_regclass('public.password_reset_tokens') IS NULL THEN
    ALTER TABLE "PasswordResetToken" RENAME TO "password_reset_tokens";
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "password_reset_tokens_expires_idx"
  ON "password_reset_tokens"("expires");

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'service_templates'
      AND column_name = 'defaultPriority'
      AND udt_name <> 'TicketPriority'
  ) THEN
    ALTER TABLE "service_templates" ALTER COLUMN "defaultPriority" DROP DEFAULT;
    UPDATE "service_templates"
    SET "defaultPriority" = CASE UPPER(TRIM("defaultPriority"))
      WHEN 'LOW' THEN 'LOW'
      WHEN 'HIGH' THEN 'HIGH'
      WHEN 'URGENT' THEN 'URGENT'
      ELSE 'MEDIUM'
    END;
    ALTER TABLE "service_templates"
      ALTER COLUMN "defaultPriority" TYPE "TicketPriority"
      USING ("defaultPriority"::"TicketPriority");
    ALTER TABLE "service_templates"
      ALTER COLUMN "defaultPriority" SET DEFAULT 'MEDIUM'::"TicketPriority";
  END IF;
END $$;

-- 4. (#116) Referential Integrity onDelete Rules (SetNull / Cascade)
ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_createdById_fkey";
ALTER TABLE "users" ADD CONSTRAINT "users_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_updatedById_fkey";
ALTER TABLE "users" ADD CONSTRAINT "users_updatedById_fkey"
  FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "customers" DROP CONSTRAINT IF EXISTS "customers_createdById_fkey";
ALTER TABLE "customers" ADD CONSTRAINT "customers_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "customers" DROP CONSTRAINT IF EXISTS "customers_updatedById_fkey";
ALTER TABLE "customers" ADD CONSTRAINT "customers_updatedById_fkey"
  FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "tickets" DROP CONSTRAINT IF EXISTS "tickets_assignedToId_fkey";
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_assignedToId_fkey"
  FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "tickets" DROP CONSTRAINT IF EXISTS "tickets_createdById_fkey";
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "tickets" DROP CONSTRAINT IF EXISTS "tickets_updatedById_fkey";
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_updatedById_fkey"
  FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "tickets" DROP CONSTRAINT IF EXISTS "tickets_serviceTemplateId_fkey";
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_serviceTemplateId_fkey"
  FOREIGN KEY ("serviceTemplateId") REFERENCES "service_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "parts" DROP CONSTRAINT IF EXISTS "parts_createdById_fkey";
ALTER TABLE "parts" ADD CONSTRAINT "parts_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "parts" DROP CONSTRAINT IF EXISTS "parts_updatedById_fkey";
ALTER TABLE "parts" ADD CONSTRAINT "parts_updatedById_fkey"
  FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "purchase_items" DROP CONSTRAINT IF EXISTS "purchase_items_purchaseOrderId_fkey";
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_purchaseOrderId_fkey"
  FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "part_usages" DROP CONSTRAINT IF EXISTS "part_usages_approvedById_fkey";
ALTER TABLE "part_usages" ADD CONSTRAINT "part_usages_approvedById_fkey"
  FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "part_usages" DROP CONSTRAINT IF EXISTS "part_usages_ticketId_fkey";
ALTER TABLE "part_usages" ADD CONSTRAINT "part_usages_ticketId_fkey"
  FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "audit_logs" DROP CONSTRAINT IF EXISTS "audit_logs_userId_fkey";
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ticket_notes" DROP CONSTRAINT IF EXISTS "ticket_notes_authorId_fkey";
ALTER TABLE "ticket_notes" ADD CONSTRAINT "ticket_notes_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "service_templates" DROP CONSTRAINT IF EXISTS "service_templates_createdById_fkey";
ALTER TABLE "service_templates" ADD CONSTRAINT "service_templates_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "service_templates" DROP CONSTRAINT IF EXISTS "service_templates_updatedById_fkey";
ALTER TABLE "service_templates" ADD CONSTRAINT "service_templates_updatedById_fkey"
  FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS "notifications_userId_fkey";
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cash_registers" DROP CONSTRAINT IF EXISTS "cash_registers_openedById_fkey";
ALTER TABLE "cash_registers" ADD CONSTRAINT "cash_registers_openedById_fkey"
  FOREIGN KEY ("openedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "cash_registers" DROP CONSTRAINT IF EXISTS "cash_registers_closedById_fkey";
ALTER TABLE "cash_registers" ADD CONSTRAINT "cash_registers_closedById_fkey"
  FOREIGN KEY ("closedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "invoice_history" DROP CONSTRAINT IF EXISTS "invoice_history_invoiceId_fkey";
ALTER TABLE "invoice_history" ADD CONSTRAINT "invoice_history_invoiceId_fkey"
  FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pos_sales" DROP CONSTRAINT IF EXISTS "pos_sales_cashRegisterId_fkey";
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_cashRegisterId_fkey"
  FOREIGN KEY ("cashRegisterId") REFERENCES "cash_registers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_sales" DROP CONSTRAINT IF EXISTS "pos_sales_customerId_fkey";
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_sales" DROP CONSTRAINT IF EXISTS "pos_sales_quotationId_fkey";
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_quotationId_fkey"
  FOREIGN KEY ("quotationId") REFERENCES "pos_quotations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "pos_quotations" DROP CONSTRAINT IF EXISTS "pos_quotations_customerId_fkey";
ALTER TABLE "pos_quotations" ADD CONSTRAINT "pos_quotations_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "credit_notes" DROP CONSTRAINT IF EXISTS "credit_notes_processedById_fkey";
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_processedById_fkey"
  FOREIGN KEY ("processedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "credit_notes" DROP CONSTRAINT IF EXISTS "credit_notes_customerId_fkey";
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "session_logs" DROP CONSTRAINT IF EXISTS "session_logs_userId_fkey";
ALTER TABLE "session_logs" ADD CONSTRAINT "session_logs_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. (#118) Composite Multi-Tenant Indexes
CREATE INDEX IF NOT EXISTS "users_tenantId_role_idx" ON "users"("tenantId", "role");
CREATE INDEX IF NOT EXISTS "users_tenantId_isActive_idx" ON "users"("tenantId", "isActive");
CREATE INDEX IF NOT EXISTS "customers_tenantId_createdAt_idx" ON "customers"("tenantId", "createdAt");
CREATE INDEX IF NOT EXISTS "parts_tenantId_category_idx" ON "parts"("tenantId", "category");
CREATE INDEX IF NOT EXISTS "parts_tenantId_quantity_idx" ON "parts"("tenantId", "quantity");
CREATE INDEX IF NOT EXISTS "notifications_tenantId_userId_isRead_idx" ON "notifications"("tenantId", "userId", "isRead");
CREATE INDEX IF NOT EXISTS "invoices_tenantId_status_idx" ON "invoices"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "invoices_tenantId_issuedAt_idx" ON "invoices"("tenantId", "issuedAt");
CREATE INDEX IF NOT EXISTS "payments_tenantId_paidAt_idx" ON "payments"("tenantId", "paidAt");
CREATE INDEX IF NOT EXISTS "cash_registers_tenantId_isOpen_idx" ON "cash_registers"("tenantId", "isOpen");
CREATE INDEX IF NOT EXISTS "cash_registers_tenantId_openedAt_idx" ON "cash_registers"("tenantId", "openedAt");
CREATE INDEX IF NOT EXISTS "cash_transactions_tenantId_createdAt_idx" ON "cash_transactions"("tenantId", "createdAt");
CREATE INDEX IF NOT EXISTS "pos_sales_tenantId_status_idx" ON "pos_sales"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "pos_quotations_tenantId_status_idx" ON "pos_quotations"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "credit_notes_tenantId_status_idx" ON "credit_notes"("tenantId", "status");
