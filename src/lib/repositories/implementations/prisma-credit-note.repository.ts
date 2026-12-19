import 'server-only';
import type { CreditNote, Prisma } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import type {
  CreditNoteWithItems,
  ICreditNoteRepository,
} from '../interfaces/credit-note.repository.interface';

export class PrismaCreditNoteRepository implements ICreditNoteRepository {
  constructor(
    private readonly tenantId: string,
    private readonly userId?: string,
    private readonly customDb?: ReturnType<typeof getTenantPrisma>
  ) {}

  private get db() {
    return this.customDb ?? getTenantPrisma(this.tenantId, this.userId);
  }

  async findById(id: string): Promise<CreditNote | null> {
    return this.db.creditNote.findUnique({ where: { id } });
  }

  async findByIdWithItems(id: string): Promise<CreditNoteWithItems | null> {
    return this.db.creditNote.findUnique({
      where: { id },
      include: { items: true },
    });
  }

  async findFirst(args?: Prisma.CreditNoteFindFirstArgs): Promise<CreditNote | null> {
    return this.db.creditNote.findFirst(args);
  }

  async findMany(args?: Prisma.CreditNoteFindManyArgs): Promise<CreditNote[]> {
    return this.db.creditNote.findMany(args);
  }

  async count(args?: Prisma.CreditNoteCountArgs): Promise<number> {
    return this.db.creditNote.count(args);
  }

  async create(data: Prisma.CreditNoteUncheckedCreateInput): Promise<CreditNote> {
    return this.db.creditNote.create({ data });
  }

  async update(id: string, data: Prisma.CreditNoteUncheckedUpdateInput): Promise<CreditNote> {
    return this.db.creditNote.update({ where: { id }, data });
  }
}
