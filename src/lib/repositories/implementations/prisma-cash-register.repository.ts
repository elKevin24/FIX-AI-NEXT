import 'server-only';
import type { CashRegister, Prisma } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import type {
    ICashRegisterRepository,
    CashRegisterWithRelations,
} from '../interfaces/cash-register.repository.interface';

export class PrismaCashRegisterRepository implements ICashRegisterRepository {
    constructor(
        private readonly tenantId: string,
        private readonly userId: string = '',
        private readonly customDb?: ReturnType<typeof getTenantPrisma>
    ) {}

    private get db() {
        return this.customDb ?? getTenantPrisma(this.tenantId, this.userId);
    }

    async findById(id: string): Promise<CashRegister | null> {
        return this.db.cashRegister.findUnique({ where: { id } });
    }

    async findByIdWithTransactions(id: string): Promise<CashRegisterWithRelations | null> {
        return this.db.cashRegister.findUnique({
            where: { id },
            include: { transactions: true },
        });
    }

    async findFirst(filter?: Prisma.CashRegisterFindFirstArgs): Promise<CashRegisterWithRelations | null> {
        return this.db.cashRegister.findFirst(filter) as Promise<CashRegisterWithRelations | null>;
    }

    async findMany(filter?: Prisma.CashRegisterFindManyArgs): Promise<CashRegister[]> {
        return this.db.cashRegister.findMany(filter);
    }

    async create(data: Prisma.CashRegisterUncheckedCreateInput): Promise<CashRegister> {
        return this.db.cashRegister.create({ data });
    }

    async update(id: string, data: Prisma.CashRegisterUncheckedUpdateInput): Promise<CashRegister> {
        return this.db.cashRegister.update({ where: { id }, data });
    }

    async delete(id: string): Promise<CashRegister> {
        return this.db.cashRegister.delete({ where: { id } });
    }

    async count(filter?: Prisma.CashRegisterCountArgs): Promise<number> {
        return this.db.cashRegister.count(filter);
    }
}
