// Sync and feedback server for Achso, for Cloudflare Workers + D1. No dependencies.
// It stores locked (end-to-end encrypted) copies it cannot read, and forwards bug reports to a Discord channel.
interface D1Result<T = unknown> { results?: T[]; meta?: { changes?: number } }
interface D1Prepared { bind(...v: unknown[]): D1Prepared; first<T = unknown>(): Promise<T | null>; run(): Promise<D1Result>; all<T = unknown>(): Promise<D1Result<T>> }
interface D1 { prepare(sql: string): D1Prepared }
export interface Env { DB: D1; DISCORD_WEBHOOK_URL?: string; ALLOWED_ORIGINS?: string }

const DEFAULT_ORIGINS = ['https://indev11.github.io', 'http://localhost:5173', 'http://localhost:4173', 'http://127.0.0.1:4173', 'tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost', 'capacitor://localhost', 'https://localhost'];   // the last two are the iPhone and Android apps
const MAX_BLOB = 1_500_000;           // characters of locked progress per key
const MAX_FEEDBACK_PER_HOUR = 5;
const MAX_NEW_COPIES_PER_HOUR = 10;    // stops one connection filling the database with made-up keys
const MAX_REPORT_BODY = 8_000;

const origins = (env: Env) => (env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',').map(s => s.trim()) : DEFAULT_ORIGINS);
const cors = (req: Request, env: Env): Record<string, string> => {
  const o = req.headers.get('origin') ?? '';
  return origins(env).includes(o)
    ? { 'access-control-allow-origin': o, 'access-control-allow-methods': 'GET,PUT,DELETE,POST,OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'origin' }
    : { vary: 'origin' };
};
const json = (req: Request, env: Env, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors(req, env) } });
const isId = (s: string) => /^[0-9a-f]{64}$/.test(s);
const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
async function sha256(s: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), b => b.toString(16).padStart(2, '0')).join('');
}

/** Counts one use against this connection's hourly allowance. Only a hash of the address is kept, and past hours are removed. */
async function tooMany(req: Request, env: Env, kind: string, max: number) {
  const hour = Math.floor(Date.now() / 3_600_000);
  const bucket = (await sha256(kind + (req.headers.get('cf-connecting-ip') ?? 'x'))).slice(0, 16) + ':' + hour;
  await env.DB.prepare("DELETE FROM limits WHERE CAST(substr(bucket, instr(bucket, ':') + 1) AS INTEGER) < ?").bind(hour).run();
  await env.DB.prepare('INSERT INTO limits (bucket, n) VALUES (?, 1) ON CONFLICT(bucket) DO UPDATE SET n = n + 1').bind(bucket).run();
  const used = await env.DB.prepare('SELECT n FROM limits WHERE bucket = ?').bind(bucket).first<{ n: number }>();
  return (used?.n ?? 0) > max;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const path = new URL(req.url).pathname;
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req, env) });
    if (path === '/' || path === '/v1/health') return json(req, env, { ok: true, app: 'lrq-sync' });

    const m = path.match(/^\/v1\/sync\/([0-9a-f]+)$/);
    if (m) {
      const id = m[1];
      if (!isId(id)) return json(req, env, { error: 'bad id' }, 400);
      if (req.method === 'GET') {
        const row = await env.DB.prepare('SELECT rev, blob FROM sync WHERE id = ?').bind(id).first<{ rev: number; blob: string }>();
        return row ? json(req, env, row) : json(req, env, { error: 'none' }, 404);
      }
      if (req.method === 'PUT') {
        const text = await req.text();
        if (text.length > MAX_BLOB + 1000) return json(req, env, { error: 'too big' }, 413);
        let b: { baseRev?: unknown; blob?: unknown };
        try { b = JSON.parse(text); } catch { return json(req, env, { error: 'bad body' }, 400); }
        if (typeof b.blob !== 'string' || b.blob.length > MAX_BLOB || typeof b.baseRev !== 'number') return json(req, env, { error: 'bad body' }, 400);
        const now = Date.now();
        if (b.baseRev === 0) {
          if (await tooMany(req, env, 'sync:', MAX_NEW_COPIES_PER_HOUR)) return json(req, env, { error: 'Too many new sync keys from this connection. Try again in an hour.' }, 429);
          const r = await env.DB.prepare('INSERT OR IGNORE INTO sync (id, rev, blob, updated) VALUES (?, 1, ?, ?)').bind(id, b.blob, now).run();
          if ((r.meta?.changes ?? 0) > 0) return json(req, env, { rev: 1 });
        } else {
          const r = await env.DB.prepare('UPDATE sync SET rev = rev + 1, blob = ?, updated = ? WHERE id = ? AND rev = ?').bind(b.blob, now, id, b.baseRev).run();
          if ((r.meta?.changes ?? 0) > 0) return json(req, env, { rev: b.baseRev + 1 });
        }
        return json(req, env, { error: 'conflict' }, 409);          // another device wrote first: the app pulls, merges and tries again
      }
      if (req.method === 'DELETE') {
        await env.DB.prepare('DELETE FROM sync WHERE id = ?').bind(id).run();
        return json(req, env, { ok: true });
      }
      return json(req, env, { error: 'method' }, 405);
    }

    if (path === '/v1/feedback' && req.method === 'POST') {
      let b: Record<string, unknown>;
      const body = await req.text();
      if (body.length > MAX_REPORT_BODY) return json(req, env, { error: 'too big' }, 413);
      try { b = JSON.parse(body) as Record<string, unknown>; } catch { return json(req, env, { error: 'bad body' }, 400); }
      const kind = b.kind === 'bug' ? 'bug' : 'idea', message = clip(b.message, 2000);
      if (message.length < 5) return json(req, env, { error: 'Please write a little more.' }, 400);
      const contact = clip(b.contact, 200), version = clip(b.version, 40), platform = clip(b.platform, 200);
      if (await tooMany(req, env, 'report:', MAX_FEEDBACK_PER_HOUR)) return json(req, env, { error: 'Too many reports from this connection. Try again in an hour.' }, 429);
      await env.DB.prepare('INSERT INTO feedback (kind, message, contact, version, platform, created) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(kind, message, contact || null, version || null, platform || null, Date.now()).run();
      if (env.DISCORD_WEBHOOK_URL) {
        const embed = {
          title: kind === 'bug' ? 'Bug report' : 'Feature idea', description: message, color: kind === 'bug' ? 0xe5484d : 0x2ba4ee,
          fields: [{ name: 'Version', value: version || '-', inline: true }, { name: 'Platform', value: platform || '-', inline: true }, { name: 'Contact', value: contact || '-', inline: false }],
        };
        try {
          await fetch(env.DISCORD_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'Achso', embeds: [embed] }) });
        } catch { /* the report is saved either way */ }
      }
      return json(req, env, { ok: true });
    }
    return json(req, env, { error: 'not found' }, 404);
  },
} satisfies { fetch(req: Request, env: Env): Promise<Response> };
