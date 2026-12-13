import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import TicketStatusPage from './page';
import { getTicketById } from '@/lib/actions';
import { RateLimitExceededError } from '@/lib/rate-limit';

vi.mock('@/lib/actions', () => ({
    getTicketById: vi.fn(),
}));

vi.mock('@/components/tickets/TicketStatusCard', () => ({
    default: ({
        ticket,
        approvalToken,
    }: {
        ticket: { id: string };
        approvalToken?: string;
    }) => (
        <div
            data-testid="ticket-status-card"
            data-ticket-id={ticket.id}
            data-approval-token={approvalToken}
        />
    ),
}));

describe('TicketStatusPage ([id])', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders the ticket card and forwards the public token for approval', async () => {
        vi.mocked(getTicketById).mockResolvedValue({ id: 'ticket-1' } as never);

        const element = await TicketStatusPage({
            params: Promise.resolve({ id: 'public-token' }),
        });
        render(element);

        const card = screen.getByTestId('ticket-status-card');
        expect(card.getAttribute('data-ticket-id')).toBe('ticket-1');
        expect(card.getAttribute('data-approval-token')).toBe('public-token');
    });

    it('renders a friendly retry state instead of a generic 500 when rate limited', async () => {
        vi.mocked(getTicketById).mockRejectedValue(new RateLimitExceededError(42));

        const element = await TicketStatusPage({
            params: Promise.resolve({ id: 'public-token' }),
        });
        render(element);

        expect(screen.getByRole('alert')).toBeDefined();
        expect(screen.getByText('Demasiadas solicitudes')).toBeDefined();
        expect(screen.getByText(/42 segundos/)).toBeDefined();
        expect(
            screen.getByRole('link', { name: 'Reintentar consulta' }).getAttribute('href'),
        ).toBe('/tickets/status/public-token');
    });

    it('rethrows unexpected errors so Next can render the proper boundary', async () => {
        const unexpectedError = new Error('NEXT_NOT_FOUND');
        vi.mocked(getTicketById).mockRejectedValue(unexpectedError);

        await expect(
            TicketStatusPage({ params: Promise.resolve({ id: 'missing' }) }),
        ).rejects.toBe(unexpectedError);
    });
});
