// Words in captions and in the lens. Live translation stands on its own: nothing here reads or changes study progress.
// The bundled word lists are used only to show a word's article and forms.
import { lookup } from './reader';

export interface Piece { t: string; word?: true }
export interface WordCard { de: string; en: string; forms: string }

/** A sentence cut into words and the stretches between them. Joined together it is the sentence again. */
export const pieces = (sentence: string): Piece[] =>
  sentence.split(/([\p{L}][\p{L}'’-]*)/u).map((t, i): Piece => (i % 2 ? { t, word: true } : { t })).filter(p => p.t);

export async function wordCard(word: string, translate: (de: string) => Promise<string>): Promise<WordCard> {
  const c = lookup(word);
  if (c) return { de: c.say, en: c.en, forms: c.deck === 'v' ? c.forms.filter(Boolean).join(', ') : c.pl ? `plural: ${c.pl}` : '' };
  return { de: word, en: (await translate(word)).replace(/[.\s]+$/, ''), forms: '' };
}
