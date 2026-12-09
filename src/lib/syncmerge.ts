// Merging two copies of one learner. Progress only goes up (counts, passed units, pages read, stars), so "take the larger"
// is safe: the result is the same whichever device merges first, and nothing is lost.
// Name, picture and study settings can change either way, so for each of those the newest change wins.
export interface CardRec { ok: number; no: number; last: 0 | 1; due?: number; ivl?: number }
export interface DayRec { n: number; nw?: number; sec?: number }
export interface UnitRec { best: number; passed: boolean; steps?: Record<string, 1> }
export interface Stamped { v: unknown; at: number }                     // at: when it was changed, 0 if never changed since sync began
export interface Payload {
  v: 1;
  cards: Record<string, CardRec>; stars: Record<string, 1>; log: Record<string, DayRec>;
  path: Record<string, UnitRec>; read: Record<string, number>;
  me?: Record<string, Stamped>;
}
export const emptyPayload = (): Payload => ({ v: 1, cards: {}, stars: {}, log: {}, path: {}, read: {} });
const max = (a?: number, b?: number) => Math.max(a ?? 0, b ?? 0);

export function mergePayload(a: Payload, b: Payload): Payload {
  const out = emptyPayload();
  for (const id of new Set([...Object.keys(a.cards), ...Object.keys(b.cards)])) {
    const x = a.cards[id], y = b.cards[id];
    if (!x || !y) { out.cards[id] = { ...(x ?? y) }; continue; }
    // the side that has tried it more (then the one due later) knows the latest result and the schedule
    const lead = y.ok + y.no > x.ok + x.no || (y.ok + y.no === x.ok + x.no && (y.due ?? 0) > (x.due ?? 0)) ? y : x, other = lead === x ? y : x;
    const sched = lead.ivl !== undefined ? lead : other;
    out.cards[id] = { ok: max(x.ok, y.ok), no: max(x.no, y.no), last: lead.last, ...(sched.ivl !== undefined ? { ivl: sched.ivl, due: sched.due } : {}) };
  }
  out.stars = { ...a.stars, ...b.stars };
  for (const d of new Set([...Object.keys(a.log), ...Object.keys(b.log)])) {
    const x = a.log[d], y = b.log[d];
    const r: DayRec = { n: max(x?.n, y?.n) };
    if (x?.nw !== undefined || y?.nw !== undefined) r.nw = max(x?.nw, y?.nw);
    if (x?.sec !== undefined || y?.sec !== undefined) r.sec = max(x?.sec, y?.sec);
    out.log[d] = r;
  }
  for (const u of new Set([...Object.keys(a.path), ...Object.keys(b.path)])) {
    const x = a.path[u], y = b.path[u];
    const steps = { ...(x?.steps ?? {}), ...(y?.steps ?? {}) };
    out.path[u] = { best: max(x?.best, y?.best), passed: !!(x?.passed || y?.passed), ...(Object.keys(steps).length ? { steps } : {}) };
  }
  for (const k of new Set([...Object.keys(a.read), ...Object.keys(b.read)])) out.read[k] = max(a.read[k], b.read[k]);
  if (a.me || b.me) {
    out.me = { ...a.me };
    for (const [k, theirs] of Object.entries(b.me ?? {})) if (!out.me[k] || theirs.at >= out.me[k].at) out.me[k] = theirs;   // b is the online copy
  }
  return out;
}
export const sameData = (a: Payload, b: Payload) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, x]) => [k, sortKeys(x)]));
  return v;
}
