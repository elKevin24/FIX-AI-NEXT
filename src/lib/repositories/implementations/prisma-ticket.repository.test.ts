import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    ticket: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
  },
}));
vi.mock('@/lib/tenant-prisma', () => ({
  getTenantPrisma: vi.fn(),
}));

import { prisma } from '@/lib/prisma';
import { PrismaTicketRepository } from './prisma-ticket.repository';

describe('PrismaTicketRepository.findPublicByIdOrNumber (BUG-05)', () => {
  const sampleTicket = {
    id: '90287b37-1111-4222-8333-444455556666',
    ticketNumber: 'SAT-2026-00001',
    title: 'Laptop HP no enciende',
    status: 'OPEN',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('finds ticket by full UUID', async () => {
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(sampleTicket as any);

    const res = await PrismaTicketRepository.findPublicByIdOrNumber(sampleTicket.id);
    expect(res).toEqual(sampleTicket);
    expect(prisma.ticket.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: sampleTicket.id } })
    );
  });

  it('finds ticket by 8-char hex UUID prefix using UUID range query', async () => {
    vi.mocked(prisma.ticket.findFirst).mockResolvedValueOnce(sampleTicket as any);

    const res = await PrismaTicketRepository.findPublicByIdOrNumber('#90287B37');
    expect(res).toEqual(sampleTicket);
    expect(prisma.ticket.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: {
            gte: '90287b37-0000-0000-0000-000000000000',
            lte: '90287b37-ffff-ffff-ffff-ffffffffffff',
          },
        },
      })
    );
  });

  it('finds ticket by formatted ticketNumber (e.g., SAT-2026-00001)', async () => {
    vi.mocked(prisma.ticket.findFirst).mockResolvedValueOnce(sampleTicket as any);

    const res = await PrismaTicketRepository.findPublicByIdOrNumber('sat-2026-00001');
    expect(res).toEqual(sampleTicket);
    expect(prisma.ticket.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          ticketNumber: {
            equals: 'SAT-2026-00001',
            mode: 'insensitive',
          },
        },
      })
    );
  });

  it('finds by publicAccessToken without exposing the token in the public select', async () => {
    const publicToken = '99998888-7777-4666-8555-444433332222';
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(null);
    vi.mocked(prisma.ticket.findFirst).mockResolvedValueOnce(sampleTicket as any);

    const res = await PrismaTicketRepository.findPublicByIdOrNumber(publicToken);

    expect(res).toEqual(sampleTicket);
    expect(prisma.ticket.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { publicAccessToken: publicToken },
        select: expect.not.objectContaining({ publicAccessToken: true }),
      })
    );
  });

  it('rejects malformed or arbitrary strings without querying Prisma', async () => {
    const res = await PrismaTicketRepository.findPublicByIdOrNumber("'; DROP TABLE tickets; --");
    expect(res).toBeNull();
    expect(prisma.ticket.findUnique).not.toHaveBeenCalled();
    expect(prisma.ticket.findFirst).not.toHaveBeenCalled();
  });
});
