/* eslint-disable security/detect-non-literal-fs-filename */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { prisma } from '@/lib/prisma';

const MIGRATIONS_DIR = path.join(process.cwd(), 'prisma', 'migrations');

function readAllMigrationSql(): string {
    const entries = fs
        .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort();

    return entries
        .map((dir) => {
            const sqlPath = path.join(MIGRATIONS_DIR, dir, 'migration.sql');
            return fs.existsSync(sqlPath) ? fs.readFileSync(sqlPath, 'utf8') : '';
        })
        .join('\n\n');
}

describe('Database & Triggers Verification Suite (#115, #116, #117, #118)', () => {
    const allSql = readAllMigrationSql();
    const ola5Sql = fs.readFileSync(
        path.join(MIGRATIONS_DIR, '20261208210000_ola5_schema_sequences_integrity', 'migration.sql'),
        'utf8'
    );

    it('defines stock integrity and POS inventory triggers in SQL migrations', () => {
        expect(allSql).toContain('prevent_negative_stock');
        expect(allSql).toContain('update_stock_on_pos_sale_item');
        expect(allSql).toContain('assign_sale_number');
        expect(allSql).toContain('purge_old_audit_data');
    });

    it('defines atomic document sequence tables and triggers for INV-, PAY-, COT-, NC- (#115)', () => {
        const expectedTables = [
            'invoice_sequences',
            'payment_sequences',
            'quotation_sequences',
            'credit_note_sequences',
        ];
        for (const table of expectedTables) {
            expect(ola5Sql).toContain(`CREATE TABLE IF NOT EXISTS "${table}"`);
        }

        const expectedTriggers = [
            'trg_assign_invoice_number',
            'trg_assign_payment_number',
            'trg_assign_quotation_number',
            'trg_assign_credit_note_number',
        ];
        for (const trigger of expectedTriggers) {
            expect(ola5Sql).toContain(`CREATE TRIGGER ${trigger}`);
        }
    });

    it('enforces tenantId column and FK on technician_unavailabilities (#94)', () => {
        expect(ola5Sql).toContain('ALTER TABLE "technician_unavailabilities"');
        expect(ola5Sql).toContain('ADD COLUMN IF NOT EXISTS "tenantId" UUID');
        expect(ola5Sql).toContain('technician_unavailabilities_tenantId_fkey');
        expect(ola5Sql).toContain('technician_unavailabilities_tenantId_userId_isActive_idx');
    });

    it('enforces multi-tenant user email uniqueness, password_reset_tokens map, and TicketPriority enum (#118)', () => {
        expect(ola5Sql).toContain('users_email_tenantId_key');
        expect(ola5Sql).toContain('RENAME TO "password_reset_tokens"');
        expect(ola5Sql).toContain('TYPE "TicketPriority"');
    });

    it('defines explicit ON DELETE CASCADE and SET NULL referential rules (#116)', () => {
        expect(ola5Sql).toContain('purchase_items_purchaseOrderId_fkey');
        expect(ola5Sql).toContain('ON DELETE CASCADE');
        expect(ola5Sql).toContain('ON DELETE SET NULL');
        expect(ola5Sql).toContain('part_usages_ticketId_fkey');
        expect(ola5Sql).toContain('invoice_history_invoiceId_fkey');
        expect(ola5Sql).toContain('notifications_userId_fkey');
        expect(ola5Sql).toContain('session_logs_userId_fkey');
    });

    describe.skipIf(process.env['RUN_DB_INTEGRATION_TESTS'] !== 'true')(
        'Live PostgreSQL Trigger Execution',
        () => {
            it('rejects negative inventory quantities via PostgreSQL trigger/constraint', async () => {
                const tenant = await prisma.tenant.create({
                    data: { name: 'Trigger Test Tenant', slug: `trg-test-${Date.now()}` },
                });
                const part = await prisma.part.create({
                    data: {
                        name: 'Trigger Screen',
                        quantity: 2,
                        cost: 10,
                        price: 20,
                        tenantId: tenant.id,
                    },
                });

                try {
                    await expect(
                        prisma.part.update({
                            where: { id: part.id },
                            data: { quantity: -1 },
                        })
                    ).rejects.toThrow();
                } finally {
                    await prisma.part.deleteMany({ where: { tenantId: tenant.id } });
                    await prisma.tenant.delete({ where: { id: tenant.id } });
                }
            });
        }
    );
});
