import type {
  CreditNote,
  CreditNoteItem,
  Prisma,
} from '@prisma/client';

export interface CreditNoteWithItems extends CreditNote {
  items?: CreditNoteItem[];
}

export interface ICreditNoteRepository {
  findById(id: string): Promise<CreditNote | null>;
  findByIdWithItems(id: string): Promise<CreditNoteWithItems | null>;
  findFirst(args?: Prisma.CreditNoteFindFirstArgs): Promise<CreditNote | null>;
  findMany(args?: Prisma.CreditNoteFindManyArgs): Promise<CreditNote[]>;
  count(args?: Prisma.CreditNoteCountArgs): Promise<number>;
  create(data: Prisma.CreditNoteUncheckedCreateInput): Promise<CreditNote>;
  update(id: string, data: Prisma.CreditNoteUncheckedUpdateInput): Promise<CreditNote>;
}
