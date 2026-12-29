-- #155: Drop legacy pre-squash triggers on part_usages that conflicted with
-- sync_part_inventory_trigger and caused double stock deductions on INSERT + approval UPDATE.
-- NOTE: prevent_negative_stock() function is intentionally kept because pos_sale_items still uses it.

DROP TRIGGER IF EXISTS trg_update_stock_on_usage ON "part_usages";
DROP TRIGGER IF EXISTS trg_prevent_negative_stock ON "part_usages";
DROP FUNCTION IF EXISTS update_stock_on_usage();
