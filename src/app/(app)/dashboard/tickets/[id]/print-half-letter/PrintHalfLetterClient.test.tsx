import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import QRCode from 'qrcode';
import PrintHalfLetterClient, {
    type HalfLetterPrintTicketData,
} from './PrintHalfLetterClient';

vi.mock('qrcode', () => ({
    default: {
        toDataURL: vi.fn(),
    },
}));

const baseTicket: HalfLetterPrintTicketData = {
    id: '11112222-3333-4444-5555-666677778888',
    publicAccessToken: '99998888-7777-4666-8555-444433332222',
    ticketNumber: 'SAT-2026-00001',
    title: 'Laptop sin encendido',
    description: 'El equipo no responde al botón de encendido.',
    status: 'WAITING_APPROVAL',
    priority: 'MEDIUM',
    deviceType: 'Laptop',
    createdAt: '2026-12-01T12:00:00.000Z',
    customer: {
        id: 'customer-1',
        name: 'Cliente de Prueba',
    },
    tenant: {
        id: 'tenant-1',
        name: 'Taller de Prueba',
    },
    partsUsed: [],
    services: [],
};

describe('PrintHalfLetterClient public QR', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(QRCode.toDataURL).mockResolvedValue('data:image/png;base64,qr' as never);
    });

    it('uses publicAccessToken in the public status URL', async () => {
        render(<PrintHalfLetterClient ticket={baseTicket} />);

        await waitFor(() => {
            expect(QRCode.toDataURL).toHaveBeenCalledWith(
                `${window.location.origin}/tickets/status/99998888-7777-4666-8555-444433332222`,
                expect.any(Object),
            );
        });
    });

    it('falls back to the full ticket id when no public token is available', async () => {
        render(<PrintHalfLetterClient ticket={{ ...baseTicket, publicAccessToken: null }} />);

        await waitFor(() => {
            expect(QRCode.toDataURL).toHaveBeenCalledWith(
                `${window.location.origin}/tickets/status/11112222-3333-4444-5555-666677778888`,
                expect.any(Object),
            );
        });
    });
});
