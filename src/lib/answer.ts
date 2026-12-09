// Checks a typed answer against a card. Forgiving on case, punctuation, articles, "to ", umlauts (ä = ae = a) and one-letter typos.
const ART = /^(der|die|das|ein|eine|the|a|an|to)\s+/;
const strip = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[.,!?;:"'“”‘’…]/g, ' ').replace(/\s+/g, ' ').trim();
const forms = (s: string): string[] => {
  const base = strip(s).replace(/ß/g, 'ss'), a = base.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue'), b = base.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return [...new Set([a, b].flatMap(x => [x, x.replace(ART, '')]))];
};
/** Every acceptable answer on a card side: "to be able to, can" gives ["to be able to", "can"]. */
export const alternatives = (side: string) => side.split(/[;/,]|\bor\b/).map(x => x.trim()).filter(Boolean);
const dist = (a: string, b: string) => {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
export type Verdict = 'right' | 'close' | 'wrong';
/** The article a German noun needs when you wrote it with the wrong one, or none. Gender is the hard part, so that is never "right". */
export function articleSlip(typed: string, side: string): string | null {
  const want = strip(side).match(/^(der|die|das)\s/)?.[1];
  return want && !strip(typed).replace(/^(the|a|an)\s+/, '').startsWith(want + ' ') ? want : null;
}
export function check(typed: string, side: string): Verdict {
  const t = forms(typed).filter(Boolean); if (!t.length || !t[0]) return 'wrong';
  const alts = [side, ...alternatives(side)];
  const hit = alts.find(a => forms(a).some(x => x && t.includes(x)));
  if (hit) return articleSlip(typed, hit) ? 'close' : 'right';
  const want = alts.flatMap(forms).filter(Boolean);
  return t.some(x => x.length >= 5 && want.some(w => dist(x, w) <= 1)) ? 'close' : 'wrong';
}

// ---- whole sentences (Blind tab): compare word by word, forgiving on case, punctuation, umlauts and small slips ----
const lev = <T,>(a: T[], b: T[]) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
const words = (s: string, ae: boolean) => {
  const b = strip(s).replace(/ß/g, 'ss');
  return (ae ? b.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue') : b.normalize('NFD').replace(/[̀-ͯ]/g, '')).split(' ').filter(Boolean);
};
export function checkSentence(typed: string, expected: string): Verdict {
  if (!strip(typed)) return 'wrong';
  let best = 1;
  for (const want of [expected, ...expected.split(';')]) for (const ae of [true, false]) {
    const a = words(typed, ae), b = words(want, ae); if (!b.length) continue;
    const w = lev(a, b) / Math.max(a.length, b.length), c = lev([...a.join(' ')], [...b.join(' ')]) / Math.max(a.join(' ').length, 1);
    best = Math.min(best, w, c <= 2 / Math.max(b.join(' ').length, 1) ? 0.01 : 1);       // up to two letter slips in the whole sentence = close
  }
  return best === 0 ? 'right' : best <= 0.1 ? 'close' : 'wrong';
}
