import 'server-only';
import type { POSQuotation, Prisma } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import type {
  IPOSQuotationRepository,
  POSQuotationWithItems,
} from '../interfaces/quotation.repository.interface';

export class PrismaPOSQuotationRepository implements IPOSQuotationRepository {
  constructor(
    private readonly tenantId: string,
    private readonly userId?: string,
    private readonly customDb?: ReturnType<typeof getTenantPrisma>
  ) {}

  private get db() {
    return this.customDb ?? getTenantPrisma(this.tenantId, this.userId);
  }

  async findById(id: string): Promise<POSQuotation | null> {
    return this.db.pOSQuotation.findUnique({ where: { id } });
  }

  async findByIdWithItems(id: string): Promise<POSQuotationWithItems | null> {
    return this.db.pOSQuotation.findUnique({
      where: { id },
      include: { items: true },
    });
  }

  async findFirst(args?: Prisma.POSQuotationFindFirstArgs): Promise<POSQuotation | null> {
    return this.db.pOSQuotation.findFirst(args);
  }

  async findMany(args?: Prisma.POSQuotationFindManyArgs): Promise<POSQuotation[]> {
    return this.db.pOSQuotation.findMany(args);
  }

  async count(args?: Prisma.POSQuotationCountArgs): Promise<number> {
    return this.db.pOSQuotation.count(args);
  }

  async create(data: Prisma.POSQuotationUncheckedCreateInput): Promise<POSQuotation> {
    return this.db.pOSQuotation.create({ data });
  }

  async update(id: string, data: Prisma.POSQuotationUncheckedUpdateInput): Promise<POSQuotation> {
    return this.db.pOSQuotation.update({ where: { id }, data });
  }

  async delete(id: string): Promise<POSQuotation> {
    return this.db.pOSQuotation.delete({ where: { id } });
  }
}
