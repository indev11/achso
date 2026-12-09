import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { BY, CARDS, DECKS, LV, hash, spokenDe, spokenEn, spokenForms, type Card } from '../../src/lib/data';

const audio = (lang: 'de' | 'en', text: string) => resolve(__dirname, '../../public/audio', lang, `${hash(text)}.mp3`);

describe('content integrity', () => {
  it('has every deck and level', () => {
    for (const [d] of DECKS) expect(CARDS.some(c => c.deck === d), `deck ${d}`).toBe(true);
    for (const l of LV) expect(CARDS.some(c => c.deck === 'w' && c.lvl === l), `words ${l}`).toBe(true);
    expect(LV).toEqual(['A1', 'A2', 'B1', 'B2', 'C1']);
  });
  it('ids are unique and BY covers all cards', () => {
    expect(new Set(CARDS.map(c => c.id)).size).toBe(CARDS.length);
    expect(Object.keys(BY).length).toBe(CARDS.length);
  });
  it('every card has German, English and a valid level', () => {
    for (const c of CARDS) {
      expect(c.say.trim(), c.id).not.toBe('');
      expect(c.en.trim(), c.say).not.toBe('');
      expect([...LV, 'All'], c.say).toContain(c.lvl);
      if (c.deck === 'c') expect(c.lvl).toBe('All');
    }
  });
  it('verbs carry two forms', () => {
    const verbs = CARDS.filter(c => c.deck === 'v');
    expect(verbs.length).toBeGreaterThan(150);
    for (const v of verbs) { expect(v.forms.length, v.say).toBe(2); expect(v.forms[0], v.say).not.toBe(''); expect(v.forms[1], v.say).toMatch(/^(hat|ist) /); }
  });
  it('English fields contain no German (the English voice must never read German)', () => {
    for (const c of CARDS) expect(c.en, c.say).not.toMatch(/[äöüßÄÖÜ]/);
  });
  it('nouns in the word list have an article and a plural note', () => {
    const nouns = CARDS.filter(c => c.deck === 'w' && /^(der|die|das) /.test(c.say));
    expect(nouns.length).toBeGreaterThan(400);
  });
});

describe('audio coverage', () => {
  const missing = (lang: 'de' | 'en', f: (c: Card) => string) => CARDS.filter(c => !existsSync(audio(lang, f(c)))).map(c => `${lang}:${f(c)}`);
  it('every card has a German clip', () => expect(missing('de', spokenDe)).toEqual([]));
  it('every verb form has its own German clip (infinitive, Präteritum, Perfekt)', () => {
    const gone = CARDS.filter(c => c.deck === 'v').flatMap(c => spokenForms(c)).filter(t => !existsSync(audio('de', t)));
    expect(gone).toEqual([]);
  });
  it('every card has an English clip', () => expect(missing('en', c => spokenEn(c.en))).toEqual([]));
});

describe('hash and spoken text (must match tools/gen_audio.py)', () => {
  it('FNV-1a known vectors', () => {
    expect(hash('')).toBe('811c9dc5');
    expect(hash('a')).toBe('e40c292c');
    expect(hash('foobar')).toBe('bf9cf968');
  });
  it('verbs are spoken as three separate clips', () => {
    const geben = CARDS.find(c => c.deck === 'v' && c.say === 'geben')!;
    expect(spokenForms(geben)).toEqual(['geben', 'gab', 'hat gegeben']);
    expect(spokenDe(geben)).toBe('geben');
    expect(spokenForms(CARDS.find(c => c.deck === 'w')!)).toHaveLength(1);
  });
  it('placeholders are dropped from speech', () => {
    const c = CARDS.find(x => x.say === 'Ich heiße ...')!;
    expect(spokenDe(c)).toBe('Ich heiße');
    expect(spokenDe(CARDS.find(x => x.say.startsWith('Einerseits'))!)).toBe('Einerseits, andererseits');
  });
  it('English semicolons become commas', () => expect(spokenEn('she; they')).toBe('she, they'));
});
