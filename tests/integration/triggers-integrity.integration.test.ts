/* eslint-disable security/detect-non-literal-fs-filename */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';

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

const dbUrl = process.env['DATABASE_URL'] || '';
const HAS_REAL_DB =
    process.env['RUN_DB_INTEGRATION_TESTS'] === 'true' && Boolean(dbUrl);

function createClient(connectionString: string): PrismaClient {
    const adapter =
        connectionString.includes('neon.tech') || connectionString.includes('neon.build')
            ? new PrismaNeon({ connectionString })
            : new PrismaPg({ connectionString });
    return new PrismaClient({ adapter });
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
});

describe.skipIf(!HAS_REAL_DB)(
    'Live PostgreSQL Trigger Execution (RUN_DB_INTEGRATION_TESTS=true)',
    () => {
        let prisma: PrismaClient;
        const runSuffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

        beforeAll(() => {
            prisma = createClient(dbUrl);
        });

        afterAll(async () => {
            await prisma?.$disconnect();
        });

        async function createTenantFixture(label: string) {
            const tenant = await prisma.tenant.create({
                data: {
                    name: `Trigger ${label} ${runSuffix}`,
                    slug: `trg-${label}-${runSuffix}`,
                },
            });
            const user = await prisma.user.create({
                data: {
                    email: `trg-${label}-${runSuffix}@example.com`,
                    password: 'not-used-in-integration-test',
                    name: `Trigger ${label}`,
                    role: 'ADMIN',
                    tenantId: tenant.id,
                },
            });
            return { tenant, user };
        }

        async function cleanupTenant(tenantId: string) {
            // Delete in FK order; pos_sale_items deletion restores stock first.
            await prisma.pOSSaleItem.deleteMany({ where: { sale: { tenantId } } });
            await prisma.pOSSale.deleteMany({ where: { tenantId } });
            await prisma.payment.deleteMany({ where: { tenantId } });
            await prisma.invoice.deleteMany({ where: { tenantId } });
            await prisma.ticket.deleteMany({ where: { tenantId } });
            await prisma.customer.deleteMany({ where: { tenantId } });
            await prisma.part.deleteMany({ where: { tenantId } });
            await prisma.user.deleteMany({ where: { tenantId } });
            await prisma.tenant.delete({ where: { id: tenantId } });
        }

        it('assigns per-tenant sequential POS sale numbers via assign_sale_number', async () => {
            const tenantA = await createTenantFixture('sale-number-a');
            const tenantB = await createTenantFixture('sale-number-b');
            try {
                const first = await prisma.pOSSale.create({
                    data: { saleNumber: '', tenantId: tenantA.tenant.id, createdById: tenantA.user.id },
                });
                const second = await prisma.pOSSale.create({
                    data: { saleNumber: '', tenantId: tenantA.tenant.id, createdById: tenantA.user.id },
                });
                const otherTenantFirst = await prisma.pOSSale.create({
                    data: { saleNumber: '', tenantId: tenantB.tenant.id, createdById: tenantB.user.id },
                });

                expect(first.saleNumber).toBe('S-1');
                expect(second.saleNumber).toBe('S-2');
                expect(otherTenantFirst.saleNumber).toBe('S-1');
            } finally {
                await cleanupTenant(tenantA.tenant.id);
                await cleanupTenant(tenantB.tenant.id);
            }
        });

        it('decrements/restores stock on pos_sale_items and blocks overselling', async () => {
            const { tenant, user } = await createTenantFixture('stock');
            try {
                const part = await prisma.part.create({
                    data: {
                        name: `Trigger Screen ${runSuffix}`,
                        sku: `TRG-${runSuffix}`,
                        quantity: 5,
                        cost: 10,
                        price: 20,
                        tenantId: tenant.id,
                        createdById: user.id,
                        updatedById: user.id,
                    },
                });
                const sale = await prisma.pOSSale.create({
                    data: { saleNumber: '', tenantId: tenant.id, createdById: user.id },
                });
                const item = await prisma.pOSSaleItem.create({
                    data: { saleId: sale.id, partId: part.id, quantity: 2, unitPrice: 20 },
                });
                expect((await prisma.part.findUniqueOrThrow({ where: { id: part.id } })).quantity).toBe(3);

                await prisma.pOSSaleItem.update({ where: { id: item.id }, data: { quantity: 5 } });
                expect((await prisma.part.findUniqueOrThrow({ where: { id: part.id } })).quantity).toBe(0);

                await expect(
                    prisma.pOSSaleItem.create({
                        data: { saleId: sale.id, partId: part.id, quantity: 1, unitPrice: 20 },
                    })
                ).rejects.toThrow(/Stock insuficiente/);

                await prisma.pOSSaleItem.delete({ where: { id: item.id } });
                expect((await prisma.part.findUniqueOrThrow({ where: { id: part.id } })).quantity).toBe(5);
            } finally {
                await cleanupTenant(tenant.id);
            }
        });

        it('assigns per-tenant invoice and payment numbers via SQL triggers (#115)', async () => {
            const { tenant, user } = await createTenantFixture('invoice-number');
            const year = new Date().getFullYear();
            try {
                const customer = await prisma.customer.create({
                    data: { name: `Trigger Customer ${runSuffix}`, tenantId: tenant.id, createdById: user.id, updatedById: user.id },
                });
                const ticketOne = await prisma.ticket.create({
                    data: {
                        title: 'Trigger invoice 1',
                        description: 'Trigger test',
                        tenantId: tenant.id,
                        customerId: customer.id,
                        createdById: user.id,
                        updatedById: user.id,
                    },
                });
                const ticketTwo = await prisma.ticket.create({
                    data: {
                        title: 'Trigger invoice 2',
                        description: 'Trigger test',
                        tenantId: tenant.id,
                        customerId: customer.id,
                        createdById: user.id,
                        updatedById: user.id,
                    },
                });

                const invoiceOne = await prisma.invoice.create({
                    data: {
                        invoiceNumber: '',
                        ticketId: ticketOne.id,
                        customerId: customer.id,
                        customerName: customer.name,
                        tenantId: tenant.id,
                        createdById: user.id,
                        updatedById: user.id,
                    },
                });
                const invoiceTwo = await prisma.invoice.create({
                    data: {
                        invoiceNumber: '',
                        ticketId: ticketTwo.id,
                        customerId: customer.id,
                        customerName: customer.name,
                        tenantId: tenant.id,
                        createdById: user.id,
                        updatedById: user.id,
                    },
                });

                expect(invoiceOne.invoiceNumber).toBe(`INV-${year}-0001`);
                expect(invoiceTwo.invoiceNumber).toBe(`INV-${year}-0002`);

                const payment = await prisma.payment.create({
                    data: {
                        paymentNumber: '',
                        invoiceId: invoiceOne.id,
                        amount: 10,
                        paymentMethod: 'CASH',
                        tenantId: tenant.id,
                        receivedById: user.id,
                    },
                });
                expect(payment.paymentNumber).toBe(`PAY-${year}-0001`);
            } finally {
                await cleanupTenant(tenant.id);
            }
        });
    }
);
