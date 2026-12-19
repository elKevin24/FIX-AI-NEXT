import 'server-only';
import type { Invoice, Prisma } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import type {
    IInvoiceRepository,
    InvoiceDetailRelations,
    InvoiceFullRelations,
} from '../interfaces/invoice.repository.interface';

export class PrismaInvoiceRepository implements IInvoiceRepository {
    constructor(
        private readonly tenantId: string,
        private readonly userId: string = '',
        private readonly customDb?: ReturnType<typeof getTenantPrisma>
    ) {}

    private get db() {
        return this.customDb ?? getTenantPrisma(this.tenantId, this.userId);
    }

    async findById(id: string): Promise<Invoice | null> {
        return this.db.invoice.findUnique({ where: { id } });
    }

    async findByIdWithRelations(id: string): Promise<InvoiceFullRelations | null> {
        return this.db.invoice.findUnique({
            where: { id },
            include: {
                customer: true,
                ticket: true,
                payments: true,
            },
        });
    }

    async findFirst(filter?: Prisma.InvoiceFindFirstArgs): Promise<InvoiceDetailRelations | null> {
        return this.db.invoice.findFirst(filter) as Promise<InvoiceDetailRelations | null>;
    }

    async findMany(filter?: Prisma.InvoiceFindManyArgs): Promise<Invoice[]> {
        return this.db.invoice.findMany(filter);
    }

    async create(data: Prisma.InvoiceUncheckedCreateInput): Promise<Invoice> {
        return this.db.invoice.create({ data });
    }

    async update(id: string, data: Prisma.InvoiceUncheckedUpdateInput): Promise<Invoice> {
        return this.db.invoice.update({ where: { id }, data });
    }

    async delete(id: string): Promise<Invoice> {
        return this.db.invoice.delete({ where: { id } });
    }

    async count(filter?: Prisma.InvoiceCountArgs): Promise<number> {
        return this.db.invoice.count(filter);
    }
}
