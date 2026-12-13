import { describe, it, expect, vi } from 'vitest';
import {
  setTenantRlsContext,
  setSystemRlsContext,
  withTenantRlsContext,
  withSystemRlsContext,
} from './rls-context';

function createRawClient() {
  return {
    $executeRaw: vi.fn().mockResolvedValue(1),
  };
}

describe('RLS context helpers (#88)', () => {
  it('setTenantRlsContext fija app.current_tenant_id como local', async () => {
    const tx = createRawClient();
    await setTenantRlsContext(tx, 'tenant-1');
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    const [strings, ...values] = tx.$executeRaw.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    expect(strings.join('?')).toContain("set_config('app.current_tenant_id'");
    expect(strings.join('?')).toContain('true');
    expect(values).toEqual(['tenant-1']);
  });

  it('setSystemRlsContext activa app.bypass_rls', async () => {
    const tx = createRawClient();
    await setSystemRlsContext(tx);
    const [strings, ...values] = tx.$executeRaw.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    expect(strings.join('?')).toContain("set_config('app.bypass_rls'");
    expect(strings.join('?')).toContain("'on'");
    expect(values).toEqual([]);
  });

  it('withTenantRlsContext abre transacción, fija contexto y ejecuta fn con tx', async () => {
    const tx = createRawClient();
    const db = {
      $transaction: vi.fn(async (cb: (inner: typeof tx) => Promise<unknown>) => cb(tx)),
    };
    const fn = vi.fn().mockResolvedValue('resultado');

    const result = await withTenantRlsContext(db as never, 'tenant-1', fn);

    expect(result).toBe('resultado');
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(tx);
  });

  it('withTenantRlsContext exige tenantId', async () => {
    const db = { $transaction: vi.fn() };
    await expect(withTenantRlsContext(db as never, '', async () => 'x')).rejects.toThrow(
      'tenantId es requerido'
    );
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('withSystemRlsContext activa bypass dentro de la transacción', async () => {
    const tx = createRawClient();
    const db = {
      $transaction: vi.fn(async (cb: (inner: typeof tx) => Promise<unknown>) => cb(tx)),
    };
    const fn = vi.fn().mockResolvedValue('sistema');

    const result = await withSystemRlsContext(db as never, fn);

    expect(result).toBe('sistema');
    const [strings] = tx.$executeRaw.mock.calls[0] as [TemplateStringsArray];
    expect(strings.join('?')).toContain("set_config('app.bypass_rls'");
    expect(fn).toHaveBeenCalledWith(tx);
  });

  it('propaga errores de fn y no los silencia', async () => {
    const tx = createRawClient();
    const db = {
      $transaction: vi.fn(async (cb: (inner: typeof tx) => Promise<unknown>) => cb(tx)),
    };
    await expect(
      withTenantRlsContext(db as never, 'tenant-1', async () => {
        throw new Error('fallo interno');
      })
    ).rejects.toThrow('fallo interno');
  });
});
