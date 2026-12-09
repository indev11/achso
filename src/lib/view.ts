import type { Card } from './data';

export const artOf = (c: Card) => { const m = c.deck === 'w' && c.say.match(/^(der|die|das)\s/); return m ? m[1] : 'none'; };
export const isLong = (c: Card) => c.say.length > 22 || c.deck !== 'w';

export const norm = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').replace(/ä|ae/g, 'a').replace(/ö|oe/g, 'o').replace(/ü|ue/g, 'u')
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

export const plural = (n: number, word: string) => `${n} ${n === 1 ? word : word + 's'}`;
const svg = (d: string) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const CHECK = svg('M5 12.5l4.5 4.5L19 7.5');
export const CROSS = svg('M6 6l12 12M18 6L6 18');
