import { describe, expect, it, vi } from 'vitest';
import { Prisma, type CashRegister } from '@prisma/client';
import type { ICashRegisterRepository } from '@/lib/repositories';
import type { getTenantPrisma } from '@/lib/tenant-prisma';
import {
  CloseCashRegisterActionUseCase,
  GetCashRegisterStatsUseCase,
  OpenCashRegisterActionUseCase,
  RegisterCashTransactionUseCase,
} from './CashRegisterOperationsUseCases';

type TenantDb = ReturnType<typeof getTenantPrisma>;

function createMockRepo(): ICashRegisterRepository {
  return {
    findById: vi.fn(),
    findByIdWithTransactions: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    count: vi.fn(),
  };
}

describe('CashRegisterOperationsUseCases', () => {
  const tenantId = 'tenant-1';
  const userId = 'user-1';

  it('rejects opening a duplicate open cash register with the same name', async () => {
    const repo = createMockRepo();
    vi.mocked(repo.findFirst).mockResolvedValueOnce({ id: 'cr-1' } as CashRegister);

    await expect(
      OpenCashRegisterActionUseCase.execute(
        { name: 'Caja Principal', openingBalance: 500 },
        tenantId,
        userId,
        {} as TenantDb,
        repo
      )
    ).rejects.toThrow('Ya existe una caja abierta con el nombre "Caja Principal"');
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('opens a cash register via injected repository with Decimal openingBalance', async () => {
    const repo = createMockRepo();
    vi.mocked(repo.findFirst).mockResolvedValueOnce(null);
    vi.mocked(repo.create).mockResolvedValueOnce({ id: 'cr-new', name: 'Caja 2' } as CashRegister);

    const created = await OpenCashRegisterActionUseCase.execute(
      { name: 'Caja 2', openingBalance: 250 },
      tenantId,
      userId,
      {} as TenantDb,
      repo
    );

    expect(created.id).toBe('cr-new');
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Caja 2',
        isOpen: true,
        openingBalance: new Prisma.Decimal(250),
        tenantId,
        openedById: userId,
      })
    );
  });

  it('blocks transactions when cash register is closed or belongs to another tenant', async () => {
    const repo = createMockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce({
      id: 'cr-1',
      tenantId: 'other-tenant',
      isOpen: true,
    } as CashRegister);

    await expect(
      RegisterCashTransactionUseCase.execute(
        { cashRegisterId: 'cr-1', type: 'INCOME', amount: 50, description: 'Ingreso' },
        tenantId,
        userId,
        {} as TenantDb,
        repo
      )
    ).rejects.toThrow('Caja registradora no encontrada');

    vi.mocked(repo.findById).mockResolvedValueOnce({
      id: 'cr-1',
      tenantId,
      isOpen: false,
    } as CashRegister);

    await expect(
      RegisterCashTransactionUseCase.execute(
        { cashRegisterId: 'cr-1', type: 'INCOME', amount: 50, description: 'Ingreso' },
        tenantId,
        userId,
        {} as TenantDb,
        repo
      )
    ).rejects.toThrow('La caja registradora está cerrada');
  });

  it('computes expected balance and difference accurately when closing a register', async () => {
    const repo = createMockRepo();
    vi.mocked(repo.findByIdWithTransactions).mockResolvedValueOnce({
      id: 'cr-1',
      tenantId,
      isOpen: true,
      openingBalance: new Prisma.Decimal(100),
      transactions: [
        { type: 'INCOME', amount: new Prisma.Decimal(80) },
        { type: 'EXPENSE', amount: new Prisma.Decimal(25) },
        { type: 'WITHDRAWAL', amount: new Prisma.Decimal(15) },
      ],
    } as unknown as Awaited<ReturnType<ICashRegisterRepository['findByIdWithTransactions']>>);

    const update = vi.fn().mockResolvedValue({ id: 'cr-1', isOpen: false });
    const db = { cashRegister: { update } } as unknown as TenantDb;

    await CloseCashRegisterActionUseCase.execute(
      { cashRegisterId: 'cr-1', closingBalance: 135, notes: 'Arqueo nocturno' },
      tenantId,
      userId,
      db,
      repo
    );

    // Expected: 100 + 80 - (25 + 15) = 140; closing: 135 -> difference: -5
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'cr-1' },
        data: expect.objectContaining({
          isOpen: false,
          expectedBalance: new Prisma.Decimal(140),
          closingBalance: new Prisma.Decimal(135),
          difference: new Prisma.Decimal(-5),
          closingNotes: 'Arqueo nocturno',
          closedById: userId,
        }),
      })
    );
  });

  it('computes live stats for an open register and returns null when missing', async () => {
    const repo = createMockRepo();
    vi.mocked(repo.findFirst).mockResolvedValueOnce(null);
    await expect(GetCashRegisterStatsUseCase.execute('missing', tenantId, {} as TenantDb, repo)).resolves.toBeNull();

    vi.mocked(repo.findFirst).mockResolvedValueOnce({
      id: 'cr-1',
      tenantId,
      isOpen: true,
      openingBalance: new Prisma.Decimal(200),
      closingBalance: new Prisma.Decimal(0),
      expectedBalance: new Prisma.Decimal(0),
      difference: new Prisma.Decimal(0),
      transactions: [
        { type: 'INCOME', amount: new Prisma.Decimal(120) },
        { type: 'EXPENSE', amount: new Prisma.Decimal(30) },
        { type: 'WITHDRAWAL', amount: new Prisma.Decimal(40) },
      ],
    } as unknown as Awaited<ReturnType<ICashRegisterRepository['findFirst']>>);

    const stats = await GetCashRegisterStatsUseCase.execute('cr-1', tenantId, {} as TenantDb, repo);
    expect(stats).toEqual({
      openingBalance: 200,
      totalIncome: 120,
      totalExpenses: 30,
      totalWithdrawals: 40,
      currentBalance: 250,
      expectedBalance: 250,
      difference: 0,
      transactionCount: 3,
    });
  });
});
