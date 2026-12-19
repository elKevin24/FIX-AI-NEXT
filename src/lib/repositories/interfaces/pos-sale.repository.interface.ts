import type {
  POSSale,
  POSSaleItem,
  POSSalePayment,
  Prisma,
} from '@prisma/client';

export interface POSSaleWithRelations extends POSSale {
  items?: POSSaleItem[];
  payments?: POSSalePayment[];
}

export interface IPOSSaleRepository {
  findById(id: string): Promise<POSSale | null>;
  findByIdWithRelations(id: string): Promise<POSSaleWithRelations | null>;
  findFirst(args?: Prisma.POSSaleFindFirstArgs): Promise<POSSale | null>;
  findMany(args?: Prisma.POSSaleFindManyArgs): Promise<POSSale[]>;
  count(args?: Prisma.POSSaleCountArgs): Promise<number>;
  create(data: Prisma.POSSaleUncheckedCreateInput): Promise<POSSale>;
  update(id: string, data: Prisma.POSSaleUncheckedUpdateInput): Promise<POSSale>;
}
