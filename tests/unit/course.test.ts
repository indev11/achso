import { describe, expect, it } from 'vitest';
import { CARDS, LV } from '../../src/lib/data';
import { UNITS, unitsOf, NOTES, PASS } from '../../src/lib/syllabus';
import { STARTERS, splitSentences, twin, lookup, coverage, wordsOf } from '../../src/lib/reader';

describe('course path', () => {
  it('every level has units and every unit has cards', () => {
    for (const l of LV) expect(unitsOf(l).length).toBeGreaterThan(0);
    expect(UNITS.every(u => u.ids.length > 0)).toBe(true);
    expect(PASS).toBe(80);
  });
  it('units cover each word, verb and phrase of a level exactly once', () => {
    for (const l of LV) {
      const want = CARDS.filter(c => c.lvl === l && ['w', 'v', 'p'].includes(c.deck)).map(c => c.id).sort();
      expect(unitsOf(l).flatMap(u => u.ids).sort()).toEqual(want);
    }
  });
  it('unit ids are unique and notes are attached in order', () => {
    expect(new Set(UNITS.map(u => u.id)).size).toBe(UNITS.length);
    expect(unitsOf('A1')[0].note?.title).toBe(NOTES.A1[0].title);
    for (const n of Object.values(NOTES).flat()) { expect(n.ex.length).toBeGreaterThan(0); expect(n.body.length).toBeGreaterThan(20); }
  });
});

describe('note spread', () => {
  it('every note appears once, in order, and no level has a long stretch without notes', () => {
    for (const l of LV) {
      const us = unitsOf(l), shown = us.filter(u => u.note).map(u => u.note!.title);
      expect(shown, l).toEqual(NOTES[l].map(n => n.title));
      let gap = 0, worst = 0;
      for (const u of us) { gap = u.note ? 0 : gap + 1; worst = Math.max(worst, gap); }
      expect(worst, l).toBeLessThanOrEqual(Math.ceil(us.length / NOTES[l].length));
    }
  });
});

describe('reader', () => {
  it('starter stories are well formed and offer several levels of the same story', () => {
    expect(STARTERS.length).toBeGreaterThanOrEqual(5);
    for (const b of STARTERS) { expect(b.paras.flat().every(s => s.de && s.en)).toBe(true); expect(LV).toContain(b.level); }
    expect(new Set(STARTERS.map(b => b.id)).size).toBe(STARTERS.length);
    expect(STARTERS.filter(b => b.group === 'anna').map(b => b.level)).toEqual(['A1', 'A2']);
  });
  it('splits sentences and keeps abbreviations-free text intact', () => {
    expect(splitSentences('Das ist Anna. Sie wohnt in Berlin! Wohnst du auch dort?')).toEqual(['Das ist Anna.', 'Sie wohnt in Berlin!', 'Wohnst du auch dort?']);
  });
  it('pairs a translation paragraph by paragraph, sentence by sentence when they line up', () => {
    const t = twin('Das ist Anna. Sie wohnt hier.\n\nMax ist ein Hund.', 'This is Anna. She lives here.\n\nMax is a dog.');
    expect(t).toEqual([[{ de: 'Das ist Anna.', en: 'This is Anna.' }, { de: 'Sie wohnt hier.', en: 'She lives here.' }], [{ de: 'Max ist ein Hund.', en: 'Max is a dog.' }]]);
    expect(twin('Eins. Zwei.', 'One and two together.')[0]).toEqual([{ de: 'Eins. Zwei.', en: 'One and two together.' }]);
    expect(twin('Eins.\n\nZwei.', 'Only one paragraph.')[0][0].en).toBeUndefined();
  });
  it('looks up inflected words', () => {
    expect(lookup('ist')?.say).toBe('sein');
    expect(lookup('Hunde')?.say).toBe('der Hund');
    expect(lookup('gegangen')?.say).toBe('gehen');
    expect(lookup('xyzqq')).toBeUndefined();
    expect(wordsOf('Anna ruft: „Max!“')).toEqual(['Anna', 'ruft', 'Max']);
  });
  it('an A1 story is mostly known at A1, and coverage only rises with the level', () => {
    const b = STARTERS.find(x => x.id === 'tag-a1')!;
    const c1 = coverage(b.paras, 'A1'), c2 = coverage(b.paras, 'C1');
    expect(c1.pct).toBeGreaterThan(55); expect(c2.pct).toBeGreaterThanOrEqual(c1.pct);
  });
});
