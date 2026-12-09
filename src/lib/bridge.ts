// The Windows side of live captions and the screen lens: Tauri commands and events.
// Null in browsers and on other systems, where those features are not offered. Tests put a stand-in on window.
import { isDesktop } from './kv';

export interface Bridge {
  invoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  listen<T>(event: string, on: (payload: T) => void): Promise<unknown>;
  emitTo(window: string, event: string, payload: unknown): Promise<void>;
  translate(german: string): Promise<string>;
}

function tauri(): Bridge {
  const own = async () => (await import('@tauri-apps/api/webviewWindow')).getCurrentWebviewWindow();
  let translator: Promise<import('./translate').Translator> | null = null;
  const invoke = async <T>(cmd: string, args?: Record<string, unknown>) => (await import('@tauri-apps/api/core')).invoke<T>(cmd, args);
  return {
    invoke,
    listen: async <T>(event: string, on: (p: T) => void) => (await own()).listen<T>(event, e => on(e.payload)),
    emitTo: async (to, event, payload) => (await own()).emitTo(to, event, payload),
    async translate(german) {                   // the model is loaded on first use and then kept
      translator ??= import('./translate').then(t => t.createTranslator(file => invoke<ArrayBuffer>('model_file', { name: file })));
      try { return await (await translator).translate(german); }
      catch (e) { translator = null; throw e; }
    },
  };
}

const stand = import.meta.env.DEV && typeof window !== 'undefined' ? (window as unknown as { __LIVE_TEST__?: Bridge }).__LIVE_TEST__ : undefined;
export const bridge: Bridge | null = stand ?? (isDesktop && navigator.userAgent.includes('Windows') ? tauri() : null);
