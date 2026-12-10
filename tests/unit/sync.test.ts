// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { mergePayload, emptyPayload, sameData, type Payload } from '../../src/lib/syncmerge';
import { newKey, validKey, cleanKey, prettyKey, deriveKeys, seal, open, pairText, keyFromPair } from '../../src/lib/synccrypto';
import worker, { type Env } from '../../server/src/index';

const P = (x: Partial<Payload>): Payload => ({ ...emptyPayload(), ...x });

describe('merging two devices', () => {
  it('keeps the higher counts, the union of stars, passed units and pages read', () => {
    const a = P({ cards: { w1: { ok: 3, no: 1, last: 1 } }, stars: { w1: 1 }, log: { '100': { n: 10, sec: 60 } }, path: { u1: { best: 70, passed: false, steps: { read: 1 } } }, read: { b: 2 } });
    const b = P({ cards: { w1: { ok: 2, no: 4, last: 0 }, w2: { ok: 1, no: 0, last: 1 } }, stars: { w2: 1 }, log: { '100': { n: 4, nw: 2 }, '101': { n: 7 } }, path: { u1: { best: 85, passed: true, steps: { learn: 1 } } }, read: { b: 1, c: 5 } });
    const m = mergePayload(a, b);
    expect(m.cards.w1).toEqual({ ok: 3, no: 4, last: 0 });          // b has tried it more, so its latest result wins
    expect(m.cards.w2).toEqual({ ok: 1, no: 0, last: 1 });
    expect(Object.keys(m.stars).sort()).toEqual(['w1', 'w2']);
    expect(m.log['100']).toEqual({ n: 10, nw: 2, sec: 60 });
    expect(m.log['101']).toEqual({ n: 7 });
    expect(m.path.u1).toEqual({ best: 85, passed: true, steps: { read: 1, learn: 1 } });
    expect(m.read).toEqual({ b: 2, c: 5 });
  });
  it('gives the same result whichever device merges first, and merging twice changes nothing', () => {
    const a = P({ cards: { x: { ok: 5, no: 0, last: 1 } }, read: { b: 3 } }), b = P({ cards: { x: { ok: 2, no: 2, last: 0 }, y: { ok: 1, no: 1, last: 0 } } });
    expect(sameData(mergePayload(a, b), mergePayload(b, a))).toBe(true);
    const m = mergePayload(a, b);
    expect(sameData(mergePayload(m, b), m)).toBe(true);
  });
  it('takes the newest change for name, picture and settings, field by field; on a tie the online copy wins', () => {
    const mine = P({ me: { name: { v: 'Old', at: 1 }, 'set.goal': { v: 50, at: 9 }, pic: { v: '', at: 0 } } });
    const online = P({ me: { name: { v: 'New', at: 5 }, 'set.goal': { v: 20, at: 2 }, pic: { v: 'preset:p3', at: 0 } } });
    expect(mergePayload(mine, online).me).toEqual({ name: { v: 'New', at: 5 }, 'set.goal': { v: 50, at: 9 }, pic: { v: 'preset:p3', at: 0 } });
    expect(mergePayload(P({}), online).me).toEqual(online.me);      // an older copy without these fields loses nothing
    expect(mergePayload(mine, P({})).me).toEqual(mine.me);
  });
});

describe('the sync key', () => {
  it('has 26 characters in groups, accepts sloppy typing, and locks and unlocks data', async () => {
    const k = newKey();
    expect(k).toMatch(/^[A-Z2-7]{5}(-[A-Z2-7]{5}){3}-[A-Z2-7]{6}$/);
    expect(validKey(k.toLowerCase().replace(/-/g, ' '))).toBe(true);
    expect(prettyKey(cleanKey(k))).toBe(k);
    expect(validKey('hello')).toBe(false);
    const { id, aes } = await deriveKeys(k), again = await deriveKeys(k.toLowerCase());
    expect(id).toMatch(/^[0-9a-f]{64}$/); expect(again.id).toBe(id);
    const blob = await seal({ cards: { a: 1 } }, aes);
    expect(blob).not.toContain('cards');
    expect(await open(blob, again.aes)).toEqual({ cards: { a: 1 } });
    const other = await deriveKeys(newKey());
    await expect(open(blob, other.aes)).rejects.toBeTruthy();       // another key cannot read it
  });
});

// a tiny stand-in for D1, enough for the queries the server makes
function fakeDb() {
  const sync = new Map<string, { rev: number; blob: string }>(), limits = new Map<string, number>(), feedback: unknown[][] = [];
  const stmt = (sql: string) => ({
    args: [] as unknown[],
    bind(...a: unknown[]) { this.args = a; return this; },
    async first() {
      if (sql.startsWith('SELECT rev, blob')) return sync.get(this.args[0] as string) ?? null;
      if (sql.startsWith('SELECT n FROM limits')) return limits.has(this.args[0] as string) ? { n: limits.get(this.args[0] as string) } : null;
      return null;
    },
    async run() {
      const a = this.args;
      if (sql.startsWith('INSERT OR IGNORE INTO sync')) { if (sync.has(a[0] as string)) return { meta: { changes: 0 } }; sync.set(a[0] as string, { rev: 1, blob: a[1] as string }); return { meta: { changes: 1 } }; }
      if (sql.startsWith('UPDATE sync')) { const r = sync.get(a[2] as string); if (!r || r.rev !== a[3]) return { meta: { changes: 0 } }; sync.set(a[2] as string, { rev: r.rev + 1, blob: a[0] as string }); return { meta: { changes: 1 } }; }
      if (sql.startsWith('DELETE FROM sync')) { sync.delete(a[0] as string); return { meta: { changes: 1 } }; }
      if (sql.startsWith('INSERT INTO limits')) { limits.set(a[0] as string, (limits.get(a[0] as string) ?? 0) + 1); return {}; }
      if (sql.startsWith('INSERT INTO feedback')) { feedback.push(a); return {}; }
      if (sql.startsWith('DELETE FROM limits')) { for (const k of limits.keys()) if (Number(k.split(':')[1]) < (a[0] as number)) limits.delete(k); return {}; }
      return {};
    },
    async all() { return { results: [] }; },
  });
  return { db: { prepare: (sql: string) => stmt(sql) } as unknown as Env['DB'], feedback, limits };
}
const ID = 'a'.repeat(64);
const call = (env: Env, path: string, init?: RequestInit) => worker.fetch(new Request('https://x.test' + path, { ...init, headers: { origin: 'https://indev11.github.io', ...(init?.headers ?? {}) } }), env);

describe('the server', () => {
  it('stores a locked copy, refuses a stale write, and deletes on request', async () => {
    const { db } = fakeDb(), env: Env = { DB: db };
    expect((await call(env, `/v1/sync/${ID}`)).status).toBe(404);
    const put = (baseRev: number, blob: string) => call(env, `/v1/sync/${ID}`, { method: 'PUT', body: JSON.stringify({ baseRev, blob }) });
    expect(await (await put(0, 'one')).json()).toEqual({ rev: 1 });
    expect((await put(0, 'two')).status).toBe(409);                  // a second device that has not seen rev 1
    expect(await (await put(1, 'two')).json()).toEqual({ rev: 2 });
    expect(await (await call(env, `/v1/sync/${ID}`)).json()).toEqual({ rev: 2, blob: 'two' });
    await call(env, `/v1/sync/${ID}`, { method: 'DELETE' });
    expect((await call(env, `/v1/sync/${ID}`)).status).toBe(404);
  });
  it('rejects bad ids and answers cross-site requests only for known origins', async () => {
    const env: Env = { DB: fakeDb().db };
    expect((await call(env, '/v1/sync/nope')).status).toBe(404);
    const ok = await call(env, '/v1/health'), bad = await worker.fetch(new Request('https://x.test/v1/health', { headers: { origin: 'https://evil.test' } }), env);
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://indev11.github.io');
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
    for (const origin of ['capacitor://localhost', 'https://localhost']) {          // the iPhone and Android apps
      const r = await worker.fetch(new Request('https://x.test/v1/health', { headers: { origin } }), env);
      expect(r.headers.get('access-control-allow-origin')).toBe(origin);
    }
  });
  it('takes feedback, forwards it to Discord, and limits how many an hour', async () => {
    const { db, feedback } = fakeDb(), sent: string[] = [], env: Env = { DB: db, DISCORD_WEBHOOK_URL: 'https://discord.test/hook' };
    const realFetch = globalThis.fetch; globalThis.fetch = (async (u: string) => { sent.push(String(u)); return new Response('{}'); }) as typeof fetch;
    try {
      const post = (message: string) => call(env, '/v1/feedback', { method: 'POST', headers: { 'cf-connecting-ip': '1.2.3.4' }, body: JSON.stringify({ kind: 'bug', message, version: '1.3.1', platform: 'test' }) });
      expect((await post('hi')).status).toBe(400);                    // too short
      expect((await post('The button does nothing')).status).toBe(200);
      expect(feedback.length).toBe(1); expect(sent).toEqual(['https://discord.test/hook']);
      for (let i = 0; i < 4; i++) await post('another real message');
      expect((await post('one more message')).status).toBe(429);
    } finally { globalThis.fetch = realFetch; }
  });
  it('limits how many new sync copies one connection may create, and refuses an oversized report', async () => {
    const env: Env = { DB: fakeDb().db };
    const make = (n: number) => call(env, `/v1/sync/${n.toString(16).padStart(64, '0')}`, { method: 'PUT', headers: { 'cf-connecting-ip': '5.6.7.8' }, body: JSON.stringify({ baseRev: 0, blob: 'x' }) });
    for (let i = 1; i <= 10; i++) expect((await make(i)).status).toBe(200);
    expect((await make(11)).status).toBe(429);
    expect((await call(env, '/v1/feedback', { method: 'POST', body: 'x'.repeat(20_000) })).status).toBe(413);
  });
  it('forgets the hashed addresses once their hour has passed', async () => {
    const { db, limits } = fakeDb();
    limits.set('old:1', 3);
    await call({ DB: db }, '/v1/feedback', { method: 'POST', body: JSON.stringify({ kind: 'idea', message: 'a new idea here' }) });
    expect(limits.has('old:1')).toBe(false);
  });
});

describe('pairing code', () => {
  it('carries the key, and nothing else is taken for one', () => {
    const k = newKey();
    expect(keyFromPair(pairText(k))).toBe(k);
    expect(keyFromPair('achso:pair:' + k)).toBe(k);                       // shown by 1.6.0
    for (const bad of ['', k, 'https://example.com/#' + k, 'achso:pair:ABC', 'achso://pair/ABC', 'achso://other/' + k, 'achso:pair:' + k + 'AAAA', 'otpauth://totp/x?secret=' + k]) expect(keyFromPair(bad)).toBeNull();
  });
});
