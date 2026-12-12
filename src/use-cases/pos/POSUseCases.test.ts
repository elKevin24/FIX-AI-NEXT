import { describe, it, expect, vi } from 'vitest';
import { GetCustomersForPOSUseCase } from './POSUseCases';

describe('GetCustomersForPOSUseCase', () => {
  it('aplica la búsqueda y selecciona el email para el POS', async () => {
    const customer = {
      id: 'customer-21',
      name: 'Cliente Veintiuno',
      nit: '12345678',
      phone: '5555-0121',
      email: 'cliente21@example.com',
    };
    const findMany = vi.fn().mockResolvedValue([customer]);
    const db = {
      customer: { findMany },
    } as unknown as Parameters<typeof GetCustomersForPOSUseCase.execute>[2];

    const result = await GetCustomersForPOSUseCase.execute('Veintiuno', 'tenant-1', db);

    expect(findMany).toHaveBeenCalledWith({
      where: {
        tenantId: 'tenant-1',
        OR: [
          { name: { contains: 'Veintiuno', mode: 'insensitive' } },
          { nit: { contains: 'Veintiuno', mode: 'insensitive' } },
          { phone: { contains: 'Veintiuno', mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, nit: true, phone: true, email: true },
      orderBy: { name: 'asc' },
      take: 20,
    });
    expect(result).toEqual([customer]);
  });

  it('sin búsqueda mantiene la ventana de 20 clientes e incluye el email (#106)', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const db = {
      customer: { findMany },
    } as unknown as Parameters<typeof GetCustomersForPOSUseCase.execute>[2];

    await GetCustomersForPOSUseCase.execute(undefined, 'tenant-1', db);

    expect(findMany).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-1' },
      select: { id: true, name: true, email: true, nit: true, phone: true },
      orderBy: { name: 'asc' },
      take: 20,
    });
  });
});
