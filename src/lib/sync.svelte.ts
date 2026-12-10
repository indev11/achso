import { kvGet, kvSet, kvRemove } from './kv';
import { SYNC_URL } from './config';
import { isDesktop } from './kv';
import { profiles, progressPayload, applyPayload, profileFields, applyProfileFields, currentProfile } from './store.svelte';
import { mergePayload, sameData, emptyPayload, type Payload, type Stamped } from './syncmerge';
import { newKey, prettyKey, validKey, deriveKeys, seal, open, keyFromPair } from './synccrypto';

// Optional sync between your devices. Your profile and progress are locked on the device with a key only you have, and only the locked copy goes to the server.
const KEY = 'deutsch.sync';
type Marks = Record<string, { h: string; at: number }>;             // per profile field: a fingerprint of its value, and when it changed
interface Saved { key: string; profile: string; last?: number; marks?: Marks }
function load(): Saved | null { try { const s = JSON.parse(kvGet(KEY) ?? 'null'); return s?.key ? s : null; } catch { return null; } }
const saved = load();

export const available = !!SYNC_URL;
/** Phones and phone browsers can read a pairing code with the camera; the computer shows one. */
export const canScan = !!SYNC_URL && !isDesktop && !!globalThis.navigator?.mediaDevices?.getUserMedia;
export const sync = $state({ key: saved?.key ?? '', profile: saved?.profile ?? '', last: saved?.last ?? 0, busy: false, msg: '', err: '' });
let marks: Marks = saved?.marks ?? {};
const persist = () => { try { kvSet(KEY, JSON.stringify({ key: sync.key, profile: sync.profile, last: sync.last, marks })); } catch { /* ignore */ } };
export const syncOn = () => !!sync.key;

async function call(path: string, init?: RequestInit) {
  const r = await fetch(SYNC_URL + path, init);
  return r;
}

/** A short fingerprint, so a picture is not stored a second time just to notice that it changed. */
function print(v: unknown): string {
  const s = JSON.stringify(v) ?? '';
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return `${s.length}.${h >>> 0}`;
}
/** The profile fields with the time each last changed here. A field never seen before gets 0, so a device that joins takes what is already online. */
function noteChanges(): Record<string, Stamped> {
  const out: Record<string, Stamped> = {};
  let dirty = false;
  for (const [k, v] of Object.entries(profileFields())) {
    const h = print(v), m = marks[k];
    if (!m || m.h !== h) { marks[k] = { h, at: m ? Date.now() : 0 }; dirty = true; }
    out[k] = { v, at: marks[k].at };
  }
  if (dirty) persist();
  return out;
}
const mine = () => currentProfile().id === sync.profile;
const digest = () => JSON.stringify([progressPayload(), profileFields()]);

let lastDigest = '';
/** Pull, merge, apply and push until the server and this device agree. */
export async function syncNow(): Promise<boolean> {
  if (!SYNC_URL || !sync.key || sync.busy) return false;
  if (currentProfile().id !== sync.profile) { sync.msg = ''; sync.err = `Sync follows ${profiles.list.find(p => p.id === sync.profile)?.name ?? 'another user'}. Switch to that user to sync.`; return false; }
  sync.busy = true; sync.err = '';
  try {
    const { id, aes } = await deriveKeys(sync.key);
    for (let attempt = 0; attempt < 4; attempt++) {
      const r = await call(`/v1/sync/${id}`);
      let remote = emptyPayload(), rev = 0;
      if (r.ok) { const j = await r.json() as { rev: number; blob: string }; rev = j.rev; remote = await open<Payload>(j.blob, aes); }
      else if (r.status !== 404) throw new Error('server');
      if (!mine()) throw new Error('switched');                                              // another user was picked meanwhile: touch nothing
      const local = { ...progressPayload(), me: noteChanges() }, merged = mergePayload(local, remote);
      if (!sameData(merged, local)) {
        applyPayload(merged);
        const fields = Object.entries(merged.me ?? {});
        applyProfileFields(Object.fromEntries(fields.map(([k, f]) => [k, f.v])));
        for (const [k, f] of fields) marks[k] = { h: print(f.v), at: f.at };                  // taken from online: not a change made here
      }
      if (r.ok && sameData(merged, remote)) break;                                            // the server already has everything
      const put = await call(`/v1/sync/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ baseRev: rev, blob: await seal(merged, aes) }) });
      if (put.ok) break;
      if (put.status !== 409 || attempt === 3) throw new Error('server');                    // 409: another device wrote in between, go round again (four tries)
    }
    lastDigest = digest();
    sync.last = Date.now(); sync.msg = 'Synced.'; persist();
    return true;
  } catch (e) {
    sync.err = e instanceof TypeError ? 'Could not reach the sync server. Your progress is safe on this device and will sync later.' : 'Sync failed. Your progress is safe on this device.';
    return false;
  } finally { sync.busy = false; }
}

/** Turn sync on for the current user with a new key, and upload. */
export async function startSync(): Promise<void> {
  sync.key = newKey(); sync.profile = currentProfile().id; marks = {}; persist();
  await syncNow();
}
/** Join with a key from another device. */
export async function joinSync(input: string): Promise<boolean> {
  if (!validKey(input)) { sync.err = 'That is not a sync key. It has 26 letters and digits, like ABCDE-FGHIJ-KLMNO-PQRST-UVWXYZ.'; return false; }
  sync.key = prettyKey(input); sync.profile = currentProfile().id; marks = {}; persist();
  const ok = await syncNow();
  if (!ok && !syncOn()) return false;
  return ok;
}
/** A pairing link opened from outside the app. Any app or web page can send one, so nothing happens without a yes. */
export async function pairFromLink(url: string): Promise<boolean> {
  const key = keyFromPair(url);
  if (!SYNC_URL || !key || key === sync.key) return false;
  const ask = sync.key ? 'This phone already syncs. Switch to the code you just opened?' : 'Pair this phone with your other device?';
  if (!confirm(`${ask}\n\nOnly say yes if you scanned it from your own computer: whoever made the code can see and change your progress.`)) return false;
  const ok = await joinSync(key);
  alert(ok ? 'Paired. Your progress now syncs with your other device.' : sync.err || 'Paired. It will sync in a moment.');
  return ok;
}
/** Stop syncing on this device. The copy on the server stays, so other devices keep working. */
export function stopSync() { marks = {}; sync.key = ''; sync.profile = ''; sync.last = 0; sync.msg = ''; sync.err = ''; try { kvRemove(KEY); } catch { /* ignore */ } }
/** Delete the copy on the server too (this device keeps its progress). */
export async function deleteCloud(): Promise<void> {
  if (!SYNC_URL || !sync.key) return;
  try { const { id } = await deriveKeys(sync.key); await call(`/v1/sync/${id}`, { method: 'DELETE' }); } catch { /* ignore */ }
  stopSync(); sync.msg = 'The online copy was deleted.';
}

// automatic sync: when the app opens, when you come back to it, and a few seconds after you study or change your profile
let timer: ReturnType<typeof setTimeout> | undefined;
export function startAutoSync() {
  if (!SYNC_URL) return;
  const later = () => {
    queueMicrotask(() => { if (syncOn() && mine()) noteChanges(); });                 // stamp the change now, even if the upload has to wait
    clearTimeout(timer); timer = setTimeout(() => { if (syncOn() && digest() !== lastDigest) syncNow(); }, 8000);
  };
  window.addEventListener('lrq-saved', later);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && syncOn()) syncNow(); });
  window.addEventListener('online', () => { if (syncOn()) syncNow(); });
  if (syncOn()) syncNow();
}
