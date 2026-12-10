import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createTicket } from './actions';
import { prisma } from './prisma';
import { auth } from '@/auth';
import { CreateTicketUseCase } from '@/use-cases/tickets/CreateTicketUseCase';

// Mock auth
vi.mock('@/auth', () => ({
    auth: vi.fn(),
    signIn: vi.fn(),
}));

// Mock notifications to avoid errors
vi.mock('./ticket-notifications', () => ({
    notifyTicketCreated: vi.fn(),
}));

vi.mock('next/navigation', () => ({
    redirect: vi.fn(),
}));

describe('Enhanced Ticket Creation Flow (Unit — #117)', () => {
    const tenantId = '550e8400-e29b-41d4-a716-446655440010';
    const userId = '550e8400-e29b-41d4-a716-446655440011';
    const partId = '550e8400-e29b-41d4-a716-446655440012';

    beforeEach(() => {
        vi.clearAllMocks();
        (auth as ReturnType<typeof vi.fn>).mockResolvedValue({
            user: {
                id: userId,
                tenantId,
                email: 'tech@test.com',
                role: 'TECHNICIAN',
            },
        });
    });

    it('passes existing customer email lookup payload cleanly to CreateTicketUseCase', async () => {
        const executeSpy = vi.spyOn(CreateTicketUseCase, 'execute').mockResolvedValueOnce({
            id: 'ticket-1',
        } as never);

        const formData = new FormData();
        formData.append('title', 'Test Ticket');
        formData.append('description', 'Test Description');
        formData.append('deviceType', 'PC');
        formData.append('customerName', 'Different Name');
        formData.append('customerEmail', 'unique@client.com');

        await createTicket(null, formData);

        expect(executeSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                tenantId,
                userId,
                customerInfo: expect.objectContaining({
                    customerName: 'Different Name',
                    customerEmail: 'unique@client.com',
                }),
                ticketData: expect.objectContaining({
                    title: 'Test Ticket',
                    description: 'Test Description',
                    deviceType: 'PC',
                }),
            })
        );
        executeSpy.mockRestore();
    });

    it('parses and forwards initialParts JSON payload for atomic stock consumption', async () => {
        const executeSpy = vi.spyOn(CreateTicketUseCase, 'execute').mockResolvedValueOnce({
            id: 'ticket-2',
        } as never);

        const formData = new FormData();
        formData.append('title', 'Stock Test');
        formData.append('description', 'Testing stock');
        formData.append('customerName', 'Stock Client');
        formData.append('initialParts', JSON.stringify([{ partId, quantity: 2 }]));

        await createTicket(null, formData);

        expect(executeSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                ticketData: expect.objectContaining({
                    title: 'Stock Test',
                    initialParts: [{ partId, quantity: 2 }],
                }),
            })
        );
        executeSpy.mockRestore();
    });

    it('forwards custom initial status and priority when provided', async () => {
        const executeSpy = vi.spyOn(CreateTicketUseCase, 'execute').mockResolvedValueOnce({
            id: 'ticket-3',
        } as never);

        const formData = new FormData();
        formData.append('title', 'Custom Status Ticket');
        formData.append('description', 'Desc');
        formData.append('status', 'IN_PROGRESS');
        formData.append('priority', 'URGENT');
        formData.append('customerName', 'Status Client');

        await createTicket(null, formData);

        expect(executeSpy).toHaveBeenCalledWith(
            expect.objectContaining({
                ticketData: expect.objectContaining({
                    status: 'IN_PROGRESS',
                    priority: 'URGENT',
                }),
            })
        );
        executeSpy.mockRestore();
    });

    it('rejects VIEWER role before calling CreateTicketUseCase', async () => {
        const executeSpy = vi.spyOn(CreateTicketUseCase, 'execute');
        (auth as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
            user: {
                id: userId,
                tenantId,
                email: 'viewer@test.com',
                role: 'VIEWER',
            },
        });

        const formData = new FormData();
        formData.append('title', 'Blocked Ticket');
        formData.append('description', 'Desc');
        formData.append('customerName', 'Client');

        const res = await createTicket(null, formData);
        expect(res?.success).toBe(false);
        expect(res?.message).toContain('permiso');
        expect(executeSpy).not.toHaveBeenCalled();
        executeSpy.mockRestore();
    });
});

describe.skipIf(process.env['RUN_DB_INTEGRATION_TESTS'] !== 'true')(
    'Enhanced Ticket Creation Flow (Live PostgreSQL Integration)',
    () => {
        let tenantId: string;
        let userId: string;

        beforeEach(async () => {
            vi.clearAllMocks();

            const tenant = await prisma.tenant.create({
                data: {
                    name: 'Test Tenant',
                    slug: `test-tenant-${Date.now()}`,
                },
            });
            tenantId = tenant.id;

            const user = await prisma.user.create({
                data: {
                    email: `tech-${Date.now()}@test.com`,
                    password: 'hashedpassword',
                    role: 'TECHNICIAN',
                    tenantId: tenant.id,
                    name: 'Test Tech',
                },
            });
            userId = user.id;

            (auth as ReturnType<typeof vi.fn>).mockResolvedValue({
                user: {
                    id: userId,
                    tenantId,
                    email: user.email,
                    role: user.role,
                },
            });
        });

        afterEach(async () => {
            await prisma.auditLog.deleteMany({ where: { tenantId } });
            await prisma.partUsage.deleteMany({ where: { ticket: { tenantId } } });
            await prisma.ticket.deleteMany({ where: { tenantId } });
            await prisma.customer.deleteMany({ where: { tenantId } });
            await prisma.part.deleteMany({ where: { tenantId } });
            await prisma.user.deleteMany({ where: { tenantId } });
            await prisma.tenant.delete({ where: { id: tenantId } });
        });

        it('should find existing customer by email instead of creating duplicate', async () => {
            await prisma.customer.create({
                data: {
                    name: 'Existing Client',
                    email: 'unique@client.com',
                    tenantId,
                },
            });

            const formData = new FormData();
            formData.append('title', 'Test Ticket');
            formData.append('description', 'Test Description');
            formData.append('deviceType', 'PC');
            formData.append('customerName', 'Different Name');
            formData.append('customerEmail', 'unique@client.com');

            await createTicket(null, formData);

            const customers = await prisma.customer.findMany({ where: { tenantId } });
            const tickets = await prisma.ticket.findMany({ where: { tenantId }, include: { customer: true } });

            expect(customers.length).toBe(1);
            expect(tickets[0]?.customer?.email).toBe('unique@client.com');
            expect(tickets[0]?.customer?.name).toBe('Existing Client');
        });

        it('should consume stock when initialParts provided', async () => {
            const part = await prisma.part.create({
                data: {
                    name: 'Test Part',
                    quantity: 10,
                    cost: 10,
                    price: 20,
                    tenantId,
                },
            });

            const formData = new FormData();
            formData.append('title', 'Stock Test');
            formData.append('description', 'Testing stock');
            formData.append('customerName', 'Stock Client');
            formData.append('initialParts', JSON.stringify([{ partId: part.id, quantity: 2 }]));

            await createTicket(null, formData);

            const updatedPart = await prisma.part.findUnique({ where: { id: part.id } });
            expect(updatedPart?.quantity).toBe(8);

            const usage = await prisma.partUsage.findFirst({ where: { partId: part.id } });
            expect(usage).toBeTruthy();
            expect(usage?.quantity).toBe(2);
        });

        it('should allow custom initial status and priority', async () => {
            const formData = new FormData();
            formData.append('title', 'Custom Status Ticket');
            formData.append('description', 'Desc');
            formData.append('status', 'IN_PROGRESS');
            formData.append('priority', 'URGENT');
            formData.append('customerName', 'Status Client');

            await createTicket(null, formData);

            const ticket = await prisma.ticket.findFirst({ where: { title: 'Custom Status Ticket', tenantId } });
            expect(ticket?.status).toBe('IN_PROGRESS');
            expect(ticket?.priority).toBe('URGENT');
        });
    }
);
