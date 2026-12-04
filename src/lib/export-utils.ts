const FORMULA_INJECTION_REGEX = /^[=+\-@\t\r]/;

export function sanitizeSpreadsheetValue(value: unknown): string | number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  const text = value === null || value === undefined ? '' : String(value);
  if (FORMULA_INJECTION_REGEX.test(text)) {
    return `'${text}`;
  }
  return text;
}

export function formatCsvCell(value: unknown): string {
  const sanitized = sanitizeSpreadsheetValue(value);
  if (typeof sanitized === 'number') {
    return String(sanitized);
  }
  const normalized = sanitized.replace(/\r?\n/g, ' ').replace(/"/g, '""');
  return `"${normalized}"`;
}

export function iteratorToStream(iterator: AsyncGenerator<string>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await iterator.next();
      if (done) {
        controller.close();
      } else {
        controller.enqueue(encoder.encode(value));
      }
    },
  });
}
