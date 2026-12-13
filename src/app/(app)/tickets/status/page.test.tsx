import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import TicketStatusPage from './page';
import { prisma } from '@/lib/prisma';

vi.mock('@/lib/prisma', () => ({
    prisma: {
        tenant: {
            findUnique: vi.fn(),
        },
        ticket: {
            findMany: vi.fn(),
        },
    },
}));

vi.mock('@/lib/actions', () => ({
    searchTicket: vi.fn(),
}));

vi.mock('./TicketSearchClient', () => ({
    default: ({
        demoTickets,
        initialQuery,
    }: {
        demoTickets: { id: string; title: string; deviceType: string | null }[];
        initialQuery: string;
    }) => (
        <div data-testid="ticket-search-client" data-query={initialQuery}>
            {demoTickets.map((ticket) => (
                <span key={ticket.id}>{ticket.title}</span>
            ))}
        </div>
    ),
}));

describe('TicketStatusPage', () => {
    const originalDatabaseUrl = process.env['DATABASE_URL'];

    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        if (originalDatabaseUrl === undefined) {
            delete process.env['DATABASE_URL'];
        } else {
            process.env['DATABASE_URL'] = originalDatabaseUrl;
        }
    });

    it('skips demo ticket lookup when DATABASE_URL is not configured', async () => {
        delete process.env['DATABASE_URL'];
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const element = await TicketStatusPage({});
        render(element);

        expect(prisma.tenant.findUnique).not.toHaveBeenCalled();
        expect(warnSpy).not.toHaveBeenCalled();
        expect(errorSpy).not.toHaveBeenCalled();
        expect(screen.getByTestId('ticket-search-client')).toBeDefined();

        warnSpy.mockRestore();
        errorSpy.mockRestore();
    });

    it('falls back silently when Prisma throws a known request error during demo ticket lookup', async () => {
        process.env['DATABASE_URL'] = 'postgresql://user:pass@localhost:5432/test';
        const prismaError = Object.assign(new Error('The table `public.tenants` does not exist'), {
            name: 'PrismaClientKnownRequestError',
            code: 'P2021',
        });
        vi.mocked(prisma.tenant.findUnique).mockRejectedValue(prismaError);

        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const element = await TicketStatusPage({});
        render(element);

        expect(prisma.tenant.findUnique).toHaveBeenCalledOnce();
        expect(warnSpy).not.toHaveBeenCalled();
        expect(errorSpy).not.toHaveBeenCalled();
        expect(screen.getByTestId('ticket-search-client').textContent).toBe('');

        warnSpy.mockRestore();
        errorSpy.mockRestore();
    });

    it('passes demo tickets when database is reachable and seeded', async () => {
        process.env['DATABASE_URL'] = 'postgresql://user:pass@localhost:5432/test';
        vi.mocked(prisma.tenant.findUnique).mockResolvedValue({ id: 'tenant-1' } as never);
        vi.mocked(prisma.ticket.findMany).mockResolvedValue([
            { id: 't-1', title: 'Cambio de pantalla', deviceType: 'Laptop' },
        ] as never);

        const element = await TicketStatusPage({});
        render(element);

        expect(screen.getByText('Cambio de pantalla')).toBeDefined();
    });
});
