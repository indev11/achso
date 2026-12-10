// The sync key never leaves the device. It is turned into two things: an id (to find the copy on the server) and an AES key (to lock it).
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** 130 random bits as 26 letters and digits, written in groups: ABCDE-FGHIJ-KLMNO-PQRST-UVWXYZ */
export function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(26));
  const raw = Array.from(bytes, b => B32[b % 32]).join('');
  return prettyKey(raw);
}
export const cleanKey = (s: string) => s.toUpperCase().replace(/[^A-Z2-7]/g, '');
export const validKey = (s: string) => cleanKey(s).length === 26;
export const prettyKey = (s: string) => { const k = cleanKey(s); return [k.slice(0, 5), k.slice(5, 10), k.slice(10, 15), k.slice(15, 20), k.slice(20)].filter(Boolean).join('-'); };

/** What the pairing QR code holds: a link, so the phone's camera can open the app. Anything else is not a key. 1.6.0 wrote "achso:pair:". */
export const pairText = (k: string) => `achso://pair/${prettyKey(k)}`;
export const keyFromPair = (t: string) => { const m = /^achso:(?:\/\/pair\/|pair:)([A-Z2-7-]{26,34})$/.exec(t.trim()); return m && cleanKey(m[1]).length === 26 ? prettyKey(m[1]) : null; };

const enc = new TextEncoder(), dec = new TextDecoder();
const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const hex = (u: Uint8Array) => Array.from(u, b => b.toString(16).padStart(2, '0')).join('');
const b64 = (u: Uint8Array) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export async function deriveKeys(key: string): Promise<{ id: string; aes: CryptoKey }> {
  const k = cleanKey(key);
  const id = hex(await sha('lrq-sync-id:' + k)), raw = await sha('lrq-sync-enc:' + k);
  return { id, aes: await crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
export async function seal(data: unknown, aes: CryptoKey): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, enc.encode(JSON.stringify(data))));
  const out = new Uint8Array(iv.length + ct.length); out.set(iv); out.set(ct, iv.length);
  return b64(out);
}
export async function open<T>(blob: string, aes: CryptoKey): Promise<T> {
  const u = unb64(blob);
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, aes, u.slice(12))));
}
