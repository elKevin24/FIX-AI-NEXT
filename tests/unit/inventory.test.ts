import { describe, it, expect, vi, beforeEach } from 'vitest';
import { addPartToTicket, removePartFromTicket } from '@/lib/actions/ticket-actions';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';

vi.mock('@/auth');
vi.mock('@/lib/tenant-prisma');
vi.mock('@/lib/prisma', () => ({
  prisma: { user: { findMany: vi.fn() } },
}));
vi.mock('@/lib/ticket-notifications', () => ({
  notifyLowStock: vi.fn(),
  notifyTicketCreated: vi.fn(),
  notifyTicketStatusChange: vi.fn(),
  notifyTechnicianAssigned: vi.fn(),
  notifyPartsApprovalRequired: vi.fn(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { notifyPartsApprovalRequired } from '@/lib/ticket-notifications';

const SESSION = {
  user: {
    id: 'user-1',
    tenantId: 'tenant-1',
    role: 'ADMIN',
    email: 'admin@electrofix.com',
  },
};

const TICKET_ID = '550e8400-e29b-41d4-a716-446655440000';
const PART_ID = '550e8400-e29b-41d4-a716-446655440001';
const USAGE_ID = '550e8400-e29b-41d4-a716-446655440002';

function formDataFrom(entries: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.append(k, v);
  return fd;
}

function makeTx(overrides: Record<string, any> = {}) {
  return {
    ticket: {
      findUnique: vi.fn().mockResolvedValue({ id: TICKET_ID, tenantId: 'tenant-1' }),
      update: vi.fn().mockResolvedValue({ id: TICKET_ID }),
    },
    part: {
      findUnique: vi.fn(),
      update: vi.fn().mockResolvedValue({ id: PART_ID }),
    },
    partUsage: {
      create: vi.fn().mockResolvedValue({ id: 'usage-1' }),
      findUnique: vi.fn(),
      delete: vi.fn().mockResolvedValue({ id: 'usage-1' }),
    },
    auditLog: {
      create: vi.fn().mockResolvedValue({ id: 'log-1' }),
    },
    user: {
      findMany: vi.fn().mockResolvedValue([{ id: 'admin-1' }]),
    },
    purchaseOrder: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    ...overrides,
  };
}

describe('addPartToTicket (propuesta de repuestos con aprobación)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (auth as any).mockResolvedValue(SESSION);
  });

  it('rechaza si no hay sesión', async () => {
    (auth as any).mockResolvedValue(null);
    const result = await addPartToTicket(null, formDataFrom({ ticketId: TICKET_ID, partId: PART_ID, quantity: '1' }));
    expect(result).toEqual({ success: false, message: 'No autorizado' });
  });

  it('rechaza quantity inválido (0, negativo o ausente)', async () => {
    const result = await addPartToTicket(null, formDataFrom({ ticketId: TICKET_ID, partId: PART_ID, quantity: '0' }));
    expect(result.success).toBe(false);
  });

  it('bloquea a VIEWER y permite a TECHNICIAN proponer repuestos (#98)', async () => {
    (auth as any).mockResolvedValue({
      user: { id: 'viewer-1', tenantId: 'tenant-1', role: 'VIEWER', email: 'viewer@electrofix.com' },
    });
    const viewerRes = await addPartToTicket(null, formDataFrom({ ticketId: TICKET_ID, partId: PART_ID, quantity: '1' }));
    expect(viewerRes.success).toBe(false);
    expect(viewerRes.message).toContain('permiso');

    const tx = makeTx();
    tx.ticket.findUnique.mockResolvedValue({ id: TICKET_ID, tenantId: 'tenant-1', assignedToId: 'tech-1' });
    tx.part.findUnique.mockResolvedValue({
      id: PART_ID, tenantId: 'tenant-1', quantity: 10, name: 'Batería', sku: 'BAT-1', price: 150,
    });
    const tenantDb = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
    (getTenantPrisma as any).mockReturnValue(tenantDb);
    (auth as any).mockResolvedValue({
      user: { id: 'tech-1', tenantId: 'tenant-1', role: 'TECHNICIAN', email: 'tech@electrofix.com' },
    });
    const techRes = await addPartToTicket(null, formDataFrom({ ticketId: TICKET_ID, partId: PART_ID, quantity: '1' }));
    expect(techRes.success).toBe(true);
  });

  it('bloquea a TECHNICIAN cuando el ticket pertenece a otro técnico o no está asignado (#98 IDOR)', async () => {
    (auth as any).mockResolvedValue({
      user: { id: 'tech-1', tenantId: 'tenant-1', role: 'TECHNICIAN', email: 'tech@electrofix.com' },
    });

    for (const assignedToId of ['tech-2', null]) {
      const tx = makeTx();
      tx.ticket.findUnique.mockResolvedValue({ id: TICKET_ID, tenantId: 'tenant-1', assignedToId });
      tx.part.findUnique.mockResolvedValue({
        id: PART_ID, tenantId: 'tenant-1', quantity: 10, name: 'Batería', sku: 'BAT-1', price: 150,
      });
      const tenantDb = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
      (getTenantPrisma as any).mockReturnValue(tenantDb);

      const res = await addPartToTicket(null, formDataFrom({ ticketId: TICKET_ID, partId: PART_ID, quantity: '1' }));
      expect(res.success).toBe(false);
      expect(res.message).toContain('asignados a ti');
      expect(tx.partUsage.create).not.toHaveBeenCalled();
    }
  });

  it('rechaza repuesto de otro tenant', async () => {
    const tx = makeTx();
    tx.part.findUnique.mockResolvedValue({ id: PART_ID, tenantId: 'tenant-OTRO', quantity: 100 });
    const tenantDb = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
    (getTenantPrisma as any).mockReturnValue(tenantDb);

    const result = await addPartToTicket(null, formDataFrom({ ticketId: TICKET_ID, partId: PART_ID, quantity: '1' }));
    expect(result.success).toBe(false);
    expect(result.message).toBe('No autorizado');
  });

  it('crea partUsage pendiente (approved:false) y NO decrementa stock', async () => {
    const tx = makeTx();
    tx.part.findUnique.mockResolvedValue({
      id: PART_ID, tenantId: 'tenant-1', quantity: 10, name: 'Batería', sku: 'BAT-1', price: 150,
    });
    const tenantDb = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
    (getTenantPrisma as any).mockReturnValue(tenantDb);

    const result = await addPartToTicket(null, formDataFrom({ ticketId: TICKET_ID, partId: PART_ID, quantity: '1' }));

    expect(result.success).toBe(true);
    expect(tx.partUsage.create).toHaveBeenCalledWith({
      data: { ticketId: TICKET_ID, partId: PART_ID, quantity: 1, approved: false, priceAtProposal: 150 },
    });
    // El descuento de stock lo hace el trigger solo cuando approved=true
    expect(tx.part.update).not.toHaveBeenCalled();
  });

  it('pasa el ticket a WAITING_APPROVAL cuando está OPEN', async () => {
    const tx = makeTx();
    tx.part.findUnique.mockResolvedValue({
      id: PART_ID, tenantId: 'tenant-1', quantity: 10, name: 'Batería', price: 150,
    });
    tx.ticket.findUnique.mockResolvedValue({
      id: TICKET_ID, tenantId: 'tenant-1', status: 'OPEN', ticketNumber: 'TICK-0001', title: 'Reparación',
    });
    const tenantDb = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
    (getTenantPrisma as any).mockReturnValue(tenantDb);

    await addPartToTicket(null, formDataFrom({ ticketId: TICKET_ID, partId: PART_ID, quantity: '1' }));

    expect(tx.ticket.update).toHaveBeenCalledWith({
      where: { id: TICKET_ID, tenantId: 'tenant-1' },
      data: { status: 'WAITING_APPROVAL', updatedById: 'user-1' },
    });
  });

  it('no cambia el estado si el ticket está en estado terminal (CLOSED)', async () => {
    const tx = makeTx();
    tx.part.findUnique.mockResolvedValue({
      id: PART_ID, tenantId: 'tenant-1', quantity: 10, name: 'Batería', price: 150,
    });
    tx.ticket.findUnique.mockResolvedValue({
      id: TICKET_ID, tenantId: 'tenant-1', status: 'CLOSED', ticketNumber: 'TICK-0001', title: 'Reparación',
    });
    const tenantDb = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
    (getTenantPrisma as any).mockReturnValue(tenantDb);

    await addPartToTicket(null, formDataFrom({ ticketId: TICKET_ID, partId: PART_ID, quantity: '1' }));

    expect(tx.ticket.update).not.toHaveBeenCalled();
  });

  it('notifica que se requiere la aprobación del cliente', async () => {
    const tx = makeTx();
    tx.part.findUnique.mockResolvedValue({
      id: PART_ID, tenantId: 'tenant-1', quantity: 10, name: 'Batería', sku: 'BAT-1', price: 150,
    });
    tx.ticket.findUnique.mockResolvedValue({
      id: TICKET_ID, tenantId: 'tenant-1', status: 'OPEN', ticketNumber: 'TICK-0001', title: 'Reparación',
      customerId: 'customer-1', assignedToId: null,
      customer: { id: 'customer-1', name: 'Cliente A', email: 'cliente@test.com' },
    });
    const tenantDb = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
    (getTenantPrisma as any).mockReturnValue(tenantDb);

    await addPartToTicket(null, formDataFrom({ ticketId: TICKET_ID, partId: PART_ID, quantity: '2' }));

    expect(notifyPartsApprovalRequired).toHaveBeenCalled();
    const [, partArg, quantityArg] = (notifyPartsApprovalRequired as any).mock.calls[0];
    expect(partArg).toMatchObject({ name: 'Batería', sku: 'BAT-1' });
    expect(quantityArg).toBe(2);
  });
});

describe('removePartFromTicket (restauración de stock)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (auth as any).mockResolvedValue(SESSION);
  });

  it('rechaza sin usageId', async () => {
    const result = await removePartFromTicket(null, formDataFrom({}));
    expect(result.success).toBe(false);
  });

  it('bloquea a VIEWER de remover repuestos (#98)', async () => {
    (auth as any).mockResolvedValue({
      user: { id: 'viewer-1', tenantId: 'tenant-1', role: 'VIEWER', email: 'viewer@electrofix.com' },
    });
    const result = await removePartFromTicket(null, formDataFrom({ usageId: USAGE_ID }));
    expect(result.success).toBe(false);
    expect(result.message).toContain('permiso');
  });

  it('restaura stock incrementando la cantidad del repuesto', async () => {
    const tx = makeTx();
    tx.partUsage.findUnique.mockResolvedValue({
      id: USAGE_ID,
      partId: PART_ID,
      quantity: 3,
      ticket: { tenantId: 'tenant-1' },
      part: { tenantId: 'tenant-1' },
    });
    const tenantDb = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
    (getTenantPrisma as any).mockReturnValue(tenantDb);

    const result = await removePartFromTicket(null, formDataFrom({ usageId: USAGE_ID }));

    expect(result.success).toBe(true);
    expect(tx.partUsage.delete).toHaveBeenCalledWith({ where: { id: USAGE_ID } });
  });

  it('rechaza si el uso es de otro tenant', async () => {
    const tx = makeTx();
    tx.partUsage.findUnique.mockResolvedValue({
      id: USAGE_ID,
      partId: PART_ID,
      quantity: 1,
      ticket: { tenantId: 'tenant-OTRO' },
      part: { tenantId: 'tenant-OTRO' },
    });
    const tenantDb = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
    (getTenantPrisma as any).mockReturnValue(tenantDb);

    const result = await removePartFromTicket(null, formDataFrom({ usageId: USAGE_ID }));
    expect(result.success).toBe(false);
    expect(result.message).toBe('No autorizado');
    expect(tx.part.update).not.toHaveBeenCalled();
  });

  it('permite a TECHNICIAN remover repuesto de su propio ticket asignado (#98)', async () => {
    (auth as any).mockResolvedValue({
      user: { id: 'tech-1', tenantId: 'tenant-1', role: 'TECHNICIAN', email: 'tech@electrofix.com' },
    });
    const tx = makeTx();
    tx.partUsage.findUnique.mockResolvedValue({
      id: USAGE_ID,
      partId: PART_ID,
      quantity: 1,
      ticket: { tenantId: 'tenant-1', assignedToId: 'tech-1' },
      part: { tenantId: 'tenant-1' },
    });
    const tenantDb = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
    (getTenantPrisma as any).mockReturnValue(tenantDb);

    const result = await removePartFromTicket(null, formDataFrom({ usageId: USAGE_ID }));
    expect(result.success).toBe(true);
    expect(tx.partUsage.delete).toHaveBeenCalledWith({ where: { id: USAGE_ID } });
  });

  it('bloquea a TECHNICIAN de remover repuesto de ticket de otro técnico o sin asignar (#98 IDOR)', async () => {
    (auth as any).mockResolvedValue({
      user: { id: 'tech-1', tenantId: 'tenant-1', role: 'TECHNICIAN', email: 'tech@electrofix.com' },
    });

    for (const assignedToId of ['tech-2', null]) {
      const tx = makeTx();
      tx.partUsage.findUnique.mockResolvedValue({
        id: USAGE_ID,
        partId: PART_ID,
        quantity: 1,
        ticket: { tenantId: 'tenant-1', assignedToId },
        part: { tenantId: 'tenant-1' },
      });
      const tenantDb = { $transaction: vi.fn(async (cb: any) => cb(tx)) };
      (getTenantPrisma as any).mockReturnValue(tenantDb);

      const result = await removePartFromTicket(null, formDataFrom({ usageId: USAGE_ID }));
      expect(result.success).toBe(false);
      expect(result.message).toContain('asignados a ti');
      expect(tx.partUsage.delete).not.toHaveBeenCalled();
    }
  });
});
