import { describe, it, expect, vi } from 'vitest';
import {
  ListPurchaseOrdersUseCase,
  CreatePurchaseOrderUseCase,
  UpdatePurchaseOrderStatusUseCase,
} from './PurchaseOrderUseCases';
import type { IPurchaseOrderRepository } from '@/lib/repositories';

vi.mock('server-only', () => ({}));

describe('PurchaseOrderUseCases (SOLID / DI)', () => {
  const TENANT_ID = '123e4567-e89b-12d3-a456-426614174001';
  const USER_ID = '123e4567-e89b-12d3-a456-426614174002';
  const PART_ID = '123e4567-e89b-12d3-a456-426614174003';
  const ORDER_ID = '123e4567-e89b-12d3-a456-426614174004';

  const createMockRepo = (): IPurchaseOrderRepository => ({
    findMany: vi.fn(),
    createWithValidatedParts: vi.fn(),
    transitionStatusAtomically: vi.fn(),
  });

  it('serializes orders, decimals, dates and deleted part fallbacks via ListPurchaseOrdersUseCase', async () => {
    const repo = createMockRepo();
    vi.mocked(repo.findMany).mockResolvedValue([
      {
        id: ORDER_ID,
        supplier: 'Global Parts',
        status: 'RECEIVED',
        orderDate: new Date('2026-12-02T12:00:00Z'),
        receivedDate: new Date('2026-12-03T15:30:00Z'),
        totalCost: '320.75',
        items: [
          {
            id: 'item-1',
            partId: PART_ID,
            quantity: 2,
            unitCost: '160.375',
            part: null,
          },
        ],
      },
    ]);

    const result = await ListPurchaseOrdersUseCase.execute(TENANT_ID, USER_ID, 50, repo);

    expect(repo.findMany).toHaveBeenCalledWith(50);
    expect(result).toEqual([
      {
        id: ORDER_ID,
        supplier: 'Global Parts',
        status: 'RECEIVED',
        orderDate: '2026-12-02T12:00:00.000Z',
        receivedDate: '2026-12-03T15:30:00.000Z',
        totalCost: 320.75,
        items: [
          {
            id: 'item-1',
            partId: PART_ID,
            partName: 'Repuesto eliminado',
            partSku: '-',
            quantity: 2,
            unitCost: 160.375,
          },
        ],
      },
    ]);
  });

  it('delegates creation to repository via CreatePurchaseOrderUseCase', async () => {
    const repo = createMockRepo();
    vi.mocked(repo.createWithValidatedParts).mockResolvedValue({
      success: true,
      orderId: ORDER_ID,
      totalCost: 180,
    });

    const items = [{ partId: PART_ID, quantity: 3, unitCost: 60 }];
    const result = await CreatePurchaseOrderUseCase.execute(
      { supplier: 'TechSupply', items },
      TENANT_ID,
      USER_ID,
      repo
    );

    expect(repo.createWithValidatedParts).toHaveBeenCalledWith('TechSupply', items);
    expect(result).toEqual({ success: true, orderId: ORDER_ID, totalCost: 180 });
  });

  it('delegates atomic status transitions via UpdatePurchaseOrderStatusUseCase', async () => {
    const repo = createMockRepo();
    vi.mocked(repo.transitionStatusAtomically).mockResolvedValue({
      success: true,
      supplier: 'TechSupply',
    });

    const result = await UpdatePurchaseOrderStatusUseCase.execute(
      ORDER_ID,
      'CANCELLED',
      TENANT_ID,
      USER_ID,
      repo
    );

    expect(repo.transitionStatusAtomically).toHaveBeenCalledWith(ORDER_ID, 'CANCELLED');
    expect(result).toEqual({ success: true, supplier: 'TechSupply' });
  });
});
