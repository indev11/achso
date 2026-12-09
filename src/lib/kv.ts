// A small synchronous key-value store, so the rest of the app never has to care where data lives.
//   Browser / PWA:  localStorage.
//   Desktop app:    a SQLite file in the user's data folder. Everything is read into memory at start-up (initKv)
//                   and changes are written back to SQLite a moment later.
export const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

let mem: Map<string, string> | null = null;
let db: { execute: (q: string, v?: unknown[]) => Promise<unknown> } | null = null;
const dirty = new Map<string, string | null>();       // null = delete
let timer: ReturnType<typeof setTimeout> | undefined;

async function flush() {
  timer = undefined;
  if (!db || !dirty.size) return;
  const batch = [...dirty]; dirty.clear();
  try {
    for (const [k, v] of batch) {
      if (v === null) await db.execute('DELETE FROM kv WHERE k = $1', [k]);
      else await db.execute('INSERT INTO kv (k, v) VALUES ($1, $2) ON CONFLICT(k) DO UPDATE SET v = excluded.v', [k, v]);
    }
  } catch (e) { console.warn('could not save to the database', e); for (const [k, v] of batch) if (!dirty.has(k)) dirty.set(k, v); }
}
const later = () => { timer ??= setTimeout(flush, 200); };

/** Call once before anything reads data. A no-op in the browser. */
export async function initKv() {
  if (!isDesktop) return;
  const { default: Database } = await import('@tauri-apps/plugin-sql');
  const d = await Database.load('sqlite:lrq.db');
  await d.execute('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  const rows = await d.select<{ k: string; v: string }[]>('SELECT k, v FROM kv');
  db = d; mem = new Map(rows.map(r => [r.k, r.v]));
  addEventListener('pagehide', () => { void flush(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flush(); });
}

export const kvGet = (k: string): string | null => (mem ? mem.get(k) ?? null : localStorage.getItem(k));
export function kvSet(k: string, v: string) { if (mem) { mem.set(k, v); dirty.set(k, v); later(); } else localStorage.setItem(k, v); }
export function kvRemove(k: string) { if (mem) { mem.delete(k); dirty.set(k, null); later(); } else localStorage.removeItem(k); }
