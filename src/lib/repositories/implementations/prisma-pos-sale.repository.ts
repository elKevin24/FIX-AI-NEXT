import 'server-only';
import type { POSSale, Prisma } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import type {
  IPOSSaleRepository,
  POSSaleWithRelations,
} from '../interfaces/pos-sale.repository.interface';

export class PrismaPOSSaleRepository implements IPOSSaleRepository {
  constructor(
    private readonly tenantId: string,
    private readonly userId?: string,
    private readonly customDb?: ReturnType<typeof getTenantPrisma>
  ) {}

  private get db() {
    return this.customDb ?? getTenantPrisma(this.tenantId, this.userId);
  }

  async findById(id: string): Promise<POSSale | null> {
    return this.db.pOSSale.findUnique({ where: { id } });
  }

  async findByIdWithRelations(id: string): Promise<POSSaleWithRelations | null> {
    return this.db.pOSSale.findUnique({
      where: { id },
      include: {
        items: true,
        payments: true,
      },
    });
  }

  async findFirst(args?: Prisma.POSSaleFindFirstArgs): Promise<POSSale | null> {
    return this.db.pOSSale.findFirst(args);
  }

  async findMany(args?: Prisma.POSSaleFindManyArgs): Promise<POSSale[]> {
    return this.db.pOSSale.findMany(args);
  }

  async count(args?: Prisma.POSSaleCountArgs): Promise<number> {
    return this.db.pOSSale.count(args);
  }

  async create(data: Prisma.POSSaleUncheckedCreateInput): Promise<POSSale> {
    return this.db.pOSSale.create({ data });
  }

  async update(id: string, data: Prisma.POSSaleUncheckedUpdateInput): Promise<POSSale> {
    return this.db.pOSSale.update({ where: { id }, data });
  }
}
