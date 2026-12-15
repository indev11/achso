import { kvGet, kvSet, kvRemove } from './kv';
import { ALIAS, type Deck } from './data';
import { forgetAvatar, pictureOf, usePicture } from './avatar.svelte';
import type { Payload, DayRec, CardRec } from './syncmerge';

export interface Settings {
  lang: string; levels: string[]; count: number | 'all'; shuffle: boolean; filter: string; dir: 'target-en' | 'en-target' | 'mixed';
  auto: boolean; autoEn: boolean; rate: number; deck: Deck; goal: number; mode: 'flip' | 'type';
  bdir: 'target-en' | 'en-target' | 'mixed'; bmode: 'bank' | 'type' | 'reveal'; cmode: 'type' | 'choose';
}
// per card: ok = times got it, no = times missed, last = result of the latest try
// per day: n = cards studied, nw = cards seen for the first time, sec = seconds spent in sessions
export interface Day { n: number; nw?: number; sec?: number }
export interface UnitResult { best: number; passed: boolean; steps?: Record<string, 1> }
export interface Progress { cards: Record<string, CardRec>; stars: Record<string, 1>; log: Record<number, Day>; set: Settings; path: Record<string, UnitResult>; read: Record<string, number> }
export interface Answer { id: string; prev?: CardRec; first: boolean; dir: 'target-en' | 'en-target'; retry?: boolean; req?: number }
export interface Session {
  q: string[]; total: number; first?: number; done: number; got: number; missed: string[]; res: (0 | 1 | undefined)[]; hist: Answer[]; sec: number;
  rev: boolean; dir: 'target-en' | 'en-target'; unit?: string; test?: boolean; write?: boolean; daily?: boolean; step?: 'learn' | 'write';
}
export interface Profile { id: string; name: string; avatar?: string }   // avatar: 'custom' (the picture itself is kept under deutsch.av.<id>)
export type Theme = 'dark' | 'light' | 'system';
// Three places: Today (what to do now), Study (course, review, practice) and Library (words, reader). Settings sits behind the profile.
export type Tab = 'home' | 'study' | 'library' | 'settings';
export type StudySub = 'course' | 'review' | 'practice';
export type LibrarySub = 'words' | 'read';
export type Mode = 'translate' | 'cloze' | 'dictation';
export interface Summary { total: number; got: number; missed: string[]; sec: number; unit?: { id: string; pct: number; passed: boolean } }

const PKEY = 'deutsch.profiles', TKEY = 'deutsch.theme', BKEY = 'deutsch.backup', LEGACY = 'deutsch.v1';   // keys keep their old prefix so nobody loses data
const userKey = (id: string) => `deutsch.u.${id}`, sessKey = (id: string) => `deutsch.s.${id}`;
const def = (): Progress => ({ cards: {}, stars: {}, log: {}, path: {}, read: {}, set: { lang: 'de', levels: ['A1'], count: 20, shuffle: true, filter: 'all', dir: 'mixed', auto: true, autoEn: true, rate: 1, deck: 'w', goal: 20, mode: 'flip', bdir: 'en-target', bmode: 'bank', cmode: 'choose' } });

/** Cards that were merged into another (a word that is also a verb) keep their progress under the new id. */
function moveAliases(cards: Record<string, CardRec>, stars: Record<string, 1>) {
  for (const [from, to] of Object.entries(ALIAS)) {
    const a = cards[from]; if (a) { const b = cards[to]; if (!b || b.ok + b.no < a.ok + a.no) cards[to] = a; delete cards[from]; }
    if (stars[from]) { stars[to] = 1; delete stars[from]; }
  }
}
const normDir = (d: string): Settings['dir'] => (d === 'de-en' ? 'target-en' : d === 'en-de' ? 'en-target' : d) as Settings['dir'];
function loadProgress(id: string): Progress {
  try {
    const s = JSON.parse(kvGet(userKey(id)) ?? (id === 'u1' ? kvGet(LEGACY) : null) ?? 'null');
    if (s?.cards) {
      for (const k in s.cards) if (s.cards[k].ok === undefined) delete s.cards[k];
      const set = { ...def().set, ...s.set }; set.dir = normDir(set.dir); moveAliases(s.cards, s.stars ??= {});
      return { ...def(), ...s, set };
    }
  } catch { /* first run or blocked storage */ }
  return def();
}
function loadSession(id: string): Session | null {
  try { const s = JSON.parse(kvGet(sessKey(id)) ?? 'null'); if (s?.q?.length) { s.dir = normDir(s.dir); s.hist ??= []; s.sec ??= 0; return s; } } catch { /* ignore */ }
  return null;
}
function loadProfiles(): { list: Profile[]; current: string } {
  try { const p = JSON.parse(kvGet(PKEY) ?? 'null'); if (p?.list?.length) return p; } catch { /* first run */ }
  return { list: [{ id: 'u1', name: 'Me' }], current: 'u1' };
}

export const profiles = $state(loadProfiles());
export const S: Progress = $state(loadProgress(profiles.current));
// anyone who already has data on this device has seen the app before: skip the welcome tour for them (runs before the first save below)
const OKEY = 'deutsch.onboarded', TOKEY = 'deutsch.toured';
try { if (kvGet(OKEY) === null && (kvGet(PKEY) || kvGet(LEGACY))) { kvSet(OKEY, '1'); kvSet(TOKEY, '1'); } } catch { /* blocked storage */ }
export const LOOKS = ['bauhaus', 'schwarzwald', 'nordlicht'] as const;
export type Look = typeof LOOKS[number];
export const prefs = $state<{ look: Look; theme: Theme; lastBackup: number; persisted: boolean | null; onboarded: boolean; toured: boolean; zoom: number; motion: 'auto' | 'reduce'; hints: boolean }>({
  look: ((l: string | null) => (LOOKS as readonly string[]).includes(l ?? '') ? l as Look : 'bauhaus')(kvGet('deutsch.look')),
  theme: ((t: string | null) => (t === 'light' || t === 'system' ? t : 'dark'))(kvGet(TKEY)),   // the old OLED and Grey themes are now Dark
  lastBackup: +(kvGet(BKEY) ?? 0), persisted: null, onboarded: kvGet(OKEY) === '1', toured: kvGet(TOKEY) === '1',
  zoom: +(kvGet('deutsch.zoom') ?? 1) || 1, motion: kvGet('deutsch.motion') === 'reduce' ? 'reduce' : 'auto', hints: kvGet('deutsch.hints') !== '0',
});
export function setToured(v: boolean) { prefs.toured = v; try { kvSet(TOKEY, v ? '1' : '0'); } catch { /* ignore */ } }
export function setOnboarded(v: boolean) { prefs.onboarded = v; try { kvSet(OKEY, v ? '1' : '0'); } catch { /* ignore */ } }
export const ui = $state<{ tab: Tab; study: StudySub; library: LibrarySub; mode: Mode; pathLvl?: string; query?: string; sess: Session | null; paused: boolean; sum: Summary | null; blind: boolean }>({
  tab: 'home', study: 'course', library: 'words', mode: 'translate', sess: loadSession(profiles.current), paused: true, sum: null, blind: false,
});

const write = (k: string, v: unknown) => { try { kvSet(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };
$effect.root(() => {
  $effect(() => { write(userKey(profiles.current), $state.snapshot(S)); window.dispatchEvent(new Event('lrq-saved')); });   // the sync code listens
  $effect(() => { write(PKEY, $state.snapshot(profiles)); window.dispatchEvent(new Event('lrq-saved')); });
  $effect(() => {                              // an unfinished session survives reloads
    const k = sessKey(profiles.current), s = ui.sess;
    try { if (s) kvSet(k, JSON.stringify($state.snapshot(s))); else kvRemove(k); } catch { /* ignore */ }
  });
  $effect(() => {
    try { kvSet(TKEY, prefs.theme); localStorage.setItem(TKEY, prefs.theme); } catch { /* ignore */ }   // index.html reads localStorage before the app starts
    document.documentElement.dataset.theme = prefs.theme;
    try { kvSet('deutsch.look', prefs.look); localStorage.setItem('deutsch.look', prefs.look); } catch { /* ignore */ }
    document.documentElement.dataset.look = prefs.look;
  });
  $effect(() => {                              // text size, motion and shortcut hints
    try { kvSet('deutsch.zoom', String(prefs.zoom)); kvSet('deutsch.motion', prefs.motion); kvSet('deutsch.hints', prefs.hints ? '1' : '0'); } catch { /* ignore */ }
    const d = document.documentElement; d.style.setProperty('--zoom', String(prefs.zoom)); d.dataset.motion = prefs.motion; d.dataset.hints = prefs.hints ? 'on' : 'off';
  });
});

/** Ask the browser not to evict our data (Safari and Chrome may clear storage of sites you rarely open). */
export async function protectStorage() {
  try { prefs.persisted = (await navigator.storage?.persist?.()) ?? false; } catch { prefs.persisted = false; }
}

// write the active user's data now, so switching users in the same tick can't lose it
const persistNow = () => { write(userKey(profiles.current), $state.snapshot(S)); if (ui.sess) write(sessKey(profiles.current), $state.snapshot(ui.sess)); };

export function replaceProgress(p: Progress) { const n = { ...def(), ...p, set: { ...def().set, ...p.set } }; n.set.dir = normDir(n.set.dir); S.cards = n.cards; S.stars = n.stars ?? {}; S.log = n.log; S.set = n.set; S.path = n.path ?? {}; S.read = n.read ?? {}; }
/** What sync carries besides progress, as flat fields: the learner's name, picture and each study setting. */
export function profileFields(): Record<string, unknown> {
  const p = currentProfile(), set = $state.snapshot(S.set) as Settings;
  return { name: p.name, pic: pictureOf(p), ...Object.fromEntries(Object.entries(set).map(([k, v]) => [`set.${k}`, v])) };
}
export function applyProfileFields(f: Record<string, unknown>) {
  const p = currentProfile(), now = profileFields(), usual: Record<string, unknown> = { ...def().set };
  for (const [k, v] of Object.entries(f)) {
    if (JSON.stringify(v) === JSON.stringify(now[k])) continue;
    if (k === 'name' && typeof v === 'string') renameProfile(p.id, v);
    else if (k === 'pic' && typeof v === 'string') usePicture(p, v);
    else if (k.startsWith('set.')) {                      // only settings this version knows, of the kind it expects
      const s = k.slice(4), was = usual[s];
      const fits = s === 'count' ? typeof v === 'number' || v === 'all' : Array.isArray(was) ? Array.isArray(v) : typeof v === typeof was;
      if (s in usual && fits) (S.set as unknown as Record<string, unknown>)[s] = v;
    }
  }
}
/** The progress sync carries for one learner (device settings such as theme and text size stay on each device). */
export function progressPayload(): Payload {
  const x = $state.snapshot(S) as Progress;
  return { v: 1, cards: x.cards, stars: x.stars, log: x.log as Record<string, DayRec>, path: x.path, read: x.read as Record<string, number> };
}
export function applyPayload(p: Payload) { moveAliases(p.cards, p.stars); S.cards = p.cards; S.stars = p.stars; S.log = p.log as Progress['log']; S.path = p.path; S.read = p.read as Progress['read']; }
export const resetProgress = () => { replaceProgress(def()); ui.sess = null; ui.sum = null; };

export const currentProfile = () => profiles.list.find(p => p.id === profiles.current) ?? profiles.list[0];
function enter(id: string) { profiles.current = id; replaceProgress(loadProgress(id)); ui.sess = loadSession(id); ui.paused = true; ui.sum = null; }
export function switchProfile(id: string) { if (id !== profiles.current) { persistNow(); enter(id); } }
export function addProfile(name: string) {
  persistNow();
  const id = 'u' + Date.now().toString(36);
  profiles.list.push({ id, name: name.trim().slice(0, 24) || 'Learner' });
  profiles.current = id; replaceProgress(def()); ui.sess = null; ui.paused = true; ui.sum = null;
}
export function renameProfile(id: string, name: string) { const p = profiles.list.find(x => x.id === id); if (p) p.name = name.trim().slice(0, 24) || p.name; }
export function deleteProfile(id: string) {
  if (profiles.list.length < 2) return;
  const i = profiles.list.findIndex(p => p.id === id); if (i < 0) return;
  profiles.list.splice(i, 1); forgetAvatar(id);
  try { kvRemove(userKey(id)); kvRemove(sessKey(id)); } catch { /* ignore */ }
  if (profiles.current === id) switchProfile(profiles.list[0].id);
}

// ---- backups: one file with every user, or a single user's file from an older export ----
export function exportAll(): string {
  persistNow();
  const data: Record<string, Progress> = {};
  for (const p of profiles.list) data[p.id] = p.id === profiles.current ? $state.snapshot(S) as Progress : loadProgress(p.id);
  prefs.lastBackup = Date.now(); try { kvSet(BKEY, String(prefs.lastBackup)); } catch { /* ignore */ }
  return JSON.stringify({ app: 'lrq', version: 2, exportedAt: new Date().toISOString(), profiles: $state.snapshot(profiles), data });
}
/** Returns what was restored, or throws if the file is not a backup. */
export function importBackup(text: string): 'all' | 'user' {
  const j = JSON.parse(text);
  if (j?.version === 2 && j.profiles?.list?.length && j.data) {
    for (const p of j.profiles.list) write(userKey(p.id), j.data[p.id] ?? def());
    profiles.list = j.profiles.list; enter(j.profiles.list.some((p: Profile) => p.id === j.profiles.current) ? j.profiles.current : j.profiles.list[0].id);
    return 'all';
  }
  if (j?.cards) { replaceProgress(j); return 'user'; }
  throw new Error('not a backup');
}
export function noteBackup() { prefs.lastBackup = Date.now(); try { kvSet(BKEY, String(prefs.lastBackup)); } catch { /* ignore */ } }
