import { describe, expect, it } from 'vitest';
import { check, alternatives } from '../../src/lib/answer';

describe('typed answers', () => {
  it('ignores case, punctuation, articles and "to"', () => {
    expect(check('  DER tag! ', 'der Tag')).toBe('right');
    expect(check('Tag', 'der Tag')).toBe('right');
    expect(check('be', 'to be')).toBe('right');
  });
  it('accepts any of several meanings', () => {
    expect(alternatives('to be able to, can')).toEqual(['to be able to', 'can']);
    expect(check('can', 'to be able to, can')).toBe('right');
    expect(check('they', 'she; they')).toBe('right');
  });
  it('accepts ae/oe/ue and plain letters for umlauts and ß', () => {
    expect(check('koennen', 'können')).toBe('right');
    expect(check('konnen', 'können')).toBe('right');
    expect(check('strasse', 'Straße')).toBe('right');
  });
  it('one typo is close, more is wrong, empty is wrong', () => {
    expect(check('beautifull', 'beautiful')).toBe('close');
    expect(check('cat', 'dog')).toBe('wrong');
    expect(check('cta', 'cat')).toBe('wrong');
    expect(check('', 'dog')).toBe('wrong');
  });
});

import { checkSentence } from '../../src/lib/answer';
describe('sentences', () => {
  it('exact, case and punctuation do not matter', () => {
    expect(checkSentence('ich habe hunger', 'Ich habe Hunger.')).toBe('right');
    expect(checkSentence('Wie geht es dir', 'Wie geht es dir?')).toBe('right');
  });
  it('umlauts may be spelled ae/oe/ue', () => expect(checkSentence('Ich moechte Wasser', 'Ich möchte Wasser.')).toBe('right'));
  it('one small slip is close, a wrong word in a short sentence is wrong', () => {
    expect(checkSentence('Ich habe Hunge', 'Ich habe Hunger.')).toBe('close');
    expect(checkSentence('Ich habe Durst', 'Ich habe Hunger.')).toBe('wrong');
    expect(checkSentence('', 'Ich habe Hunger.')).toBe('wrong');
  });
  it('alternatives separated by ; are accepted', () => expect(checkSentence('Good morning', 'Good morning; Morning')).toBe('right'));
});
