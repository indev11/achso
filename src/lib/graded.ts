import { CARDS, LV } from './data';
import { S } from './store.svelte';
import { lookup, wordsOf, type Book, type Sent } from './reader';

export const GRADED_ID = 'for-you', GRADED_SIZE = 60;
/** Sentences from the course, those made of words you have already studied first. Rebuilt each time you open it. */
export function gradedBook(): Book {
  const top = Math.max(0, ...S.set.levels.map(l => LV.indexOf(l)));
  const score = (de: string) => {
    const ws = wordsOf(de); if (!ws.length) return 0;
    return ws.filter(w => { const c = lookup(w); return !!c && !!S.cards[c.id]; }).length / ws.length;
  };
  const pool = CARDS.filter(c => c.deck === 's' && LV.indexOf(c.lvl) <= top).map(c => ({ de: c.say, en: c.en, s: score(c.say) }));
  const pick: Sent[] = pool.sort((a, b) => b.s - a.s).slice(0, GRADED_SIZE).map(({ de, en }) => ({ de, en }));
  const paras: Sent[][] = [];
  for (let i = 0; i < pick.length; i += 5) paras.push(pick.slice(i, i + 5));
  return { id: GRADED_ID, title: 'Sentences for you', level: LV[top], group: '', source: 'story', paras, twin: true };
}
