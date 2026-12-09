import { describe, it, expect } from 'vitest';
import { pieces, wordCard } from '../../src/lib/words';

describe('words in captions', () => {
  it('splits a sentence without losing a character', () => {
    const p = pieces("Wie geht's, Herr Müller?");
    expect(p.map(x => x.t).join('')).toBe("Wie geht's, Herr Müller?");
    expect(p.filter(x => x.word).map(x => x.t)).toEqual(['Wie', "geht's", 'Herr', 'Müller']);
  });
  it('shows article and plural from the word lists, without asking the translator', async () => {
    const w = await wordCard('Hund', async () => { throw new Error('not needed'); });
    expect(w.de).toBe('der Hund');
    expect(w.forms).toContain('plural');
  });
  it('translates a word the lists do not have', async () => {
    expect(await wordCard('Xylquorp', async () => 'gizmo.')).toEqual({ de: 'Xylquorp', en: 'gizmo', forms: '' });
  });
});
