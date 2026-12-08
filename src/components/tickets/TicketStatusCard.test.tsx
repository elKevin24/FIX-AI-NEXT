import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TicketStatusCard from './TicketStatusCard';
import { publicCustomerApproval } from '@/lib/actions';

vi.mock('@/lib/actions', () => ({
    publicCustomerApproval: vi.fn(),
}));

const ticketId = '11112222-3333-4444-5555-666677778888';
const approvalToken = '99998888-7777-4666-8555-444433332222';

const baseTicket = {
    id: ticketId,
    ticketNumber: 'SAT-2026-00001',
    title: 'Laptop sin encendido',
    description: 'Presupuesto de diagnóstico y reparación.',
    status: 'WAITING_APPROVAL',
    priority: 'HIGH',
    deviceType: 'Laptop',
    deviceModel: 'HP Pavilion',
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    tenant: {
        id: 'tenant-1',
        name: 'Taller de Prueba',
    },
    assignedTo: null,
};

describe('TicketStatusCard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('translates every public ticket status without exposing raw enums', () => {
        const statuses = [
            ['OPEN', 'Abierto'],
            ['WAITING_APPROVAL', 'Esperando aprobación'],
            ['IN_PROGRESS', 'En progreso'],
            ['WAITING_FOR_PARTS', 'Esperando repuestos'],
            ['RESOLVED', 'Resuelto'],
            ['CLOSED', 'Cerrado'],
            ['CANCELLED', 'Cancelado'],
            ['REJECTED', 'Rechazado'],
            ['DELETED', 'Eliminado'],
        ] as const;
        const { rerender } = render(
            <TicketStatusCard ticket={{ ...baseTicket, status: 'OPEN' }} />,
        );

        for (const [status, label] of statuses) {
            rerender(<TicketStatusCard ticket={{ ...baseTicket, status }} />);
            expect(screen.getByText(label)).toBeDefined();
            expect(screen.queryByText(status)).toBeNull();
        }
    });

    it('translates every public ticket priority without exposing raw enums', () => {
        const priorities = [
            ['LOW', 'Baja'],
            ['MEDIUM', 'Media'],
            ['HIGH', 'Alta'],
            ['URGENT', 'Urgente'],
        ] as const;
        const { rerender } = render(
            <TicketStatusCard ticket={{ ...baseTicket, status: 'RESOLVED', priority: 'LOW' }} />,
        );

        for (const [priority, label] of priorities) {
            rerender(
                <TicketStatusCard
                    ticket={{ ...baseTicket, status: 'RESOLVED', priority }}
                />,
            );
            expect(screen.getByText(`Prioridad ${label}`)).toBeDefined();
            expect(screen.queryByText(`Prioridad ${priority}`, { exact: true })).toBeNull();
        }
    });

    it('passes the approval token, exposes pending state and applies the returned status', async () => {
        let resolveApproval!: (value: {
            success: boolean;
            message: string;
            ticketId: string;
            newStatus: string;
        }) => void;
        vi.mocked(publicCustomerApproval).mockReturnValue(new Promise((resolve) => {
            resolveApproval = resolve;
        }));

        render(<TicketStatusCard ticket={baseTicket} approvalToken={approvalToken} />);
        fireEvent.click(screen.getByRole('button', { name: 'Aprobar presupuesto' }));

        const pendingButton = screen.getByRole('button', { name: 'Aprobando...' });
        expect((pendingButton as HTMLButtonElement).disabled).toBe(true);
        expect(publicCustomerApproval).toHaveBeenCalledWith(
            ticketId,
            'APPROVE',
            undefined,
            approvalToken,
        );

        resolveApproval({
            success: true,
            message: 'Presupuesto aprobado correctamente.',
            ticketId,
            newStatus: 'IN_PROGRESS',
        });

        expect(await screen.findByText('Presupuesto aprobado correctamente.')).toBeDefined();
        expect(screen.getByText('En progreso')).toBeDefined();
        expect(screen.queryByRole('button', { name: 'Aprobar presupuesto' })).toBeNull();
    });

    it('rejects with an accessible reason field and applies the returned status', async () => {
        vi.mocked(publicCustomerApproval).mockResolvedValue({
            success: true,
            message: 'Presupuesto rechazado correctamente.',
            ticketId,
            newStatus: 'CANCELLED',
        });

        render(<TicketStatusCard ticket={baseTicket} approvalToken={approvalToken} />);
        fireEvent.click(screen.getByRole('button', { name: 'Rechazar presupuesto' }));

        const reason = screen.getByLabelText('Motivo del rechazo (opcional)');
        fireEvent.change(reason, { target: { value: '  Fuera de mi presupuesto  ' } });
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar rechazo' }));

        await waitFor(() => {
            expect(publicCustomerApproval).toHaveBeenCalledWith(
                ticketId,
                'REJECT',
                'Fuera de mi presupuesto',
                approvalToken,
            );
        });
        expect(await screen.findByText('Presupuesto rechazado correctamente.')).toBeDefined();
        expect(screen.getByText('Cancelado')).toBeDefined();
        expect(screen.queryByLabelText('Motivo del rechazo (opcional)')).toBeNull();
    });

    it('does not offer approval actions for enumerable ticket numbers or id prefixes', () => {
        const { rerender } = render(
            <TicketStatusCard ticket={baseTicket} approvalToken="SAT-2026-00001" />,
        );

        expect(screen.queryByRole('button', { name: 'Aprobar presupuesto' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Rechazar presupuesto' })).toBeNull();

        rerender(<TicketStatusCard ticket={baseTicket} approvalToken="11112222" />);

        expect(screen.queryByRole('button', { name: 'Aprobar presupuesto' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Rechazar presupuesto' })).toBeNull();
        expect(publicCustomerApproval).not.toHaveBeenCalled();
    });

    it('shows action errors and keeps the pending approval available', async () => {
        vi.mocked(publicCustomerApproval).mockResolvedValue({
            success: false,
            message: 'Token de autorización inválido',
            ticketId,
            newStatus: '',
        });

        render(<TicketStatusCard ticket={baseTicket} approvalToken={approvalToken} />);
        fireEvent.click(screen.getByRole('button', { name: 'Aprobar presupuesto' }));

        expect((await screen.findByRole('alert')).textContent).toContain('Token de autorización inválido');
        expect(screen.getByText('Esperando aprobación')).toBeDefined();
        expect(
            (screen.getByRole('button', { name: 'Aprobar presupuesto' }) as HTMLButtonElement).disabled,
        ).toBe(false);
    });
});
