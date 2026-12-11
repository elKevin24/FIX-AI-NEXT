import { describe, it, expect, vi } from 'vitest';
import {
  getNextAtomicSequence,
  formatSequentialDocumentNumber,
  type DocumentSequenceKind,
} from './document-sequences';

describe('document-sequences (#115)', () => {
  const tenantId = '550e8400-e29b-41d4-a716-446655440000';

  it.each<[DocumentSequenceKind, string]>([
    ['invoice', 'invoice_sequences'],
    ['payment', 'payment_sequences'],
    ['quotation', 'quotation_sequences'],
    ['credit_note', 'credit_note_sequences'],
  ])('executes atomic upsert query against %s for kind=%s', async (kind, expectedTable) => {
    const queryRaw = vi.fn().mockResolvedValueOnce([{ last_value: 42 }]);
    const fallback = vi.fn().mockResolvedValue(99);

    const next = await getNextAtomicSequence({ $queryRaw: queryRaw }, kind, tenantId, 2026, fallback);

    expect(next).toBe(42);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    const sqlArg = queryRaw.mock.calls[0]?.[0] as { strings?: readonly string[] };
    const joinedSql = (sqlArg.strings ?? []).join('');
    expect(joinedSql).toContain(`"${expectedTable}"`);
    expect(joinedSql).toContain('ON CONFLICT ("tenant_id", "year")');
    expect(joinedSql).toContain('RETURNING "last_value"');
    expect(fallback).not.toHaveBeenCalled();
  });

  it('uses fallback when $queryRaw is unavailable (mocked unit DBs)', async () => {
    const fallback = vi.fn().mockResolvedValueOnce(7);
    const next = await getNextAtomicSequence({}, 'invoice', tenantId, 2026, fallback);

    expect(next).toBe(7);
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it('throws (sin fallback no at&#243;mico) cuando $queryRaw responde sin valor v&#225;lido (#115)', async () => {
    const queryRaw = vi.fn().mockResolvedValueOnce([]);
    const fallback = vi.fn().mockResolvedValueOnce(15);

    await expect(
      getNextAtomicSequence({ $queryRaw: queryRaw }, 'payment', tenantId, 2026, fallback)
    ).rejects.toThrow('para payment');

    expect(fallback).not.toHaveBeenCalled();
  });

  it('formats sequential document numbers with configurable zero padding', () => {
    expect(formatSequentialDocumentNumber('INV-2026', 1, 4)).toBe('INV-2026-0001');
    expect(formatSequentialDocumentNumber('COT-2026', 123, 5)).toBe('COT-2026-00123');
    expect(formatSequentialDocumentNumber('NC-2026', 10050, 4)).toBe('NC-2026-10050');
  });
});
