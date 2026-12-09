import { beforeEach, describe, expect, it } from 'vitest';
import { CARDS } from '../../src/lib/data';
import { S, ui, profiles, addProfile, switchProfile, deleteProfile, renameProfile, resetProgress, currentProfile } from '../../src/lib/store.svelte';
import { LEVEL_OPTIONS, levelValue, setLevel, pool, selection, nSel, startSession, flip, mark, undo, status, streak, today, todaysSession, dueCards } from '../../src/lib/study';

beforeEach(() => { resetProgress(); S.set.levels = ['A1']; S.set.deck = 'w'; S.set.count = 20; S.set.shuffle = false; S.set.filter = 'all'; ui.sess = null; ui.sum = null; });

describe('levels dropdown', () => {
  it('offers A1 to C1 singly and as ranges', () => {
    const v = LEVEL_OPTIONS.map(o => o[0]);
    expect(v).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'A1-A2', 'A1-B1', 'A1-B2', 'A1-C1']);
  });
  it('setLevel / levelValue round-trip', () => {
    for (const [v] of LEVEL_OPTIONS) { setLevel(v); expect(levelValue()).toBe(v); }
    setLevel('A1-B1'); expect(S.set.levels).toEqual(['A1', 'A2', 'B1']);
    setLevel('C1'); expect(S.set.levels).toEqual(['C1']);
  });
});

describe('selecting cards', () => {
  it('pool respects deck and level; slang ignores level', () => {
    setLevel('B2'); expect(pool().every(c => c.deck === 'w' && c.lvl === 'B2')).toBe(true);
    S.set.deck = 'c'; expect(pool().length).toBe(CARDS.filter(c => c.deck === 'c').length);
  });
  it('count limits the selection; no shuffle keeps frequency order', () => {
    S.set.count = 5; const a = selection(); expect(a.length).toBe(5);
    expect(a.map(c => c.id)).toEqual(CARDS.filter(c => c.deck === 'w' && c.lvl === 'A1').slice(0, 5).map(c => c.id));
    S.set.count = 'all'; expect(nSel()).toBe(pool().length);
    S.set.count = 99999; expect(nSel()).toBe(pool().length);
  });
  it('shuffle returns the same number of distinct cards', () => {
    S.set.shuffle = true; S.set.count = 30; const a = selection(); expect(new Set(a.map(c => c.id)).size).toBe(30);
  });
});

describe('marking and status', () => {
  const run = (ids: string[], marks: boolean[]) => { startSession(ids); marks.forEach(m => { flip(); mark(m); }); };
  it('a card is Known only once it has been remembered for three weeks', () => {
    const c = CARDS[0]; expect(status(c)).toBe('New');
    run([c.id], [true]); expect(status(c)).toBe('Learning');
    run([c.id], [true]); expect(status(c)).toBe('Learning');          // the second tap on the same day changes nothing
    S.cards[c.id].ivl = 40; expect(status(c)).toBe('Known');
    run([c.id], [false]); expect(status(c)).toBe('Learning');
  });
  it('a missed card comes back a few cards later and is counted missed once', () => {
    const [a, b, c, d, e] = CARDS; startSession([a.id, b.id, c.id, d.id, e.id]);
    flip(); mark(false);
    expect(ui.sess!.q).toEqual([b.id, c.id, d.id, a.id, e.id]); expect(ui.sess!.total).toBe(6);
    for (const [i, ok] of [true, true, true].entries()) { flip(); mark(ok); void i; }
    flip(); mark(true);                                        // a, shown again
    flip(); mark(true);
    expect(ui.sum).toMatchObject({ total: 5, got: 4, missed: [a.id] });
  });
  it('undo takes back a miss, its schedule and the card that was put back', () => {
    const [a, b, c] = CARDS; startSession([a.id, b.id, c.id]); flip(); mark(false); undo();
    expect(ui.sess!.q).toEqual([a.id, b.id, c.id]); expect(ui.sess!.total).toBe(3); expect(ui.sess!.res).toHaveLength(3);
    expect(S.cards[a.id]).toBeUndefined(); expect(ui.sess!.missed).toEqual([]);
  });
  it("today's session is what is due, then a few new cards of the next unit", () => {
    expect(dueCards()).toEqual([]);
    const fresh = todaysSession(); expect(fresh.length).toBe(10);
    const [a, b] = fresh; startSession([a.id, b.id]); flip(); mark(false); flip(); mark(true); flip(); mark(true);
    expect(dueCards()).toEqual([]);                                // both are right now, so both come back tomorrow
    expect(todaysSession().length).toBe(8);                        // and only 8 new ones are left for today
    S.cards[a.id].due = today() - 2;
    expect(todaysSession().map(c => c.id).slice(0, 1)).toEqual([a.id]);
  });
  it('summary lists the missed cards and logs activity', () => {
    const [a, b, c] = CARDS; run([a.id, b.id, c.id], [true, false, true, true]);
    expect(ui.sess).toBeNull();
    expect(ui.sum).toMatchObject({ total: 3, got: 2, missed: [b.id] });
    const day = S.log[today()]; expect(day.n).toBe(4); expect(day.nw).toBe(3);
  });
  it('new-word count only counts first-time cards', () => {
    const c = CARDS[0]; run([c.id], [true]); run([c.id], [true]);
    expect(S.log[today()].n).toBe(2); expect(S.log[today()].nw).toBe(1);
  });
  it('"missed" filter finds cards whose last try failed', () => {
    const [a, b] = CARDS; run([a.id, b.id], [false, true]);
    S.set.filter = 'missed'; expect(pool().map(c => c.id)).toEqual([a.id]);
  });
});

describe('streak', () => {
  it('counts consecutive days, today optional', () => {
    const t = today(); S.log[t - 1] = { n: 1 }; S.log[t - 2] = { n: 4 }; S.log[t - 4] = { n: 2 };
    expect(streak()).toBe(2);
    S.log[t] = { n: 1 }; expect(streak()).toBe(3);
  });
  it('is 0 with no recent activity', () => { S.log[today() - 5] = { n: 9 }; expect(streak()).toBe(0); });
});

describe('users', () => {
  it('each user has separate progress', () => {
    const me = profiles.current; S.cards['x'] = { ok: 2, no: 0, last: 1 };
    addProfile('Anna'); expect(currentProfile().name).toBe('Anna'); expect(Object.keys(S.cards)).toEqual([]);
    switchProfile(me); expect(S.cards['x']).toBeTruthy();
  });
  it('rename trims and keeps old name if empty; cannot delete the last user', () => {
    const id = profiles.current; renameProfile(id, '  Zoë  '); expect(currentProfile().name).toBe('Zoë');
    renameProfile(id, '   '); expect(currentProfile().name).toBe('Zoë');
    const n = profiles.list.length; if (n === 1) { deleteProfile(id); expect(profiles.list.length).toBe(1); }
  });
  it('deleting the active user switches to another', () => {
    const first = profiles.current; addProfile('Tmp'); const tmp = profiles.current;
    deleteProfile(tmp); expect(profiles.current).toBe(first); expect(profiles.list.some(p => p.id === tmp)).toBe(false);
  });
});
