import type { CashRegister, CashTransaction, Prisma } from '@prisma/client';

export interface ICashRegisterRepository {
    findById(id: string): Promise<CashRegister | null>;
    findByIdWithTransactions(id: string): Promise<CashRegisterWithRelations | null>;
    findFirst(filter?: Prisma.CashRegisterFindFirstArgs): Promise<CashRegisterWithRelations | null>;
    findMany(filter?: Prisma.CashRegisterFindManyArgs): Promise<CashRegister[]>;
    create(data: Prisma.CashRegisterUncheckedCreateInput): Promise<CashRegister>;
    update(id: string, data: Prisma.CashRegisterUncheckedUpdateInput): Promise<CashRegister>;
    delete(id: string): Promise<CashRegister>;
    count(filter?: Prisma.CashRegisterCountArgs): Promise<number>;
}

export interface CashRegisterFilters {
    tenantId: string;
    isOpen?: boolean;
    from?: Date;
    to?: Date;
    search?: string;
    page?: number;
    limit?: number;
}

export interface CashRegisterWithRelations extends CashRegister {
    transactions?: CashTransaction[];
    openedBy?: { id: string; name?: string | null; email?: string | null } | null;
    closedBy?: { id: string; name?: string | null; email?: string | null } | null;
}
