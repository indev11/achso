import { CARDS, type Card } from './data';
import { wordsOf } from './reader';

const keyOf = (c: Card) => c.say.replace(/^(der|die|das)\s+/i, '').toLowerCase();
/** Sentences and phrases from the course that contain the word (any form of a verb). */
export function examplesOf(c: Card, n = 3): Card[] {
  const ks = new Set(c.deck === 'v' ? [keyOf(c), ...c.forms.map(f => f.split(' ').pop()!.toLowerCase())] : [keyOf(c)]);
  return CARDS.filter(x => (x.deck === 's' || x.deck === 'p') && wordsOf(x.say).some(w => ks.has(w.toLowerCase()))).slice(0, n);
}
