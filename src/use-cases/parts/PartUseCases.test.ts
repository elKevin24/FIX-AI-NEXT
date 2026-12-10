import { describe, it, expect, vi } from 'vitest';
import { CreatePartUseCase, UpdatePartUseCase, DeletePartUseCase } from '@/use-cases/parts/PartUseCases';
import { IPartRepository } from '@/lib/repositories';

describe('PartUseCases with Mock Repository (SOLID DIP & Unit Testing)', () => {
    const mockRepo: IPartRepository = {
        findById: vi.fn(),
        findByIdWithUsages: vi.fn(),
        findMany: vi.fn(),
        findLowStock: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateStock: vi.fn(),
        delete: vi.fn(),
    };

    it('should create part with category, location, and minStock using injected repository', async () => {
        (mockRepo.create as any).mockResolvedValueOnce({
            id: 'part-1',
            name: 'SSD 512GB',
            quantity: 10,
            minStock: 3,
            category: 'Almacenamiento',
            location: 'Estante A2',
            cost: 30,
            price: 50,
            tenantId: 'tenant-1',
        });

        const res = await CreatePartUseCase.execute(
            {
                name: 'SSD 512GB',
                quantity: 10,
                minStock: 3,
                category: 'Almacenamiento',
                location: 'Estante A2',
                cost: 30,
                price: 50,
            },
            'tenant-1',
            'user-1',
            mockRepo
        );

        expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({
            name: 'SSD 512GB',
            quantity: 10,
            minStock: 3,
            category: 'Almacenamiento',
            location: 'Estante A2',
            cost: 30,
            price: 50,
            tenantId: 'tenant-1',
        }));
        expect(res.id).toBe('part-1');
    });

    it('should update part category, location, and minStock', async () => {
        (mockRepo.findById as any).mockResolvedValueOnce({
            id: 'part-1',
            name: 'SSD 512GB',
            tenantId: 'tenant-1',
        });
        (mockRepo.update as any).mockResolvedValueOnce({
            id: 'part-1',
            name: 'SSD 1TB',
            minStock: 4,
            category: 'Discos',
            location: 'Bodega B1',
        });

        await UpdatePartUseCase.execute(
            {
                partId: 'part-1',
                name: 'SSD 1TB',
                quantity: 8,
                minStock: 4,
                category: 'Discos',
                location: 'Bodega B1',
                cost: 50,
                price: 85,
            },
            'tenant-1',
            'user-1',
            false,
            mockRepo
        );

        expect(mockRepo.update).toHaveBeenCalledWith('part-1', expect.objectContaining({
            name: 'SSD 1TB',
            minStock: 4,
            category: 'Discos',
            location: 'Bodega B1',
        }));
    });

    it('should prevent deleting part that has registered usages', async () => {
        (mockRepo.findByIdWithUsages as any).mockResolvedValueOnce({
            id: 'part-1',
            name: 'SSD 512GB',
            tenantId: 'tenant-1',
            usages: [{ id: 'usage-1' }],
        });

        await expect(
            DeletePartUseCase.execute('part-1', 'tenant-1', 'user-1', false, mockRepo)
        ).rejects.toThrow('el repuesto tiene 1 registro(s) de uso asociados');
    });

    it('should prevent deleting part linked to POS sales, quotations, purchases, or templates (#116)', async () => {
        (mockRepo.delete as any).mockClear();
        (mockRepo.findByIdWithUsages as any).mockResolvedValueOnce({
            id: 'part-2',
            name: 'RAM 16GB',
            tenantId: 'tenant-1',
            usages: [],
            _count: {
                posSaleItems: 2,
                posQuotationItems: 1,
                creditNoteItems: 0,
                purchaseItems: 3,
                templateDefaultParts: 1,
            },
        });

        await expect(
            DeletePartUseCase.execute('part-2', 'tenant-1', 'user-1', false, mockRepo)
        ).rejects.toThrow('2 venta(s) POS, 1 cotización(es), 3 orden(es) de compra, 1 plantilla(s) de servicio');
        expect(mockRepo.delete).not.toHaveBeenCalled();
    });
});
