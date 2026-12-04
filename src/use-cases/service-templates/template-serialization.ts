import 'server-only';
import { Prisma, TicketPriority } from '@prisma/client';

type NumericLike = Prisma.Decimal | number | null | undefined;

export interface SerializablePart {
  price?: NumericLike;
  cost?: NumericLike;
}

export interface SerializableDefaultPart<P extends SerializablePart = SerializablePart> {
  part?: P | null;
}

export interface SerializableTemplate<DP extends SerializableDefaultPart = SerializableDefaultPart> {
  laborCost?: NumericLike;
  defaultParts?: DP[];
}

export type SerializedPart<P extends SerializablePart> = Omit<P, 'price' | 'cost'> & {
  price: number;
  cost: number | null;
};

export type SerializedDefaultPart<DP extends SerializableDefaultPart> = DP extends { part: infer P }
  ? Omit<DP, 'part'> & {
      part: P extends SerializablePart ? SerializedPart<P> : P;
    }
  : DP;

export type SerializedTemplate<T extends SerializableTemplate> = Omit<T, 'laborCost' | 'defaultParts'> & {
  laborCost: number | null;
} & (T extends { defaultParts: Array<infer DP extends SerializableDefaultPart> }
  ? { defaultParts: Array<SerializedDefaultPart<DP>> }
  : unknown);

/**
 * Convert template priority string to TicketPriority enum
 */
export function convertPriorityToEnum(priority: string): TicketPriority {
  const upperPriority = priority.toUpperCase();

  switch (upperPriority) {
    case 'LOW':
      return TicketPriority.LOW;
    case 'MEDIUM':
    case 'NORMAL':
      return TicketPriority.MEDIUM;
    case 'HIGH':
      return TicketPriority.HIGH;
    case 'URGENT':
      return TicketPriority.URGENT;
    default:
      return TicketPriority.MEDIUM;
  }
}

/**
 * Helper to serialize template with Prisma Decimals into plain numbers for JSON/Client boundaries
 */
export function serializeTemplate<T extends SerializableTemplate>(template: T): SerializedTemplate<T> {
  if (!template) {
    return template as unknown as SerializedTemplate<T>;
  }
  return {
    ...template,
    laborCost: template.laborCost ? Number(template.laborCost) : null,
    ...(template.defaultParts
      ? {
          defaultParts: template.defaultParts.map((dp) => ({
            ...dp,
            part: dp.part
              ? {
                  ...dp.part,
                  price: dp.part.price ? Number(dp.part.price) : 0,
                  cost: dp.part.cost ? Number(dp.part.cost) : null,
                }
              : dp.part,
          })),
        }
      : {}),
  } as SerializedTemplate<T>;
}
