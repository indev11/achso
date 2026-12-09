import { describe, expect, it } from 'vitest';
import { dueOf, grade, isKnown, ivlOf, KNOWN_DAYS, type Rec } from '../../src/lib/srs';
import { mergePayload, emptyPayload } from '../../src/lib/syncmerge';
import { ALIAS, BY, CARDS, pluralOf, synonymsOf } from '../../src/lib/data';

const rec = (o: Partial<Rec> = {}): Rec => ({ ok: 0, no: 0, last: 0, ...o });
const T = 20000;

describe('scheduling', () => {
  it('right answers push a card out 1, 3, then 2.2 times as long', () => {
    const r = rec(); const gaps: number[] = []; let day = T;
    for (let i = 0; i < 5; i++) { grade(r, true, day); gaps.push(r.ivl!); day = r.due!; }
    expect(gaps).toEqual([1, 3, 7, 15, 33]);
  });
  it('a miss brings the card back today and starts over', () => {
    const r = rec({ ok: 3, last: 1, ivl: 30, due: T + 30 }); grade(r, false, T);
    expect(r).toMatchObject({ ivl: 0, due: T });
    grade(r, true, T); expect(r.ivl).toBe(1);
  });
  it('practising early does not inflate a card', () => {
    const r = rec(); grade(r, true, T); grade(r, true, T); grade(r, true, T);
    expect(r).toMatchObject({ ivl: 1, due: T + 1 });
  });
  it('known means three weeks of remembering, not two taps', () => {
    expect(isKnown(rec({ ok: 2, last: 1 }))).toBe(false);
    expect(isKnown(rec({ ok: 5, last: 1, ivl: KNOWN_DAYS }))).toBe(true);
    expect(isKnown(rec({ ok: 5, last: 0, ivl: 40 }))).toBe(false);
  });
  it('progress saved before dates existed gets a gap and is spread over the next week', () => {
    expect(ivlOf(rec({ ok: 3, last: 1 }))).toBe(7);
    const days = new Set(CARDS.slice(0, 200).map(c => dueOf(c.id, rec({ ok: 1, last: 1 }), T)));
    expect([...days].every(d => d > T && d <= T + 7)).toBe(true);
    expect(days.size).toBeGreaterThan(3);
    expect(dueOf('x', rec({ ok: 0, no: 1, last: 0 }), T)).toBe(T);
  });
});

describe('sync keeps the schedule', () => {
  const a = { ...emptyPayload(), cards: { x: rec({ ok: 3, no: 0, last: 1, ivl: 7, due: T + 7 }) } };
  const b = { ...emptyPayload(), cards: { x: rec({ ok: 2, no: 1, last: 0, ivl: 0, due: T }) } };
  it('the side that tried it more leads, in either order', () => {
    expect(mergePayload(a, b).cards.x).toEqual({ ok: 3, no: 1, last: 1, ivl: 7, due: T + 7 });
    expect(mergePayload(b, a).cards.x).toEqual(mergePayload(a, b).cards.x);
  });
  it('a copy without dates takes the dates of the other', () => {
    const old = { ...emptyPayload(), cards: { x: { ok: 9, no: 0, last: 1 as const } } };
    expect(mergePayload(old, a).cards.x).toMatchObject({ ivl: 7, due: T + 7 });
  });
});

describe('cards', () => {
  it('a word that is also a verb is one card, and old progress finds it', () => {
    expect(CARDS.some(c => c.deck === 'w' && c.say === 'lernen')).toBe(false);
    const w = Object.keys(ALIAS)[0]; expect(BY[ALIAS[w]].deck).toBe('v');
  });
  it('words with one English meaning accept each other', () => {
    const c = CARDS.find(x => x.say === 'schon')!; expect(synonymsOf(c)).toContain('bereits');
  });
  it('nouns say whether they have a plural', () => {
    expect(pluralOf(CARDS.find(c => c.say === 'die Leute')!)?.head).toBe('Always plural');
    expect(pluralOf(CARDS.find(c => c.say === 'die Butter')!)?.head).toBe('No plural');
    expect(pluralOf(CARDS.find(c => c.say === 'der Tag')!)).toEqual({ head: 'Plural', end: '-e' });
    expect(pluralOf(CARDS.find(c => c.say === 'gehen')!)).toBeNull();
  });
});
