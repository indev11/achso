// every data file is plain text: src/data/<kind>-<level>.txt (slang.txt has no level)
const RAW = import.meta.glob('../data/*.txt', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export type Deck = 'w' | 'v' | 'p' | 'c' | 's';
export interface Card { id: string; deck: Deck; lvl: string; say: string; en: string; pl: string; note: string; forms: string[] }
export const LV = ['A1', 'A2', 'B1', 'B2', 'C1'];
export const DECKS: [Deck, string][] = [['w', 'Words'], ['v', 'Verbs'], ['p', 'Phrases'], ['c', 'Slang'], ['s', 'Sentences']];

// FNV-1a 32-bit. Must match tools/gen_audio.py (audio file names).
export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(s)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
// Text actually spoken. Must match clean_de() / clean_en() in tools/gen_audio.py.
export const cleanDe = (s: string) => s.replace(/\s*\.{3}\s*/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.?!])/g, '$1').trim();
export const spokenDe = (c: Card) => cleanDe(c.say);
// a verb is spoken as three separate clips: infinitive, Präteritum, Perfekt
export const spokenForms = (c: Card): string[] => c.deck === 'v' ? [c.say, c.forms[0], c.forms[1]].map(cleanDe) : [spokenDe(c)];
export const spokenEn = (s: string) => s.replace(/;/g, ',').replace(/\s+/g, ' ').trim();

export const CARDS: Card[] = [];
const SEEN = new Set<string>();
function parse(txt: string, deck: Deck, lvl: string) {
  for (const ln of txt.trim().split('\n')) {
    const [de, en, x, y] = ln.split('|');
    if (!en) continue;
    const parts = deck === 'w' ? de.split(',') : [de];
    const say = parts[0].trim(), id = deck + hash(say);
    if (SEEN.has(id)) continue;              // same word at a later level: keep the earlier (more frequent) one
    SEEN.add(id);
    CARDS.push({ id, deck, lvl, say, en: en.trim(), pl: parts.slice(1).join(',').trim(), note: deck === 'v' ? '' : (x ?? '').trim(), forms: deck === 'v' ? [(x ?? '').trim(), (y ?? '').trim()] : [] });
  }
}
const file = (name: string) => RAW[`../data/${name}.txt`];
const load = (kind: string, deck: Deck) => LV.forEach(l => { const t = file(`${kind}-${l.toLowerCase()}`); if (t) parse(t, deck, l); });
load('words', 'w'); load('adverbs', 'w'); load('verbs', 'v'); load('phrases', 'p');
parse(file('slang'), 'c', 'All');
load('sentences', 's');

export const BY: Record<string, Card> = Object.fromEntries(CARDS.map(c => [c.id, c]));

// A word that is also a verb used to be listed twice, as a word card and as a verb card. The word card is gone; old progress moves to the verb card.
export const ALIAS: Record<string, string> = {};
for (const c of CARDS) if (c.deck === 'v') ALIAS['w' + hash(c.say)] = c.id;

// Words with the same English meaning: typing any of them is right.
const SAME = new Map<string, string[]>();
for (const c of CARDS) if (c.deck === 'w' || c.deck === 'v') { const k = c.deck + c.en.toLowerCase(); SAME.set(k, [...(SAME.get(k) ?? []), c.say]); }
export const synonymsOf = (c: Card) => (SAME.get(c.deck + c.en.toLowerCase()) ?? []).filter(s => s !== c.say);

/** What to show about a noun's plural: its ending, "No plural", or "Always plural" (marked ~ in the data). */
export const pluralOf = (c: Card): { head: string; end: string } | null =>
  c.pl === '~' ? { head: 'Always plural', end: '' } : c.pl ? { head: 'Plural', end: c.pl } : c.deck === 'w' && /^(der|die|das) /.test(c.say) ? { head: 'No plural', end: '' } : null;
