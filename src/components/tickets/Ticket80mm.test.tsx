import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import QRCode from 'qrcode';
import Ticket80mm from './Ticket80mm';
import type { Ticket80mmData } from '@/types/ticket80mm';

vi.mock('qrcode', () => ({
    default: {
        toDataURL: vi.fn(),
    },
}));

const baseTicket: Ticket80mmData = {
    id: '11112222-3333-4444-5555-666677778888',
    publicAccessToken: '99998888-7777-4666-8555-444433332222',
    ticketNumber: 'SAT-2026-00001',
    title: 'Laptop sin encendido',
    description: 'El equipo no responde al botón de encendido.',
    status: 'WAITING_APPROVAL',
    priority: 'MEDIUM',
    deviceType: 'Laptop',
    deviceModel: null,
    serialNumber: null,
    accessories: null,
    checkInNotes: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    estimatedCompletionDate: null,
    dueDate: null,
    customer: {
        id: 'customer-1',
        name: 'Cliente de Prueba',
        email: null,
        phone: null,
        dpi: null,
        nit: null,
    },
    tenant: {
        id: 'tenant-1',
        name: 'Taller de Prueba',
    },
    assignedTo: null,
    partsUsed: [],
    services: [],
};

describe('Ticket80mm public QR', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(QRCode.toDataURL).mockResolvedValue('data:image/png;base64,qr' as never);
    });

    it('uses publicAccessToken in the public status URL', async () => {
        render(<Ticket80mm ticket={baseTicket} baseUrl="https://taller.example" />);

        await waitFor(() => {
            expect(QRCode.toDataURL).toHaveBeenCalledWith(
                'https://taller.example/tickets/status/99998888-7777-4666-8555-444433332222',
                expect.any(Object),
            );
        });
    });

    it('falls back to the full ticket id when no public token is available', async () => {
        render(
            <Ticket80mm
                ticket={{ ...baseTicket, publicAccessToken: null }}
                baseUrl="https://taller.example"
            />,
        );

        await waitFor(() => {
            expect(QRCode.toDataURL).toHaveBeenCalledWith(
                'https://taller.example/tickets/status/11112222-3333-4444-5555-666677778888',
                expect.any(Object),
            );
        });
    });
});
