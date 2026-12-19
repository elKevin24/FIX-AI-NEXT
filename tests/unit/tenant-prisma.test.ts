import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getTenantPrisma } from '@/lib/tenant-prisma';

/**
 * Mock de la instancia base de Prisma.
 * `$extends` captura la extensión para poder invocar los handlers directamente,
 * y cada modelo expone `findFirst` (usado por findUnique/update/delete para
 * verificar propiedad del registro dentro del tenant).
 */
const mockPrisma = vi.hoisted(() => {
  const model: any = () => {};
  model.findFirst = vi.fn();
  return {
    $extends: vi.fn((ext: any) => ({
      __isExtended: true,
      query: ext.query,
    })),
    model,
    ticket: { findFirst: vi.fn(), findFirstOrThrow: vi.fn(), update: vi.fn(), create: vi.fn() },
    part: { findFirst: vi.fn() },
    pOSSale: { findFirst: vi.fn() },
    someOtherModel: { findFirst: vi.fn() },
  };
});

vi.mock('@/lib/prisma', () => ({ prisma: mockPrisma }));

const TENANT = 'tenant-1';
const USER = 'user-1';

type Handler = (params: { model: string; args: any; query: any }) => Promise<any>;

function getHandlers() {
  const db = getTenantPrisma(TENANT, USER);
  const q = (db as any).query.$allModels;
  return {
    findMany: q.findMany as Handler,
    findFirst: q.findFirst as Handler,
    findFirstOrThrow: q.findFirstOrThrow as Handler,
    findUnique: q.findUnique as Handler,
    findUniqueOrThrow: q.findUniqueOrThrow as Handler,
    create: q.create as Handler,
    createMany: q.createMany as Handler,
    update: q.update as Handler,
    upsert: q.upsert as Handler,
    updateMany: q.updateMany as Handler,
    delete: q.delete as Handler,
    deleteMany: q.deleteMany as Handler,
    count: q.count as Handler,
    aggregate: q.aggregate as Handler,
    groupBy: q.groupBy as Handler,
  };
}

describe('getTenantPrisma', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lanza error si no se provee tenantId', () => {
    expect(() => getTenantPrisma('', USER)).toThrow('tenantId es requerido para aislar la base de datos');
  });

  it('lanza error si userId es una cadena vacía', () => {
    expect(() => getTenantPrisma(TENANT, '')).toThrow('userId es requerido para la auditoría');
  });

  it('permite omitir userId (sin auditoría)', () => {
    expect(() => getTenantPrisma(TENANT)).not.toThrow();
  });

  it('retorna un cliente extendido', () => {
    const db = getTenantPrisma(TENANT, USER);
    expect((db as any).__isExtended).toBe(true);
    expect((db as any).query).toBeDefined();
  });
});

describe('scoping de consultas', () => {
  it('findMany inyecta tenantId preservando where existente', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue([]);
    await h.findMany({ model: 'Ticket', args: { where: { status: 'OPEN' } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ where: { status: 'OPEN', tenantId: TENANT } });
  });

  it('findMany NO scopes modelos sin tenant', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue([]);
    await h.findMany({ model: 'SomeOtherModel', args: { where: { a: 1 } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ where: { a: 1 } });
  });

  it('findFirst inyecta tenantId', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue(null);
    await h.findFirst({ model: 'Customer', args: { where: { id: '123' } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ where: { id: '123', tenantId: TENANT } });
  });

  it('count inyecta tenantId', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue(3);
    await h.count({ model: 'Ticket', args: { where: {} }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ where: { tenantId: TENANT } });
  });

  it('aggregate inyecta tenantId', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue({});
    await h.aggregate({ model: 'Invoice', args: { where: {}, _sum: { total: true } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ where: { tenantId: TENANT }, _sum: { total: true } });
  });

  it('groupBy inyecta tenantId', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue([]);
    await h.groupBy({ model: 'Ticket', args: { where: {}, by: ['status'] }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ where: { tenantId: TENANT }, by: ['status'] });
  });

  it('deleteMany inyecta tenantId', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue({ count: 0 });
    await h.deleteMany({ model: 'Part', args: { where: { id: 'p1' } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ where: { id: 'p1', tenantId: TENANT } });
  });
});

describe('findUnique', () => {
  it('convierte findUnique a findFirst con tenantId en el delegate camelCase del cliente base', async () => {
    const h = getHandlers();
    mockPrisma.ticket.findFirst.mockResolvedValue({ id: 't1' });
    const result = await h.findUnique({
      model: 'Ticket',
      args: { where: { id: 't1' }, include: { customer: true } },
      query: vi.fn(),
    });
    expect(mockPrisma.ticket.findFirst).toHaveBeenCalledWith({
      where: { id: 't1', tenantId: TENANT },
      include: { customer: true },
    });
    expect(result).toEqual({ id: 't1' });
  });

  it('normaliza acrónimos como POSSale -> pOSSale', async () => {
    const h = getHandlers();
    mockPrisma.pOSSale.findFirst.mockResolvedValue({ id: 's1' });
    const result = await h.findUnique({
      model: 'POSSale',
      args: { where: { id: 's1' } },
      query: vi.fn(),
    });
    expect(mockPrisma.pOSSale.findFirst).toHaveBeenCalledWith({
      where: { id: 's1', tenantId: TENANT },
    });
    expect(result).toEqual({ id: 's1' });
  });

  it('findUniqueOrThrow inyecta tenantId en findFirstOrThrow', async () => {
    const h = getHandlers();
    mockPrisma.ticket.findFirstOrThrow.mockResolvedValue({ id: 't1' });
    const result = await h.findUniqueOrThrow({
      model: 'Ticket',
      args: { where: { id: 't1' } },
      query: vi.fn(),
    });
    expect(mockPrisma.ticket.findFirstOrThrow).toHaveBeenCalledWith({
      where: { id: 't1', tenantId: TENANT },
    });
    expect(result).toEqual({ id: 't1' });
  });

  it('findFirstOrThrow inyecta tenantId', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue({ id: 't1' });
    await h.findFirstOrThrow({ model: 'Ticket', args: { where: { id: 't1' } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ where: { id: 't1', tenantId: TENANT } });
  });

  it('findUnique para modelos sin tenant usa el query normal', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue(null);
    await h.findUnique({ model: 'SomeOtherModel', args: { where: { id: 'x' } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalled();
    expect(mockPrisma.someOtherModel.findFirst).not.toHaveBeenCalled();
  });
});

describe('create', () => {
  it('inyecta tenantId + createdById + updatedById', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue({ id: 'new' });
    await h.create({ model: 'Ticket', args: { data: { title: 'T' } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({
      data: { title: 'T', tenantId: TENANT, createdById: USER, updatedById: USER },
    });
  });

  it('inyecta solo tenantId cuando no hay userId', async () => {
    const db = getTenantPrisma(TENANT);
    const create = (db as any).query.$allModels.create as Handler;
    const fakeQuery = vi.fn().mockResolvedValue({});
    await create({ model: 'Ticket', args: { data: { title: 'T' } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ data: { title: 'T', tenantId: TENANT } });
  });

  it('NO agrega audit fields para modelos sin createdById/updatedById', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue({});
    await h.create({ model: 'Notification', args: { data: { userId: 'u' } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ data: { userId: 'u', tenantId: TENANT } });
  });

  it('CashTransaction (solo createdById) no recibe updatedById', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue({});
    await h.create({ model: 'CashTransaction', args: { data: { amount: 5 } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({
      data: { amount: 5, tenantId: TENANT, createdById: USER },
    });
  });

  it('create en modelos sin tenant no inyecta nada', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue({});
    await h.create({ model: 'SomeOtherModel', args: { data: { a: 1 } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ data: { a: 1 } });
  });
});

describe('createMany', () => {
  it('enriquece cada item de un arreglo', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue({ count: 2 });
    await h.createMany({
      model: 'Ticket',
      args: { data: [{ title: 'A' }, { title: 'B' }] },
      query: fakeQuery,
    });
    expect(fakeQuery).toHaveBeenCalledWith({
      data: [
        { title: 'A', tenantId: TENANT, createdById: USER, updatedById: USER },
        { title: 'B', tenantId: TENANT, createdById: USER, updatedById: USER },
      ],
    });
  });

  it('enriquece un objeto simple', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue({ count: 1 });
    await h.createMany({ model: 'Ticket', args: { data: { title: 'A' } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({
      data: { title: 'A', tenantId: TENANT, createdById: USER, updatedById: USER },
    });
  });
});

describe('update', () => {
  it('lanza P2025 si el registro no pertenece al tenant', async () => {
    const h = getHandlers();
    mockPrisma.ticket.findFirst.mockResolvedValue(null);
    const err = await h
      .update({ model: 'Ticket', args: { where: { id: 't1' }, data: {} }, query: vi.fn() })
      .catch((e: any) => e);
    expect(err.code).toBe('P2025');
    expect(err.message).toContain('unauthorized');
  });

  it('verifica propiedad y agrega updatedById', async () => {
    const h = getHandlers();
    mockPrisma.ticket.findFirst.mockResolvedValue({ id: 't1' });
    const fakeQuery = vi.fn().mockResolvedValue({ id: 't1' });
    await h.update({ model: 'Ticket', args: { where: { id: 't1' }, data: { title: 'N' } }, query: fakeQuery });
    expect(mockPrisma.ticket.findFirst).toHaveBeenCalledWith({
      where: { id: 't1', tenantId: TENANT },
      select: { id: true },
    });
    expect(fakeQuery).toHaveBeenCalledWith({
      where: { id: 't1', tenantId: TENANT },
      data: { title: 'N', updatedById: USER },
    });
  });
});

describe('upsert', () => {
  it('actualiza si pertenece al tenant o crea inyectando tenantId', async () => {
    const h = getHandlers();
    mockPrisma.ticket.findFirst.mockResolvedValueOnce({ id: 't1' });
    mockPrisma.ticket.update.mockResolvedValueOnce({ id: 't1', title: 'Updated' });
    await h.upsert({
      model: 'Ticket',
      args: { where: { id: 't1' }, update: { title: 'Updated' }, create: { title: 'New' } },
      query: vi.fn(),
    });
    expect(mockPrisma.ticket.update).toHaveBeenCalledWith({
      where: { id: 't1', tenantId: TENANT },
      data: { title: 'Updated', updatedById: USER },
    });

    mockPrisma.ticket.findFirst.mockResolvedValueOnce(null);
    mockPrisma.ticket.create.mockResolvedValueOnce({ id: 't2', title: 'New' });
    await h.upsert({
      model: 'Ticket',
      args: { where: { id: 't2' }, update: { title: 'Updated' }, create: { title: 'New' } },
      query: vi.fn(),
    });
    expect(mockPrisma.ticket.create).toHaveBeenCalledWith({
      data: { title: 'New', tenantId: TENANT, createdById: USER, updatedById: USER },
    });
  });

  it('para modelos sin tenant ejecuta upsert (no update) dentro de contexto RLS físico', async () => {
    const prev = process.env['ENABLE_PHYSICAL_RLS'];
    process.env['ENABLE_PHYSICAL_RLS'] = 'true';

    const txMock = {
      $executeRaw: vi.fn().mockResolvedValue(1),
      someOtherModel: {
        upsert: vi.fn().mockResolvedValue({ id: 'x', value: 'ok' }),
        update: vi.fn(),
      },
    };
    const rootTx = vi.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock));
    (mockPrisma as any).$transaction = rootTx;

    try {
      const h = getHandlers();
      const args = { where: { id: 'x' }, create: { id: 'x', value: 'ok' }, update: { value: 'ok' } };
      const res = await h.upsert({ model: 'SomeOtherModel', args, query: vi.fn() });
      expect(res).toEqual({ id: 'x', value: 'ok' });
      expect(txMock.someOtherModel.upsert).toHaveBeenCalledWith(args);
      expect(txMock.someOtherModel.update).not.toHaveBeenCalled();
    } finally {
      delete (mockPrisma as any).$transaction;
      if (prev === undefined) delete process.env['ENABLE_PHYSICAL_RLS'];
      else process.env['ENABLE_PHYSICAL_RLS'] = prev;
    }
  });
});

describe('updateMany', () => {
  it('inyecta tenantId y updatedById', async () => {
    const h = getHandlers();
    const fakeQuery = vi.fn().mockResolvedValue({ count: 1 });
    await h.updateMany({ model: 'Ticket', args: { where: { id: 't1' }, data: { status: 'CLOSED' } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({
      where: { id: 't1', tenantId: TENANT },
      data: { status: 'CLOSED', updatedById: USER },
    });
  });
});

describe('delete', () => {
  it('lanza P2025 si el registro no pertenece al tenant', async () => {
    const h = getHandlers();
    mockPrisma.part.findFirst.mockResolvedValue(null);
    const err = await h
      .delete({ model: 'Part', args: { where: { id: 'p1' } }, query: vi.fn() })
      .catch((e: any) => e);
    expect(err.code).toBe('P2025');
    expect(err.message).toContain('delete');
  });

  it('elimina tras verificar propiedad', async () => {
    const h = getHandlers();
    mockPrisma.part.findFirst.mockResolvedValue({ id: 'p1' });
    const fakeQuery = vi.fn().mockResolvedValue({ id: 'p1' });
    await h.delete({ model: 'Part', args: { where: { id: 'p1' } }, query: fakeQuery });
    expect(fakeQuery).toHaveBeenCalledWith({ where: { id: 'p1', tenantId: TENANT } });
  });
});

describe('contexto RLS físico (#88)', () => {
  it('envuelve operaciones sueltas en $transaction fijando app.current_tenant_id cuando ENABLE_PHYSICAL_RLS=true', async () => {
    const prev = process.env['ENABLE_PHYSICAL_RLS'];
    process.env['ENABLE_PHYSICAL_RLS'] = 'true';

    const txMock = {
      $executeRaw: vi.fn().mockResolvedValue(1),
      ticket: { findMany: vi.fn().mockResolvedValue([{ id: 't-rls' }]) },
    };
    const rootTx = vi.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock));
    (mockPrisma as any).$transaction = rootTx;

    try {
      const h = getHandlers();
      const res = await h.findMany({ model: 'Ticket', args: { where: { status: 'OPEN' } }, query: vi.fn() });
      expect(res).toEqual([{ id: 't-rls' }]);
      expect(rootTx).toHaveBeenCalledTimes(1);
      expect(txMock.$executeRaw).toHaveBeenCalledTimes(1);
      expect(txMock.ticket.findMany).toHaveBeenCalledWith({
        where: { status: 'OPEN', tenantId: TENANT },
      });
    } finally {
      delete (mockPrisma as any).$transaction;
      if (prev === undefined) delete process.env['ENABLE_PHYSICAL_RLS'];
      else process.env['ENABLE_PHYSICAL_RLS'] = prev;
    }
  });

  it('reutiliza el tx activo en $transaction y evita que update/findUnique escapen al cliente global', async () => {
    mockPrisma.ticket.findFirst.mockClear();
    const prev = process.env['ENABLE_PHYSICAL_RLS'];
    process.env['ENABLE_PHYSICAL_RLS'] = 'true';

    const txMock = {
      $executeRaw: vi.fn().mockResolvedValue(1),
      ticket: {
        findFirst: vi.fn().mockResolvedValue({ id: 't1' }),
        update: vi.fn().mockResolvedValue({ id: 't1', title: 'Updated' }),
      },
    };
    const extTx = vi.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock));
    mockPrisma.$extends.mockImplementationOnce((ext: any) => ({
      __isExtended: true,
      query: ext.query,
      $transaction: extTx,
    }));
    const rootTx = vi.fn();
    (mockPrisma as any).$transaction = rootTx;

    try {
      const db = getTenantPrisma(TENANT, USER);
      const result = await db.$transaction(async () => {
        return ((db as any).query.$allModels.update as Handler)({
          model: 'Ticket',
          args: { where: { id: 't1' }, data: { title: 'Updated' } },
          query: vi.fn((args: any) => txMock.ticket.update(args)),
        });
      });

      expect(result).toEqual({ id: 't1', title: 'Updated' });
      expect(extTx).toHaveBeenCalledTimes(1);
      expect(rootTx).not.toHaveBeenCalled();
      expect(txMock.$executeRaw).toHaveBeenCalledTimes(1);
      expect(txMock.ticket.findFirst).toHaveBeenCalledWith({
        where: { id: 't1', tenantId: TENANT },
        select: { id: true },
      });
      expect(mockPrisma.ticket.findFirst).not.toHaveBeenCalled();
    } finally {
      delete (mockPrisma as any).$transaction;
      if (prev === undefined) delete process.env['ENABLE_PHYSICAL_RLS'];
      else process.env['ENABLE_PHYSICAL_RLS'] = prev;
    }
  });
});
