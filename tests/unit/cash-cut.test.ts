import { describe, it, expect, vi, beforeEach } from "vitest";
import { Prisma } from "@prisma/client";
import { GenerateCashCutUseCase } from "@/use-cases/cash-register/GenerateCashCutUseCase";
import { getTenantPrisma } from "@/lib/tenant-prisma";

const REGISTER_ID = "123e4567-e89b-12d3-a456-426614174000";
const TENANT_ID = "550e8400-e29b-41d4-a716-446655440002";
const USER_ID = "550e8400-e29b-41d4-a716-446655440001";

const mockTx = {
    cashRegister: {
        findFirst: vi.fn(),
        updateMany: vi.fn(),
    },
};

const mockDb = {
    ...mockTx,
    $transaction: vi.fn(async (fn: any) => fn(mockTx)),
};

vi.mock("@/lib/tenant-prisma", () => ({
    getTenantPrisma: vi.fn(() => mockDb),
}));

describe("GenerateCashCutUseCase (Corte X y Corte Z)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        (getTenantPrisma as any).mockReturnValue(mockDb);
        mockDb.$transaction.mockImplementation(async (fn: any) => fn(mockTx));
    });

    it("valida existencia de la caja registradora", async () => {
        mockTx.cashRegister.findFirst.mockResolvedValue(null);

        await expect(
            GenerateCashCutUseCase.execute({
                cashRegisterId: REGISTER_ID,
                cutType: "CORTE_X",
                tenantId: TENANT_ID,
                userId: USER_ID,
            })
        ).rejects.toThrow("Caja registradora no encontrada");

        expect(mockDb.$transaction).toHaveBeenCalledTimes(1);
        expect(mockTx.cashRegister.findFirst).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: REGISTER_ID, tenantId: TENANT_ID },
            })
        );
    });

    it("genera Corte X sin cerrar la caja", async () => {
        mockTx.cashRegister.findFirst.mockResolvedValue({
            id: REGISTER_ID,
            name: "Caja Principal",
            tenantId: TENANT_ID,
            isOpen: true,
            openingBalance: 100,
            openedAt: new Date("2026-01-01T08:00:00Z"),
            openedBy: { id: USER_ID, name: "Admin", email: "admin@test.com" },
            transactions: [
                { type: "INCOME", amount: 50, createdAt: new Date("2026-01-01T09:00:00Z") },
                { type: "EXPENSE", amount: 20, createdAt: new Date("2026-01-01T10:00:00Z") },
            ],
        });

        const report = await GenerateCashCutUseCase.execute({
            cashRegisterId: REGISTER_ID,
            cutType: "CORTE_X",
            tenantId: TENANT_ID,
            userId: USER_ID,
        });

        expect(report.isClosed).toBe(false);
        expect(report.totalInflow).toBe(50);
        expect(report.totalOutflow).toBe(20);
        expect(mockTx.cashRegister.updateMany).not.toHaveBeenCalled();
    });

    it("cierra la caja atómicamente en CORTE_Z con expectedBalance y difference", async () => {
        mockTx.cashRegister.findFirst.mockResolvedValue({
            id: REGISTER_ID,
            name: "Caja Principal",
            tenantId: TENANT_ID,
            isOpen: true,
            openingBalance: 100,
            openedAt: new Date("2026-01-01T08:00:00Z"),
            openedBy: { id: USER_ID, name: "Admin", email: "admin@test.com" },
            transactions: [
                { type: "INCOME", amount: 80, createdAt: new Date("2026-01-01T09:00:00Z") },
            ],
        });
        mockTx.cashRegister.updateMany.mockResolvedValue({ count: 1 });

        const report = await GenerateCashCutUseCase.execute({
            cashRegisterId: REGISTER_ID,
            cutType: "CORTE_Z",
            physicalCashReported: 175,
            tenantId: TENANT_ID,
            userId: USER_ID,
        });

        expect(report.isClosed).toBe(true);
        expect(report.expectedCashInDrawer).toBe(180);
        expect(report.difference).toBe(-5);
        expect(mockTx.cashRegister.updateMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: REGISTER_ID, tenantId: TENANT_ID, isOpen: true },
                data: expect.objectContaining({
                    isOpen: false,
                    closedById: USER_ID,
                }),
            })
        );
    });

    it("cierra la caja en CORTE_Z cuando se omite physicalCashReported usando Decimal(0) en BD", async () => {
        mockTx.cashRegister.findFirst.mockResolvedValue({
            id: REGISTER_ID,
            name: "Caja Principal",
            tenantId: TENANT_ID,
            isOpen: true,
            openingBalance: 100,
            openedAt: new Date("2026-01-01T08:00:00Z"),
            openedBy: { id: USER_ID, name: "Admin", email: "admin@test.com" },
            transactions: [
                { type: "INCOME", amount: 80, createdAt: new Date("2026-01-01T09:00:00Z") },
            ],
        });
        mockTx.cashRegister.updateMany.mockResolvedValue({ count: 1 });

        const report = await GenerateCashCutUseCase.execute({
            cashRegisterId: REGISTER_ID,
            cutType: "CORTE_Z",
            tenantId: TENANT_ID,
            userId: USER_ID,
        });

        expect(report.isClosed).toBe(true);
        expect(report.expectedCashInDrawer).toBe(180);
        expect(report.physicalCashReported).toBeNull();
        expect(report.difference).toBeNull();
        expect(mockTx.cashRegister.updateMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: REGISTER_ID, tenantId: TENANT_ID, isOpen: true },
                data: expect.objectContaining({
                    isOpen: false,
                    closingBalance: new Prisma.Decimal(180),
                    expectedBalance: new Prisma.Decimal(180),
                    difference: new Prisma.Decimal(0),
                    closedById: USER_ID,
                }),
            })
        );
        const updatePayload = mockTx.cashRegister.updateMany.mock.calls[0]![0].data;
        expect(updatePayload.difference).toBeInstanceOf(Prisma.Decimal);
        expect(updatePayload.difference.toNumber()).toBe(0);
    });

    it("rechaza CORTE_Z si la caja ya fue cerrada concurrentemente (count !== 1)", async () => {
        mockTx.cashRegister.findFirst.mockResolvedValue({
            id: REGISTER_ID,
            name: "Caja Principal",
            tenantId: TENANT_ID,
            isOpen: true,
            openingBalance: 100,
            openedAt: new Date("2026-01-01T08:00:00Z"),
            openedBy: { id: USER_ID, name: "Admin", email: "admin@test.com" },
            transactions: [],
        });
        mockTx.cashRegister.updateMany.mockResolvedValue({ count: 0 });

        await expect(
            GenerateCashCutUseCase.execute({
                cashRegisterId: REGISTER_ID,
                cutType: "CORTE_Z",
                physicalCashReported: 100,
                tenantId: TENANT_ID,
                userId: USER_ID,
            })
        ).rejects.toThrow("La caja registradora ya está cerrada o fue modificada concurrentemente");
    });
});
