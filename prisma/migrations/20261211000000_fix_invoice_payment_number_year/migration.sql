-- #115 (residual): INV/PAY se formateaban sin año pero las secuencias son
-- por (tenant_id, year). Al cambiar de año, last_value vuelve a 1 y
-- 'INV-0001' colisiona con el unique existente (P2002).
-- Se alinea el formato con COT/NC: INV-YYYY-NNNN / PAY-YYYY-NNNN,
-- en espejo del cambio en BillingUseCases.ts (formatSequentialDocumentNumber).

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
    NEW."invoiceNumber" := 'INV-' || v_year::TEXT || '-' || LPAD(next_num::TEXT, 4, '0');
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
    NEW."paymentNumber" := 'PAY-' || v_year::TEXT || '-' || LPAD(next_num::TEXT, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_payment_number ON "payments";
CREATE TRIGGER trg_assign_payment_number
BEFORE INSERT ON "payments"
FOR EACH ROW EXECUTE FUNCTION assign_payment_number();
