import 'server-only';
import { Prisma } from "@prisma/client";
import { getTenantPrisma } from "@/lib/tenant-prisma";

export type CutType = "CORTE_X" | "CORTE_Z";

export interface GenerateCashCutInput {
    cashRegisterId: string;
    cutType: CutType;
    physicalCashReported?: number;
    tenantId: string;
    userId: string;
}

export interface PaymentBreakdown {
    method: string;
    amount: number;
    count: number;
}

export interface CashCutReport {
    cashRegisterId: string;
    registerName: string;
    cutType: CutType;
    openedAt: Date;
    generatedAt: Date;
    openedBy: string;
    generatedBy: string;
    openingBalance: number;
    totalSales: number;
    totalInflow: number;
    totalOutflow: number;
    salesByPaymentMethod: PaymentBreakdown[];
    expectedCashInDrawer: number;
    physicalCashReported: number | null;
    difference: number | null; // Sobrante (+) o Faltante (-)
    isClosed: boolean;
}

/**
 * Caso de Uso desacoplado para generar Cortes de Caja:
 * - Corte X: Arqueo parcial en tiempo real sin cerrar la sesion de caja.
 * - Corte Z: Cierre fiscal/definitivo del turno con congelamiento de balance.
 */
export class GenerateCashCutUseCase {
    static async execute(input: GenerateCashCutInput): Promise<CashCutReport> {
        const { cashRegisterId, cutType, physicalCashReported, tenantId, userId } = input;
        const tenantDb = getTenantPrisma(tenantId, userId);

        return await tenantDb.$transaction(async (tx: Prisma.TransactionClient) => {
            const register = await tx.cashRegister.findFirst({
                where: { id: cashRegisterId, tenantId },
                include: {
                    openedBy: { select: { id: true, name: true, email: true } },
                    transactions: {
                        where: { createdAt: { gte: new Date(0) } },
                        orderBy: { createdAt: "asc" }
                    }
                }
            });

            if (!register) {
                throw new Error("Caja registradora no encontrada");
            }

            const openedDate = register.openedAt ? new Date(register.openedAt) : new Date(0);

            // Obtener transacciones desde la apertura
            const transactions = (register.transactions || []).filter((cashTx) =>
                new Date(cashTx.createdAt) >= openedDate
            );

            let totalInflow = 0;
            let totalOutflow = 0;
            const methodsMap: Record<string, { amount: number; count: number }> = {};

            for (const cashTx of transactions) {
                const amount = Number(cashTx.amount);
                const method = "CASH"; // Metodo base para transacciones de caja

                if (!methodsMap[method]) {
                    methodsMap[method] = { amount: 0, count: 0 };
                }
                methodsMap[method].amount += amount;
                methodsMap[method].count += 1;

                if (cashTx.type === "INCOME" || cashTx.type === "SALE" || cashTx.type === "INFLOW") {
                    totalInflow += amount;
                } else if (cashTx.type === "EXPENSE" || cashTx.type === "OUTFLOW" || cashTx.type === "WITHDRAWAL") {
                    totalOutflow += amount;
                }
            }

            const openingBalance = Number(register.openingBalance);
            const cashSales = methodsMap["CASH"]?.amount || 0;
            const expectedCashInDrawer = openingBalance + cashSales - totalOutflow;

            const breakdown: PaymentBreakdown[] = Object.entries(methodsMap).map(([method, data]) => ({
                method,
                amount: data.amount,
                count: data.count,
            }));

            const physical = typeof physicalCashReported === "number" ? physicalCashReported : null;
            const difference = physical !== null ? physical - expectedCashInDrawer : null;

            // Si es Corte Z, cerrar formalmente la caja de forma atómica dentro de la transacción
            let isClosed = !register.isOpen;
            if (cutType === "CORTE_Z") {
                const closed = await tx.cashRegister.updateMany({
                    where: { id: register.id, tenantId, isOpen: true },
                    data: {
                        isOpen: false,
                        closingBalance: new Prisma.Decimal(physical ?? expectedCashInDrawer),
                        expectedBalance: new Prisma.Decimal(expectedCashInDrawer),
                        difference: new Prisma.Decimal(difference ?? 0),
                        closedAt: new Date(),
                        closedById: userId,
                    }
                });

                if (closed.count !== 1) {
                    throw new Error("La caja registradora ya está cerrada o fue modificada concurrentemente");
                }
                isClosed = true;
            }

            return {
                cashRegisterId: register.id,
                registerName: register.name,
                cutType,
                openedAt: register.openedAt || new Date(),
                generatedAt: new Date(),
                openedBy: register.openedBy?.name || register.openedBy?.email || "Desconocido",
                generatedBy: userId,
                openingBalance,
                totalSales: totalInflow,
                totalInflow,
                totalOutflow,
                salesByPaymentMethod: breakdown,
                expectedCashInDrawer,
                physicalCashReported: physical,
                difference,
                isClosed,
            };
        });
    }
}

