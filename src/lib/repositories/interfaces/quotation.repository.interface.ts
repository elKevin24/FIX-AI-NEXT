import type {
  POSQuotation,
  POSQuotationItem,
  Prisma,
} from '@prisma/client';

export interface POSQuotationWithItems extends POSQuotation {
  items?: POSQuotationItem[];
}

export interface IPOSQuotationRepository {
  findById(id: string): Promise<POSQuotation | null>;
  findByIdWithItems(id: string): Promise<POSQuotationWithItems | null>;
  findFirst(args?: Prisma.POSQuotationFindFirstArgs): Promise<POSQuotation | null>;
  findMany(args?: Prisma.POSQuotationFindManyArgs): Promise<POSQuotation[]>;
  count(args?: Prisma.POSQuotationCountArgs): Promise<number>;
  create(data: Prisma.POSQuotationUncheckedCreateInput): Promise<POSQuotation>;
  update(id: string, data: Prisma.POSQuotationUncheckedUpdateInput): Promise<POSQuotation>;
  delete(id: string): Promise<POSQuotation>;
}
