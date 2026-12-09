import { beforeEach, describe, expect, it } from 'vitest';
import { CARDS } from '../../src/lib/data';
import { S, ui, profiles, addProfile, switchProfile, resetProgress, exportAll, importBackup } from '../../src/lib/store.svelte';
import { pool, startSession, flip, mark, undo, toggleStar, isStarred, today } from '../../src/lib/study';

beforeEach(() => { resetProgress(); S.stars = {}; S.set.levels = ['A1']; S.set.deck = 'w'; S.set.filter = 'all'; });

describe('undo', () => {
  it('takes back the last answer completely', () => {
    const [a, b] = CARDS; startSession([a.id, b.id]);
    flip(); mark(false); expect(ui.sess!.done).toBe(1); expect(S.log[today()].n).toBe(1);
    undo();
    expect(ui.sess!.done).toBe(0); expect(ui.sess!.q).toEqual([a.id, b.id]); expect(ui.sess!.missed).toEqual([]);
    expect(S.cards[a.id]).toBeUndefined(); expect(S.log[today()].n).toBe(0); expect(S.log[today()].nw ?? 0).toBe(0);
  });
  it('restores the earlier result of a card you had seen before', () => {
    const a = CARDS[0]; S.cards[a.id] = { ok: 3, no: 1, last: 1 };
    startSession([a.id, CARDS[1].id]); flip(); mark(false); expect(S.cards[a.id].last).toBe(0);
    undo(); expect(S.cards[a.id]).toEqual({ ok: 3, no: 1, last: 1 });
  });
  it('does nothing when there is nothing to undo', () => { startSession([CARDS[0].id, CARDS[1].id]); undo(); expect(ui.sess!.done).toBe(0); });
});

describe('stars and the starred filter', () => {
  it('toggles and filters', () => {
    const c = CARDS.find(x => x.deck === 'w' && x.lvl === 'A1')!;
    toggleStar(c); expect(isStarred(c)).toBe(true);
    S.set.filter = 'starred'; expect(pool().map(x => x.id)).toEqual([c.id]);
    toggleStar(c); expect(isStarred(c)).toBe(false); expect(pool()).toHaveLength(0);
  });
});

describe('saving progress', () => {
  it('a backup of every user round-trips', () => {
    S.cards['k1'] = { ok: 2, no: 0, last: 1 }; S.stars['k1'] = 1;
    const me = profiles.current; addProfile('Zed'); S.cards['k2'] = { ok: 1, no: 1, last: 0 };
    const file = exportAll();
    expect(JSON.parse(file).version).toBe(2);
    switchProfile(me); S.cards = {}; S.stars = {};
    expect(importBackup(file)).toBe('all');
    expect(profiles.list.map(p => p.name)).toContain('Zed');
    expect(S.cards['k2']).toBeTruthy();                                   // the user who was active when the backup was made
    switchProfile(profiles.list.find(p => p.name !== 'Zed')!.id); expect(S.cards['k1']).toBeTruthy();
  });
  it('a single-user file from the old export still restores', () => {
    expect(importBackup(JSON.stringify({ cards: { z: { ok: 2, no: 0, last: 1 } }, log: {}, set: { dir: 'de-en' } }))).toBe('user');
    expect(S.cards['z']).toBeTruthy(); expect(S.set.dir).toBe('target-en');
  });
  it('rejects files that are not backups', () => expect(() => importBackup('{"x":1}')).toThrow());
});
