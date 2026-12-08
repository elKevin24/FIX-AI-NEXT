import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  isSuperAdmin: vi.fn(),
  getTenantPrisma: vi.fn(),
  prismaFindUnique: vi.fn(),
  tenantFindUnique: vi.fn(),
  renderToStream: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/authz', () => ({ isSuperAdmin: mocks.isSuperAdmin }));
vi.mock('@/lib/tenant-prisma', () => ({
  getTenantPrisma: mocks.getTenantPrisma,
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    ticket: {
      findUnique: mocks.prismaFindUnique,
    },
  },
}));
vi.mock('@react-pdf/renderer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@react-pdf/renderer')>();
  return {
    ...actual,
    renderToStream: mocks.renderToStream,
  };
});

import { GET } from './route';
import { DeliveryReceiptPDF } from '@/components/pdf/DeliveryReceiptPDF';

describe('GET /api/tickets/[id]/pdf/delivery-receipt (#100)', () => {
  const ticketId = '550e8400-e29b-41d4-a716-446655440000';

  const sampleTicket = {
    id: ticketId,
    title: 'iPhone 13',
    description: 'Pantalla quebrada',
    status: 'CLOSED',
    priority: 'MEDIUM',
    createdAt: new Date('2026-01-01T10:00:00Z'),
    updatedAt: new Date('2026-01-02T12:00:00Z'),
    customer: { name: 'Ana', email: 'ana@example.com', phone: '555-0101' },
    tenant: { id: 'tenant-1', name: 'Taller Central' },
    assignedToId: 'tech-1',
    assignedTo: { id: 'tech-1', name: 'Carlos', email: 'carlos@taller.com' },
    notes: [
      {
        id: 'note-public',
        content: 'Pantalla reemplazada y calibrada',
        isInternal: false,
        createdAt: new Date('2026-01-02T10:00:00Z'),
        author: { id: 'tech-1', name: 'Carlos', email: 'carlos@taller.com' },
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTenantPrisma.mockReturnValue({
      ticket: { findUnique: mocks.tenantFindUnique },
    });
    mocks.renderToStream.mockImplementation(async () => {
      async function* gen() {
        yield Buffer.from('%PDF-1.4 mock');
      }
      return gen();
    });
  });

  it('queries notes with where: { isInternal: false } for tenant users', async () => {
    mocks.auth.mockResolvedValue({
      user: { id: 'user-1', tenantId: 'tenant-1', role: 'ADMIN' },
    });
    mocks.isSuperAdmin.mockReturnValue(false);
    mocks.tenantFindUnique.mockResolvedValue(sampleTicket);

    const res = await GET(new NextRequest(`http://localhost/api/tickets/${ticketId}/pdf/delivery-receipt`), {
      params: Promise.resolve({ id: ticketId }),
    });

    expect(res.status).toBe(200);
    expect(mocks.tenantFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ticketId },
        include: expect.objectContaining({
          notes: expect.objectContaining({
            where: { isInternal: false },
          }),
        }),
      })
    );
  });

  it('queries notes with where: { isInternal: false } for super admin users', async () => {
    mocks.auth.mockResolvedValue({
      user: { id: 'sa-1', tenantId: 'tenant-1', role: 'SUPER_ADMIN' },
    });
    mocks.isSuperAdmin.mockReturnValue(true);
    mocks.prismaFindUnique.mockResolvedValue(sampleTicket);

    const res = await GET(new NextRequest(`http://localhost/api/tickets/${ticketId}/pdf/delivery-receipt`), {
      params: Promise.resolve({ id: ticketId }),
    });

    expect(res.status).toBe(200);
    expect(mocks.prismaFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ticketId },
        include: expect.objectContaining({
          notes: expect.objectContaining({
            where: { isInternal: false },
          }),
        }),
      })
    );
  });

  it('defensively filters out internal notes inside DeliveryReceiptPDF', () => {
    const html = renderToStaticMarkup(
      React.createElement(DeliveryReceiptPDF, {
        ticket: {
          ...sampleTicket,
          notes: [
            ...sampleTicket.notes,
            {
              id: 'note-secret',
              content: 'NOTA_INTERNA_CONFIDENCIAL_CLIENTE_DIFICIL',
              isInternal: true,
              createdAt: new Date('2026-01-02T11:00:00Z'),
              author: { name: 'Carlos', email: 'carlos@taller.com' },
            },
          ],
        },
      })
    );

    expect(html).toContain('Pantalla reemplazada y calibrada');
    expect(html).not.toContain('NOTA_INTERNA_CONFIDENCIAL_CLIENTE_DIFICIL');
  });

  it('denies TECHNICIAN B (403) on TECHNICIAN A ticket while TECHNICIAN A and ADMIN succeed', async () => {
    mocks.isSuperAdmin.mockReturnValue(false);
    mocks.tenantFindUnique.mockResolvedValue(sampleTicket);

    // TECHNICIAN B (not assigned) -> 403
    mocks.auth.mockResolvedValue({
      user: { id: 'tech-2', tenantId: 'tenant-1', role: 'TECHNICIAN' },
    });
    const techBRes = await GET(new NextRequest(`http://localhost/api/tickets/${ticketId}/pdf/delivery-receipt`), {
      params: Promise.resolve({ id: ticketId }),
    });
    expect(techBRes.status).toBe(403);

    // TECHNICIAN A (assigned) -> 200
    mocks.auth.mockResolvedValue({
      user: { id: 'tech-1', tenantId: 'tenant-1', role: 'TECHNICIAN' },
    });
    const techARes = await GET(new NextRequest(`http://localhost/api/tickets/${ticketId}/pdf/delivery-receipt`), {
      params: Promise.resolve({ id: ticketId }),
    });
    expect(techARes.status).toBe(200);

    // ADMIN -> 200
    mocks.auth.mockResolvedValue({
      user: { id: 'admin-1', tenantId: 'tenant-1', role: 'ADMIN' },
    });
    const adminRes = await GET(new NextRequest(`http://localhost/api/tickets/${ticketId}/pdf/delivery-receipt`), {
      params: Promise.resolve({ id: ticketId }),
    });
    expect(adminRes.status).toBe(200);
  });
});
