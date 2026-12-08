import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const mocks = vi.hoisted(() => ({
  sendEmail: vi.fn().mockResolvedValue(undefined),
  createNotification: vi.fn().mockResolvedValue(undefined),
  getTenantPrisma: vi.fn(),
}));

vi.mock('./email-service', () => ({
  sendEmail: mocks.sendEmail,
}));

vi.mock('./notification-service', () => ({
  createNotification: mocks.createNotification,
}));

vi.mock('@/lib/tenant-prisma', () => ({
  getTenantPrisma: mocks.getTenantPrisma,
}));

import {
  notifyPartsApprovalRequired,
  notifyTicketStatusChange,
  notifyTechnicianAssigned,
  notifyTicketCreated,
  getPublicTicketLink,
} from './ticket-notifications';

describe('ticket-notifications (#100)', () => {
  const baseTicket = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    ticketNumber: 'TK-1001',
    publicAccessToken: 'pub-token-abc123',
    title: 'Laptop Repair',
    status: 'IN_PROGRESS',
    tenantId: 'tenant-1',
    customerId: 'cust-1',
    deviceType: 'Laptop',
    deviceModel: 'ThinkPad X1',
    assignedToId: 'tech-1',
    customer: {
      id: 'cust-1',
      name: 'María Pérez',
      email: 'maria@example.com',
    },
    assignedTo: {
      name: 'Juan Técnico',
      email: 'juan@taller.com',
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('builds public customer ticket link using publicAccessToken and never /dashboard/tickets/', () => {
    const link = getPublicTicketLink(baseTicket);
    expect(link).toContain('/tickets/status/pub-token-abc123');
    expect(link).not.toContain('/dashboard/tickets/');
  });

  it('notifyTicketCreated sends public status link in customer email', async () => {
    await notifyTicketCreated(baseTicket);

    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    const emailArg = mocks.sendEmail.mock.calls[0]![0];
    expect(emailArg.to).toBe('maria@example.com');
    const html = renderToStaticMarkup(emailArg.react);
    expect(html).toContain('/tickets/status/pub-token-abc123');
    expect(html).not.toContain('/dashboard/tickets/');
  });

  it('notifyPartsApprovalRequired sends public status link in customer email', async () => {
    await notifyPartsApprovalRequired(
      baseTicket,
      { id: 'part-1', name: 'Batería', sku: 'BAT-1' },
      1,
      200,
      200
    );

    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    const emailArg = mocks.sendEmail.mock.calls[0]![0];
    expect(emailArg.to).toBe('maria@example.com');
    const html = renderToStaticMarkup(emailArg.react);
    expect(html).toContain('/tickets/status/pub-token-abc123');
    expect(html).not.toContain('/dashboard/tickets/');
  });

  it('notifyTicketStatusChange omits internal note when isInternal is true and uses public link', async () => {
    await notifyTicketStatusChange(baseTicket, {
      oldStatus: 'IN_PROGRESS',
      newStatus: 'RESOLVED',
      note: 'Secreto interno de diagnóstico',
      isInternal: true,
    });

    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    const emailArg = mocks.sendEmail.mock.calls[0]![0];
    const html = renderToStaticMarkup(emailArg.react);
    expect(html).toContain('/tickets/status/pub-token-abc123');
    expect(html).not.toContain('/dashboard/tickets/');
    expect(html).not.toContain('Secreto interno de diagnóstico');
  });

  it('notifyTicketStatusChange includes public note when isInternal is false', async () => {
    await notifyTicketStatusChange(baseTicket, {
      oldStatus: 'RESOLVED',
      newStatus: 'CLOSED',
      note: 'Entregado al cliente con garantía',
      isInternal: false,
    });

    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    const emailArg = mocks.sendEmail.mock.calls[0]![0];
    const html = renderToStaticMarkup(emailArg.react);
    expect(html).toContain('Entregado al cliente con garantía');
    expect(html).toContain('/tickets/status/pub-token-abc123');
  });

  it('notifyTechnicianAssigned keeps internal /dashboard/tickets/ link for staff email', async () => {
    await notifyTechnicianAssigned(baseTicket, 'Admin');

    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    const emailArg = mocks.sendEmail.mock.calls[0]![0];
    expect(emailArg.to).toBe('juan@taller.com');
    const html = renderToStaticMarkup(emailArg.react);
    expect(html).toContain(`/dashboard/tickets/${baseTicket.id}`);
  });
});
