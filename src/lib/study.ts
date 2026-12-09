import { CARDS, BY, LV, type Card } from './data';
import { S, ui, type Answer } from './store.svelte';
import { PASS, UNITS } from './syllabus';
import { dueOf, grade, isKnown } from './srs';
import { speakFront, playAnswer } from './audio';

export const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5); };
export const status = (c: Card): 'New' | 'Learning' | 'Known' => { const s = S.cards[c.id]; return !s ? 'New' : isKnown(s) ? 'Known' : 'Learning'; };
export const FILTERS: [string, string][] = [['all', 'All cards'], ['todo', 'Not known yet'], ['new', 'Never studied'], ['missed', 'Missed last time'], ['starred', 'Starred']];

// slang has no levels, so the level choice doesn't apply to it
export const basePool = (): Card[] => CARDS.filter(c => c.deck === S.set.deck && (c.deck === 'c' || S.set.levels.includes(c.lvl)));
export const isMissed = (c: Card) => !!S.cards[c.id] && !S.cards[c.id].last;
export const isStarred = (c: Card) => !!S.stars[c.id];
export const toggleStar = (c: Card) => { if (S.stars[c.id]) delete S.stars[c.id]; else S.stars[c.id] = 1; };
export function pool(): Card[] {
  const f = S.set.filter;
  return basePool().filter(c => f === 'all' || (f === 'todo' && status(c) !== 'Known') || (f === 'new' && status(c) === 'New') || (f === 'missed' && isMissed(c)) || (f === 'starred' && isStarred(c)));
}
export function shuf<T>(a: T[]): T[] { for (let i = a.length; i > 1;) { const j = Math.random() * i-- | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function selection(): Card[] {      // shuffle on: random N from the pool; off: first N in frequency order
  const p = pool(); if (S.set.shuffle) shuf(p);
  return S.set.count === 'all' ? p : p.slice(0, S.set.count);
}
export const nSel = () => { const n = pool().length; return S.set.count === 'all' ? n : Math.min(S.set.count, n); };

// ---- today's session: what is due first, then a few new cards from the next unit of the course ----
export const NEW_PER_DAY = 10, MAX_DUE = 40;
/** Cards you have met whose day has come, most overdue first. */
export function dueCards(): Card[] {
  const t = today();
  return CARDS.filter(c => S.cards[c.id] && dueOf(c.id, S.cards[c.id], t) <= t).sort((a, b) => dueOf(a.id, S.cards[a.id], t) - dueOf(b.id, S.cards[b.id], t));
}
/** New cards still allowed today. Nothing new while a backlog of 30 or more waits. */
export function newCards(): Card[] {
  const left = NEW_PER_DAY - (S.log[today()]?.nw ?? 0);
  if (left <= 0 || dueCards().length >= 30) return [];
  return moreNew().slice(0, left);
}
export const todaysSession = () => [...dueCards().slice(0, MAX_DUE), ...newCards()];
/** Ten more new cards when today's are done: the same pick, without the daily limit. */
export function moreNew(): Card[] {
  const unit = UNITS.find(u => !S.path[u.id]?.passed && u.ids.some(id => !S.cards[id]));
  return (unit ? unit.ids.filter(id => !S.cards[id]).map(id => BY[id]) : basePool().filter(c => !S.cards[c.id])).slice(0, NEW_PER_DAY);
}

export function streak(): number {
  let t = today(), n = 0;
  if (!S.log[t]?.n) t--;
  while (S.log[t]?.n) { n++; t--; }
  return n;
}

export const cur = () => BY[ui.sess!.q[0]];
export function startSession(ids?: string[], opts: { unit?: string; test?: boolean; write?: boolean; daily?: boolean; step?: 'learn' | 'write' } = {}) {
  const q = ids ?? selection().map(c => c.id);
  if (!q.length) return;
  ui.sum = null; ui.paused = false;
  ui.sess = { q: [...q], total: q.length, first: q.length, done: 0, got: 0, missed: [], res: q.map(() => undefined), hist: [], sec: 0, rev: false, dir: 'target-en', ...opts };
  showCard();
}
export function showCard() {
  const s = ui.sess!, c = cur();
  s.rev = false;
  s.dir = s.write ? 'en-target' : S.set.dir === 'mixed' || s.test ? (Math.random() < .5 ? 'target-en' : 'en-target') : S.set.dir;
  if (S.set.auto && s.dir === 'target-en') speakFront(c);
}
export function flip() {
  const s = ui.sess!; s.rev = true;
  if (S.set.auto) playAnswer(cur(), s.dir === 'target-en');
}
export function mark(ok: boolean) {        // you decide: got it / missed
  const s = ui.sess!, c = cur(), first = !S.cards[c.id], prev = S.cards[c.id] ? { ...S.cards[c.id] } : undefined;
  const st = S.cards[c.id] ??= { ok: 0, no: 0, last: 0 };
  const retry = s.missed.includes(c.id);                   // a card you missed earlier in this session, shown again
  if (ok) st.ok++; else st.no++;
  if (!retry) { if (ok) s.got++; else s.missed.push(c.id); }
  st.last = ok ? 1 : 0;
  grade(st, ok, today());
  const day = S.log[today()] ??= { n: 0 };
  day.n++; if (first) day.nw = (day.nw ?? 0) + 1;
  const a: Answer = { id: c.id, prev, first, dir: s.dir, retry };
  s.res[s.done] = ok ? 1 : 0; s.q.shift(); s.done++;
  if (!ok && !s.test) { a.req = Math.min(3, s.q.length); s.q.splice(a.req, 0, c.id); s.total++; s.res.push(undefined); }   // a missed card comes back a few cards later
  s.hist.push(a);
  if (!s.q.length) {
    const sum: NonNullable<typeof ui.sum> = { total: s.first ?? s.total, got: s.got, missed: s.missed, sec: s.sec };
    if (s.unit && s.test) {                                  // a unit test: 80% or more passes the unit
      const pct = Math.round(100 * s.got / (s.first ?? s.total)), prev = S.path[s.unit], passed = pct >= PASS;
      S.path[s.unit] = { best: Math.max(pct, prev?.best ?? 0), passed: passed || !!prev?.passed };
      sum.unit = { id: s.unit, pct, passed };
    } else if (s.unit && s.step) {                           // finishing a lesson step ticks it on the course path
      const r = S.path[s.unit] ??= { best: 0, passed: false }; (r.steps ??= {})[s.step] = 1;
    }
    ui.sum = sum; ui.sess = null;
  } else showCard();
}
/** Record one answer given outside a flip session (the Blind tab): same stats, streak and activity as a flip card. */
export function recordResult(id: string, ok: boolean) {
  const first = !S.cards[id], st = S.cards[id] ??= { ok: 0, no: 0, last: 0 };
  if (ok) st.ok++; else st.no++;
  st.last = ok ? 1 : 0;
  grade(st, ok, today());
  const day = S.log[today()] ??= { n: 0 };
  day.n++; if (first) day.nw = (day.nw ?? 0) + 1;
}
/** Take back the last answer (a mis-tap) and show that card again. */
export function undo() {
  const s = ui.sess; if (!s || !s.hist.length) return;
  const a = s.hist.pop()!, day = S.log[today()];
  if (a.prev) S.cards[a.id] = a.prev; else delete S.cards[a.id];
  if (day) { day.n = Math.max(0, day.n - 1); if (a.first && day.nw) day.nw--; }
  s.done--;
  if (a.req !== undefined) { s.q.splice(a.req, 1); s.total--; s.res.pop(); }
  if (!a.retry) { if (s.res[s.done] === 1) s.got--; else s.missed.pop(); }
  s.res[s.done] = undefined; s.q.unshift(a.id); s.rev = false; s.dir = a.dir;   // same card, same direction
}
export const pause = () => { ui.paused = true; };
export const resume = () => { if (ui.sess) ui.paused = false; };
export const discard = () => { ui.sess = null; ui.paused = true; };

// ---- level dropdown: one level, or a range from A1 up to a level ----
export const LEVEL_OPTIONS: [string, string][] = [
  ...LV.map(l => [l, l] as [string, string]),
  ...LV.slice(1).map(l => [`A1-${l}`, `A1 to ${l}`] as [string, string]),
];
export function levelValue(): string {
  const ls = S.set.levels; if (ls.length === 1) return ls[0];
  const idx = ls.map(l => LV.indexOf(l)).filter(i => i >= 0).sort((a, b) => a - b);
  return idx.length ? `${LV[idx[0]]}-${LV[idx[idx.length - 1]]}` : 'A1';
}
export function setLevel(v: string) {
  const [a, b] = v.split('-'); const from = LV.indexOf(a), to = b ? LV.indexOf(b) : from;
  S.set.levels = LV.slice(from, to + 1);
}

// ---- time spent: counts seconds while a session is on screen, the tab is visible and you touched something in the last minute ----
let lastTouch = Date.now();
export function startTimeTracking() {
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => { lastTouch = Date.now(); }, { passive: true });
  setInterval(() => {
    const studying = !!ui.sess && !ui.paused;
    if (!(studying || ui.blind) || document.visibilityState !== 'visible' || Date.now() - lastTouch > 60_000) return;
    const d = S.log[today()] ??= { n: 0 }; d.sec = (d.sec ?? 0) + 1; if (studying) ui.sess!.sec++;
  }, 1000);
}
