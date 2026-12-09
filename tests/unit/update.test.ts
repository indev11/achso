import { describe, it, expect, vi } from 'vitest';

const download = vi.fn(async (cb: (e: { event: string; data?: object }) => void) => { cb({ event: 'Started', data: { contentLength: 10 } }); cb({ event: 'Progress', data: { chunkLength: 10 } }); });
const install = vi.fn(async () => { throw new Error('blocked'); });
const check = vi.fn(async () => ({ version: '9.9.9', download, install }));
vi.mock('virtual:pwa-register', () => ({ registerSW: () => async () => {} }));
vi.mock('../../src/lib/kv', () => ({ isDesktop: true }));
vi.mock('../../src/lib/native', () => ({ isNative: false }));
vi.mock('@tauri-apps/plugin-updater', () => ({ check }));
vi.mock('@tauri-apps/plugin-process', () => ({ relaunch: vi.fn() }));

describe('desktop updates', () => {
  it('downloads once however often it is asked, and says when installing fails', async () => {
    const { upd, checkUpdate, applyUpdate } = await import('../../src/lib/update.svelte');
    await Promise.all([checkUpdate(), checkUpdate()]);
    await checkUpdate();
    expect(download).toHaveBeenCalledTimes(1);
    expect(upd).toMatchObject({ ready: true, version: '9.9.9', progress: 100, downloading: false });
    await applyUpdate();
    expect(upd.installing).toBe(false);
    expect(upd.msg).toMatch(/could not be installed/);
  });
});
