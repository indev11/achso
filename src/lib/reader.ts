import { unzipSync, strFromU8 } from 'fflate';
import { CARDS, LV, type Card } from './data';

// ---- books: paragraphs of sentences; every sentence has the original text and, if known, a translation ----
export interface Sent { de: string; en?: string }
export interface Book { id: string; title: string; level: string; group: string; source: 'story' | 'upload'; paras: Sent[][]; twin: boolean; added?: number }

const STORIES = import.meta.glob('../data/stories/*.txt', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
/** Bundled starter stories: "# id | title | level | group", then "German || English" lines, a blank line starts a new paragraph. */
export const STARTERS: Book[] = Object.values(STORIES).map(txt => {
  const [head, ...lines] = txt.trim().split('\n');
  const [id, title, level, group] = head.replace(/^#\s*/, '').split('|').map(x => x.trim());
  const paras: Sent[][] = [[]];
  for (const ln of lines) {
    if (!ln.trim()) { if (paras[paras.length - 1].length) paras.push([]); continue; }
    const [de, en] = ln.split('||').map(x => x.trim());
    paras[paras.length - 1].push({ de, en });
  }
  return { id, title, level, group, source: 'story' as const, paras: paras.filter(p => p.length), twin: true };
}).sort((a, b) => a.group.localeCompare(b.group) || a.level.localeCompare(b.level));

// ---- importing your own text ----
export const splitSentences = (p: string): string[] =>
  p.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…]["“”»«']?)\s+(?=["„“»«']?[A-ZÄÖÜ0-9])/u).map(s => s.trim()).filter(Boolean);
export const splitParas = (t: string): string[] => t.replace(/\r/g, '').split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);

/** Pair an original with its translation. Same number of paragraphs: pair them, and pair sentences when those line up too. */
export function twin(orig: string, trans: string): Sent[][] {
  const A = splitParas(orig), B = splitParas(trans);
  if (!B.length) return A.map(p => splitSentences(p).map(de => ({ de })));
  if (A.length !== B.length) return A.map(p => splitSentences(p).map(de => ({ de })));   // cannot be paired reliably
  return A.map((p, i) => {
    const sa = splitSentences(p), sb = splitSentences(B[i]);
    return sa.length === sb.length ? sa.map((de, k) => ({ de, en: sb[k] })) : [{ de: p, en: B[i] }];
  });
}

// Parts of a book that are not the story. Used when "only the main text" is on.
const META_FILE = /(^|\/)(cover|title(page)?|copyright|colophon|imprint|impressum|toc|nav|contents|inhalt(sverzeichnis)?|dedication|widmung|acknowledg\w*|danksagung|preface|vorwort|foreword|einleitung|einf(ü|u)hrung|introduction|about\w*|author|autor|nachwort|afterword|anhang|appendix|glossar\w*|index|register|notes|endnotes|bibliograph\w*|licen[cs]e|gutenberg|leseprobe|advert\w*)[^/]*$/i;
const META_TYPE = /(frontmatter|backmatter|cover|titlepage|toc|copyright-page|colophon|dedication|acknowledgments|foreword|preface|introduction|bibliography|index|glossary|afterword|appendix|endnotes)/i;
const FRONT = /^(vorwort|einleitung|einf(ü|u)hrung|geleitwort|vorbemerkung|inhalt|inhaltsverzeichnis|inhalts(ü|u)bersicht|widmung|danksagung|preface|foreword|introduction|contents|table of contents|dedication|acknowledg(e)?ments?|about this (book|edition)|(ü|u)ber dieses buch|zu diesem buch)\b/i;
const BACK = /^(nachwort|anhang|(ü|u)ber den autor|(ü|u)ber die autorin|zum autor|zur autorin|biografie|biographie|about the author|glossar|anmerkungen?|fu(ß|ss)noten|quellen(verzeichnis)?|literaturverzeichnis|bibliografie|bibliography|register|index|impressum|colophon|appendix|weitere b(ü|u)cher|leseprobe|endnotes|afterword)\b/i;
const LEGAL = /(©|\(c\)\s*\d|copyright|isbn|alle rechte|all rights reserved|verlag|printed in|gedruckt|druck:|\d+\. auflage|lektorat|umschlag|cover design|herstellung|publisher|published by|erschienen (im|bei)|project gutenberg|gutenberg|e-?book|www\.|https?:\/\/|lizenz|licen[cs]e|urheberrecht|produced by|transcribed|distributed proofreading|e-text)/i;

const isHeading = (p: string) => p.length <= 60 && !/[.!?…]["“”»«']?$/.test(p);
const isProse = (p: string) => p.length >= 100 && p.split(' ').length >= 15 && /[.!?…]/.test(p);

/** Keeps the story and drops the rest: licence and copyright pages, contents, dedication, preface or introduction, afterword, notes, about the author.
 *  Works on plain text (blank line between paragraphs). If it would throw away most of the book, it returns the text as it was. */
export function mainContent(text: string): { text: string; skipped: number } {
  const g = text.match(/\*\*\*\s*START OF[^\n]*\n([\s\S]*?)\*\*\*\s*END OF/i);       // Project Gutenberg wraps the book in markers
  const all = splitParas(g ? g[1] : text), n = all.length;
  let i = 0;
  while (i < n) {                                              // front matter: stop at the first real story paragraph
    const p = all[i];
    if (isProse(p) && !LEGAL.test(p)) break;
    if (FRONT.test(p) && isHeading(p)) { i++; while (i < n && !(isHeading(all[i]) && !FRONT.test(all[i]) && !isSub(all, i))) i++; continue; }
    i++;
  }
  // keep a chapter heading that sits right before the first story paragraph
  if (i > 0 && isHeading(all[i - 1]) && !FRONT.test(all[i - 1]) && !LEGAL.test(all[i - 1])) i--;
  let end = n;
  for (let k = Math.floor(n * 0.5); k < n; k++) if (isHeading(all[k]) && BACK.test(all[k])) { end = k; break; }   // afterword, notes, about the author
  while (end > i && LEGAL.test(all[end - 1]) && all[end - 1].length < 500) end--;
  const out = all.slice(i, end);
  if (!out.length || out.length < n * 0.3) return { text, skipped: 0 };      // it does not look like a book: do not guess
  return { text: out.join('\n\n'), skipped: n - out.length };
}
// a short line right after an intro heading that is only a sub-heading (not the start of the story)
const isSub = (all: string[], i: number) => !!all[i + 1] && isHeading(all[i + 1]);

/** Text of an .epub: the XHTML files in reading order, one paragraph per block element. */
export function epubText(buf: Uint8Array, mainOnly = false): string {
  const z = unzipSync(buf), read = (p: string) => { const f = z[decodeURI(p)]; return f ? strFromU8(f) : ''; };
  const dom = (s: string, t: DOMParserSupportedType = 'application/xml') => new DOMParser().parseFromString(s, t);
  const root = dom(read('META-INF/container.xml')).querySelector('rootfile')?.getAttribute('full-path');
  if (!root) throw new Error('not an epub');
  const opf = dom(read(root)), base = root.includes('/') ? root.slice(0, root.lastIndexOf('/') + 1) : '';
  const href: Record<string, string> = {};
  opf.querySelectorAll('manifest > item').forEach(i => { href[i.getAttribute('id')!] = i.getAttribute('href')!; });
  const out: string[] = [];
  opf.querySelectorAll('spine > itemref').forEach(r => {
    const h = href[r.getAttribute('idref')!]; if (!h) return;
    if (mainOnly && (r.getAttribute('linear') === 'no' || META_FILE.test(h))) return;       // cover, title page, copyright, contents, afterword ...
    const doc = dom(read(base + h.split('#')[0]), 'text/html');
    if (mainOnly && META_TYPE.test(doc.body?.getAttribute('epub:type') ?? doc.documentElement.getAttribute('epub:type') ?? '')) return;
    doc.querySelectorAll('p, h1, h2, h3, h4, li').forEach(e => { const t = e.textContent?.replace(/\s+/g, ' ').trim(); if (t) out.push(t); });
  });
  return out.join('\n\n');
}

// PDF text (loaded on first use). Lines are rebuilt from text positions; a bigger vertical gap starts a new paragraph.
export async function pdfText(buf: Uint8Array): Promise<string> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: buf }).promise, paras: string[] = [];
  let cur = '';
  const end = () => { if (cur.trim()) paras.push(cur.trim()); cur = ''; };
  const add = (t: string) => { cur = /\p{L}-$/u.test(cur) && /^\p{Ll}/u.test(t) ? cur.slice(0, -1) + t : cur ? cur + ' ' + t : t; };
  for (let n = 1; n <= doc.numPages; n++) {
    const items = (await (await doc.getPage(n)).getTextContent()).items as { str: string; transform: number[]; height: number }[];
    let line = '', y = NaN, h = 10;
    const flush = () => { const t = line.replace(/\s+/g, ' ').trim(); line = ''; if (t) add(t); };
    for (const it of items) {
      const iy = it.transform[5];
      if (!Number.isNaN(y) && Math.abs(iy - y) > h * 0.5) { const gap = Math.abs(iy - y) > h * 1.8; flush(); if (gap) end(); }
      y = iy; h = it.height || h; line += it.str;
    }
    flush();   // a page can end mid-sentence: only break when the sentence is finished
    if (/[.!?"“”»«:]$/.test(cur)) end();
  }
  end();
  return paras.join('\n\n');
}

// ---- looking words up in the course word lists (inflected forms are guessed by trimming endings) ----
const IRREGULAR: Record<string, string> = {
  ist: 'sein', bin: 'sein', bist: 'sein', sind: 'sein', seid: 'sein', war: 'sein', waren: 'sein', warst: 'sein', gewesen: 'sein',
  hat: 'haben', hast: 'haben', habe: 'haben', habt: 'haben', hatte: 'haben', hatten: 'haben', hatten_: 'haben',
  wird: 'werden', wirst: 'werden', wurde: 'werden', wurden: 'werden', geworden: 'werden',
  kann: 'können', kannst: 'können', konnte: 'können', muss: 'müssen', musst: 'müssen', musste: 'müssen', will: 'wollen', willst: 'wollen', wollte: 'wollen',
  soll: 'sollen', sollte: 'sollen', darf: 'dürfen', mag: 'mögen', möchte: 'mögen', möchten: 'mögen', möchtest: 'mögen',
  geht: 'gehen', ging: 'gehen', gegangen: 'gehen', gibt: 'geben', gab: 'geben', kommt: 'kommen', kam: 'kommen', sieht: 'sehen', sah: 'sehen',
  fährt: 'fahren', fuhr: 'fahren', gefahren: 'fahren', isst: 'essen', aß: 'essen', gegessen: 'essen', liest: 'lesen', las: 'lesen', spricht: 'sprechen', sprach: 'sprechen',
  nimmt: 'nehmen', nahm: 'nehmen', weiß: 'wissen', wusste: 'wissen', hilft: 'helfen', schläft: 'schlafen', läuft: 'laufen', lief: 'laufen',
};
let INDEX: Map<string, Card> | null = null;
const art = (s: string) => s.replace(/^(der|die|das)\s+/i, '');
function index() {
  if (INDEX) return INDEX;
  INDEX = new Map();
  const put = (k: string, c: Card) => { k = k.toLowerCase().trim(); if (k && !k.includes(' ') && !INDEX!.has(k)) INDEX!.set(k, c); };
  for (const c of CARDS) {
    if (c.deck === 'w' || c.deck === 'c') put(art(c.say), c);
    else if (c.deck === 'v') { put(c.say, c); put(c.forms[0], c); const pp = c.forms[1].split(' ').pop(); if (pp) put(pp, c); }
  }
  return INDEX;
}
export const wordsOf = (s: string) => s.match(/[\p{L}][\p{L}'’-]*/gu) ?? [];
export function lookup(raw: string): Card | undefined {
  const ix = index(), w = raw.toLowerCase().replace(/[’']/g, '');
  const direct = ix.get(w) ?? ix.get(IRREGULAR[w] ?? '');
  if (direct) return direct;
  for (const suf of ['en', 'er', 'es', 'em', 'e', 'n', 's', 'st', 'te', 'ten', 'et', 't']) {
    if (w.length - suf.length < 3 || !w.endsWith(suf)) continue;
    const stem = w.slice(0, -suf.length);
    for (const cand of [stem, stem + 'en', stem + 'n', stem + 'e']) { const c = ix.get(cand); if (c) return c; }
  }
  return undefined;
}

/** Share of the words in a text that appear in the course word lists up to a level. */
export function coverage(paras: Sent[][], upTo: string) {
  const max = LV.indexOf(upTo), seen = new Map<string, number>();
  let known = 0, total = 0;
  for (const p of paras) for (const s of p) for (const w of wordsOf(s.de)) {
    total++; const c = lookup(w);
    if (c && (c.lvl === 'All' || LV.indexOf(c.lvl) <= max)) known++; else seen.set(w.toLowerCase(), (seen.get(w.toLowerCase()) ?? 0) + 1);
  }
  const unknown = [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);
  return { pct: total ? Math.round((100 * known) / total) : 100, total, unknown };
}
export const isKnown = (w: string, upTo: string) => { const c = lookup(w); return !!c && (c.lvl === 'All' || LV.indexOf(c.lvl) <= LV.indexOf(upTo)); };

// ---- where to find free books ----
export const FREE_SOURCES: { name: string; url: string; what: string; licence: string }[] = [
  { name: 'Project Gutenberg, German', url: 'https://www.gutenberg.org/browse/languages/de', what: 'Thousands of German classics as .txt or .epub: Grimm fairy tales, Kafka, Heidi, Der Struwwelpeter.', licence: 'Public domain (check the notice on each book).' },
  { name: 'Projekt Gutenberg-DE', url: 'https://www.projekt-gutenberg.org/', what: 'German-language library of classic literature.', licence: 'Texts are old enough to be public domain; read the site terms.' },
  { name: 'Wikisource, German', url: 'https://de.wikisource.org/', what: 'Fairy tales, poems and short stories you can copy as plain text.', licence: 'Mostly public domain, some Creative Commons.' },
  { name: 'LibriVox, German', url: 'https://librivox.org/', what: 'Free audiobooks read by volunteers. Listen while you read the matching text.', licence: 'Public domain recordings.' },
  { name: 'Tatoeba', url: 'https://tatoeba.org/', what: 'Millions of short example sentences with translations.', licence: 'CC BY 2.0 FR: credit Tatoeba.' },
];
