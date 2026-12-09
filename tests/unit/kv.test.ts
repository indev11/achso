import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('kv storage', () => {
  beforeEach(() => { vi.resetModules(); localStorage.clear(); delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__; });
  afterEach(() => { vi.useRealTimers(); vi.doUnmock('@tauri-apps/plugin-sql'); });

  it('in the browser it is localStorage', async () => {
    const kv = await import('../../src/lib/kv');
    expect(kv.isDesktop).toBe(false);
    kv.kvSet('a', '1'); expect(localStorage.getItem('a')).toBe('1'); expect(kv.kvGet('a')).toBe('1');
    kv.kvRemove('a'); expect(kv.kvGet('a')).toBeNull();
  });

  it('on the desktop it reads SQLite once, then serves from memory and writes behind', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    const calls: [string, unknown[]?][] = [];
    const db = { execute: vi.fn(async (q: string, v?: unknown[]) => { calls.push([q, v]); }), select: vi.fn(async () => [{ k: 'deutsch.theme', v: 'light' }]) };
    vi.doMock('@tauri-apps/plugin-sql', () => ({ default: { load: vi.fn(async () => db) } }));
    vi.useFakeTimers();
    const kv = await import('../../src/lib/kv');
    expect(kv.isDesktop).toBe(true);
    await kv.initKv();
    expect(kv.kvGet('deutsch.theme')).toBe('light');                 // came from the database
    kv.kvSet('deutsch.theme', 'dark'); kv.kvSet('x', 'y'); kv.kvRemove('x');
    expect(kv.kvGet('deutsch.theme')).toBe('dark');                  // visible at once
    expect(localStorage.getItem('deutsch.theme')).toBeNull();        // and not in the browser store
    await vi.advanceTimersByTimeAsync(300);
    const writes = calls.filter(c => /INSERT|DELETE/.test(c[0]));
    expect(writes.map(w => w[1])).toEqual([['deutsch.theme', 'dark'], ['x']]);   // the last value per key only: theme saved, x deleted
    expect(writes[0][0]).toContain('ON CONFLICT');
  });
});
