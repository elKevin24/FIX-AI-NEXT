import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  prismaTicketFindUnique: vi.fn(),
  tenantTicketFindUnique: vi.fn(),
  tenantTicketFindMany: vi.fn(),
  tenantTicketCount: vi.fn(),
  tenantTicketGroupBy: vi.fn(),
  tenantCustomerCount: vi.fn(),
  tenantUserFindMany: vi.fn(),
  getTenantPrisma: vi.fn(),
  printHalfLetterClient: vi.fn(),
  ticketActions: vi.fn(),
}));

vi.mock('@/auth', () => ({
  auth: mocks.auth,
}));

vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
  notFound: mocks.notFound,
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    ticket: {
      findUnique: mocks.prismaTicketFindUnique,
    },
  },
}));

vi.mock('@/lib/tenant-prisma', () => ({
  getTenantPrisma: mocks.getTenantPrisma,
}));

vi.mock('./print-half-letter/PrintHalfLetterClient', () => ({
  default: (props: unknown) => {
    mocks.printHalfLetterClient(props);
    return <div data-testid="print-half-letter-client">PrintHalfLetterClient</div>;
  },
}));

vi.mock('@/components/tickets/TicketActions', () => ({
  default: (props: unknown) => {
    mocks.ticketActions(props);
    return <div data-testid="ticket-actions">TicketActions</div>;
  },
}));

vi.mock('@/components/PageHeader', () => ({
  default: ({ title }: { title: string }) => <div data-testid="page-header">{title}</div>,
}));

vi.mock('@/components/dashboard/TicketsByStatusChart', () => ({
  default: () => <div data-testid="status-chart" />,
}));

vi.mock('@/components/dashboard/UrgentTicketsWidget', () => ({
  default: () => <div data-testid="urgent-widget" />,
}));

vi.mock('@/components/dashboard/TechnicianMetrics', () => ({
  default: () => <div data-testid="tech-metrics" />,
}));

vi.mock('@/components/dashboard/RecentTicketsTable', () => ({
  default: () => <div data-testid="recent-tickets-table" />,
}));

vi.mock('@/components/dashboard/StatCard', () => ({
  StatCard: ({ title }: { title: string }) => <div>{title}</div>,
}));

vi.mock('@/lib/actions/invoice-actions', () => ({
  getFinancialStats: vi.fn().mockResolvedValue(null),
}));

vi.mock('@/lib/actions/pos-actions', () => ({
  getPOSSalesStats: vi.fn().mockResolvedValue(null),
}));

import PrintHalfLetterPage from './print-half-letter/page';
import Ticket80mmPage from './ticket80mm/page';
import DashboardPage from '../../page';

function makeTicket(assignedToId: string | null) {
  return {
    id: '550e8400-e29b-41d4-a716-446655440000',
    ticketNumber: 'T-00042',
    title: 'Cambio de pantalla',
    description: 'Pantalla estrellada',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    deviceType: 'Smartphone',
    deviceModel: 'iPhone 14',
    serialNumber: 'SN-CONFIDENTIAL-999',
    accessories: 'Funda',
    checkInNotes: 'Sin cargador',
    createdAt: new Date('2026-01-01T10:00:00Z'),
    updatedAt: new Date('2026-01-02T10:00:00Z'),
    dueDate: null,
    estimatedCompletionDate: null,
    assignedToId,
    customer: {
      id: 'cust-1',
      name: 'Cliente Confidencial',
      email: 'secreto@cliente.com',
      phone: '5555-1234',
      address: 'Zona 10',
      dpi: '1234567890101',
      nit: '987654-3',
    },
    tenant: {
      id: 'tenant-1',
      name: 'Taller Central',
      settings: {
        businessName: 'Taller Central S.A.',
        businessNIT: '111111-1',
        businessAddress: 'Ciudad',
        businessPhone: '2222-3333',
        businessEmail: 'info@taller.com',
        currency: 'GTQ',
      },
    },
    assignedTo: assignedToId
      ? {
          id: assignedToId,
          name: 'Técnico Asignado',
          email: 'tech@taller.com',
        }
      : null,
    partsUsed: [
      {
        id: 'pu-1',
        quantity: 1,
        part: {
          id: 'part-1',
          name: 'Pantalla OLED',
          sku: 'SCR-14',
          cost: '500.00',
          price: '900.00',
          category: 'Pantallas',
        },
      },
    ],
    services: [
      {
        id: 'svc-1',
        name: 'Instalación',
        laborCost: '250.00',
      },
    ],
  };
}

describe('Print Route Authorization Guards (#81) & Dashboard Scoping (#98)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTenantPrisma.mockReturnValue({
      ticket: {
        findUnique: mocks.tenantTicketFindUnique,
        findMany: mocks.tenantTicketFindMany,
        count: mocks.tenantTicketCount,
        groupBy: mocks.tenantTicketGroupBy,
      },
      customer: {
        count: mocks.tenantCustomerCount,
      },
      user: {
        findMany: mocks.tenantUserFindMany,
      },
    });
    mocks.tenantTicketCount.mockResolvedValue(0);
    mocks.tenantCustomerCount.mockResolvedValue(0);
    mocks.tenantTicketGroupBy.mockResolvedValue([]);
    mocks.tenantTicketFindMany.mockResolvedValue([]);
    mocks.tenantUserFindMany.mockResolvedValue([]);
  });

  describe('PrintHalfLetterPage', () => {
    it('denies TECHNICIAN accessing another technician ticket without passing PII to PrintHalfLetterClient', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'tech-b', tenantId: 'tenant-1', role: 'TECHNICIAN' },
      });
      mocks.tenantTicketFindUnique.mockResolvedValue(makeTicket('tech-a'));

      const ui = await PrintHalfLetterPage({
        params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }),
      });
      render(ui);

      expect(screen.getByRole('heading', { name: /acceso denegado/i })).toBeDefined();
      expect(screen.getByRole('link', { name: /volver a tickets/i }).getAttribute('href')).toBe('/dashboard/tickets');
      expect(screen.queryByTestId('print-half-letter-client')).toBeNull();
      expect(mocks.printHalfLetterClient).not.toHaveBeenCalled();
      expect(document.body.textContent).not.toContain('Cliente Confidencial');
      expect(document.body.textContent).not.toContain('secreto@cliente.com');
      expect(document.body.textContent).not.toContain('1234567890101');
    });

    it('denies TECHNICIAN accessing an unassigned ticket without rendering PrintHalfLetterClient', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'tech-b', tenantId: 'tenant-1', role: 'TECHNICIAN' },
      });
      mocks.tenantTicketFindUnique.mockResolvedValue(makeTicket(null));

      const ui = await PrintHalfLetterPage({
        params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }),
      });
      render(ui);

      expect(screen.getByRole('heading', { name: /acceso denegado/i })).toBeDefined();
      expect(mocks.printHalfLetterClient).not.toHaveBeenCalled();
    });

    it('allows TECHNICIAN accessing their own assigned ticket', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'tech-a', tenantId: 'tenant-1', role: 'TECHNICIAN' },
      });
      mocks.tenantTicketFindUnique.mockResolvedValue(makeTicket('tech-a'));

      const ui = await PrintHalfLetterPage({
        params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }),
      });
      render(ui);

      expect(screen.getByTestId('print-half-letter-client')).toBeDefined();
      expect(mocks.printHalfLetterClient).toHaveBeenCalledWith(
        expect.objectContaining({
          ticket: expect.objectContaining({ id: '550e8400-e29b-41d4-a716-446655440000' }),
        })
      );
    });

    it('allows ADMIN accessing any tenant ticket', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'admin-1', tenantId: 'tenant-1', role: 'ADMIN' },
      });
      mocks.tenantTicketFindUnique.mockResolvedValue(makeTicket('tech-a'));

      const ui = await PrintHalfLetterPage({
        params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }),
      });
      render(ui);

      expect(screen.getByTestId('print-half-letter-client')).toBeDefined();
      expect(mocks.printHalfLetterClient).toHaveBeenCalledTimes(1);
    });

    it('uses platform prisma for SUPER_ADMIN and renders PrintHalfLetterClient', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'sa-1', tenantId: 'tenant-1', role: 'SUPER_ADMIN' },
      });
      mocks.prismaTicketFindUnique.mockResolvedValue(makeTicket('tech-a'));

      const ui = await PrintHalfLetterPage({
        params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }),
      });
      render(ui);

      expect(mocks.prismaTicketFindUnique).toHaveBeenCalledTimes(1);
      expect(mocks.getTenantPrisma).not.toHaveBeenCalled();
      expect(screen.getByTestId('print-half-letter-client')).toBeDefined();
    });
  });

  describe('Ticket80mmPage', () => {
    it('denies TECHNICIAN accessing another technician ticket without passing PII to TicketActions', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'tech-b', tenantId: 'tenant-1', role: 'TECHNICIAN' },
      });
      mocks.tenantTicketFindUnique.mockResolvedValue(makeTicket('tech-a'));

      const ui = await Ticket80mmPage({
        params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }),
      });
      render(ui);

      expect(screen.getByRole('heading', { name: /acceso denegado/i })).toBeDefined();
      expect(screen.getByRole('link', { name: /volver a tickets/i }).getAttribute('href')).toBe('/dashboard/tickets');
      expect(screen.queryByTestId('ticket-actions')).toBeNull();
      expect(mocks.ticketActions).not.toHaveBeenCalled();
      expect(document.body.textContent).not.toContain('Cliente Confidencial');
      expect(document.body.textContent).not.toContain('secreto@cliente.com');
      expect(document.body.textContent).not.toContain('1234567890101');
    });

    it('denies TECHNICIAN accessing an unassigned ticket without rendering TicketActions', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'tech-b', tenantId: 'tenant-1', role: 'TECHNICIAN' },
      });
      mocks.tenantTicketFindUnique.mockResolvedValue(makeTicket(null));

      const ui = await Ticket80mmPage({
        params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }),
      });
      render(ui);

      expect(screen.getByRole('heading', { name: /acceso denegado/i })).toBeDefined();
      expect(mocks.ticketActions).not.toHaveBeenCalled();
    });

    it('allows TECHNICIAN accessing their own assigned ticket', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'tech-a', tenantId: 'tenant-1', role: 'TECHNICIAN' },
      });
      mocks.tenantTicketFindUnique.mockResolvedValue(makeTicket('tech-a'));

      const ui = await Ticket80mmPage({
        params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }),
      });
      render(ui);

      expect(screen.getByTestId('ticket-actions')).toBeDefined();
      expect(mocks.ticketActions).toHaveBeenCalledWith(
        expect.objectContaining({
          ticket: expect.objectContaining({ id: '550e8400-e29b-41d4-a716-446655440000' }),
        })
      );
    });

    it('allows ADMIN accessing any tenant ticket', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'admin-1', tenantId: 'tenant-1', role: 'ADMIN' },
      });
      mocks.tenantTicketFindUnique.mockResolvedValue(makeTicket('tech-a'));

      const ui = await Ticket80mmPage({
        params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }),
      });
      render(ui);

      expect(screen.getByTestId('ticket-actions')).toBeDefined();
      expect(mocks.ticketActions).toHaveBeenCalledTimes(1);
    });

    it('uses platform prisma for SUPER_ADMIN and renders TicketActions', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'sa-1', tenantId: 'tenant-1', role: 'SUPER_ADMIN' },
      });
      mocks.prismaTicketFindUnique.mockResolvedValue(makeTicket('tech-a'));

      const ui = await Ticket80mmPage({
        params: Promise.resolve({ id: '550e8400-e29b-41d4-a716-446655440000' }),
      });
      render(ui);

      expect(mocks.prismaTicketFindUnique).toHaveBeenCalledTimes(1);
      expect(mocks.getTenantPrisma).not.toHaveBeenCalled();
      expect(screen.getByTestId('ticket-actions')).toBeDefined();
    });
  });

  describe('DashboardPage ticket scoping (#98)', () => {
    it('scopes urgentTickets, recentTickets, and ticket counters for TECHNICIAN (!canViewAllTickets)', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'tech-a', tenantId: 'tenant-1', role: 'TECHNICIAN', name: 'Tech A' },
      });

      const ui = await DashboardPage();
      render(ui);

      const expectedOR = [
        { assignedToId: 'tech-a' },
        { status: 'OPEN', assignedToId: null },
      ];

      expect(mocks.tenantTicketFindMany).toHaveBeenCalledTimes(2);
      for (const call of mocks.tenantTicketFindMany.mock.calls) {
        expect(call[0].where).toEqual(
          expect.objectContaining({
            OR: expectedOR,
          })
        );
      }

      expect(mocks.tenantTicketCount).toHaveBeenCalledTimes(3);
      for (const call of mocks.tenantTicketCount.mock.calls) {
        expect(call[0].where).toEqual(
          expect.objectContaining({
            OR: expectedOR,
          })
        );
      }

      expect(mocks.tenantTicketGroupBy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expectedOR,
          }),
        })
      );
    });

    it('does not restrict urgentTickets or recentTickets with OR filter for ADMIN (canViewAllTickets)', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: 'admin-1', tenantId: 'tenant-1', role: 'ADMIN', name: 'Admin' },
      });

      const ui = await DashboardPage();
      render(ui);

      expect(mocks.tenantTicketFindMany).toHaveBeenCalledTimes(2);
      for (const call of mocks.tenantTicketFindMany.mock.calls) {
        expect(call[0].where.OR).toBeUndefined();
      }
    });
  });
});
