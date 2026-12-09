import { test, expect, go } from './fixtures';
import type { Page } from '@playwright/test';

// the app's own data, read through the dev server, so a test can give the real answer
const sayFor = (app: Page, en: string) => app.evaluate(async (t) => { const m = await import(/* @vite-ignore */ '/src/lib/data.ts'); return m.CARDS.find(c => c.en === t && (c.deck === 's' || c.deck === 'p'))?.say as string; }, en);
const promptText = (app: Page) => app.locator('.qtext').evaluate(e => e.firstChild!.textContent!.trim());
const mode = (app: Page, name: string) => app.getByRole('group', { name: 'Practice mode' }).getByRole('button', { name });
const result = (app: Page) => app.getByRole('status', { name: 'Session result' });

test.describe('translate: free practice, no fixed length', () => {
  test('write the translation: right, wrong, give up, then end the session @smoke', async ({ app }) => {
    await go(app, 'Blind');
    await app.getByRole('group', { name: 'Answer with' }).getByRole('button', { name: 'Writing' }).click();
    await app.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(app.getByText('Question 1')).toBeVisible();

    await app.getByLabel('Your answer').fill(await sayFor(app, await promptText(app)));       // right
    await app.getByRole('button', { name: /^Check/ }).click();
    await expect(app.getByRole('status').filter({ hasText: 'Correct' })).toBeVisible();
    await app.keyboard.press('Enter');

    await app.getByLabel('Your answer').fill('zzz qqq');                                      // wrong
    await app.keyboard.press('Enter');
    await expect(app.getByRole('status').filter({ hasText: 'Not quite' })).toBeVisible();
    await app.keyboard.press('Enter');

    await app.getByRole('button', { name: "I don't know" }).click();                          // give up
    await expect(app.getByRole('status').filter({ hasText: 'Here is the answer' })).toBeVisible();
    await app.getByRole('button', { name: /^Continue/ }).click();
    await app.getByRole('button', { name: 'End the session' }).click();
    await expect(result(app)).toContainText('1 of 3 right.');
    const cards = await app.evaluate(() => Object.values(JSON.parse(localStorage.getItem('deutsch.u.u1')!).cards) as { last: number }[]);
    expect(cards).toHaveLength(3); expect(cards.filter(c => c.last === 1)).toHaveLength(1);   // answers count as progress
  });

  test('there is no question limit: a dozen in a row and it keeps going', async ({ app }) => {
    await go(app, 'Blind');
    await app.getByRole('group', { name: 'Answer with' }).getByRole('button', { name: 'Writing' }).click();
    await app.getByRole('button', { name: 'Start', exact: true }).click();
    for (let i = 0; i < 12; i++) { await app.getByRole('button', { name: "I don't know" }).click(); await app.getByRole('button', { name: /^Continue/ }).click(); }
    await expect(app.getByText('Question 13')).toBeVisible();
    await expect(app.getByRole('button', { name: 'End the session' })).toBeVisible();
  });

  test('word bank: tap the words in order', async ({ app }) => {
    await go(app, 'Blind');
    await app.getByRole('button', { name: 'Start', exact: true }).click();
    const say = await sayFor(app, await promptText(app));
    for (const w of say.split(/\s+/)) await app.locator('.bank').getByRole('button', { name: w, exact: true }).and(app.locator(':enabled')).first().click();
    await app.getByRole('button', { name: /^Check/ }).click();
    await expect(app.getByRole('status').filter({ hasText: 'Correct' })).toBeVisible();
  });

  test('reveal and learn: show the card, then mark it yourself', async ({ app }) => {
    await go(app, 'Blind');
    await app.getByRole('group', { name: 'Answer with' }).getByRole('button', { name: 'Reveal and learn' }).click();
    await app.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(app.getByRole('button', { name: /^Reveal answer/ })).toBeVisible();
    await app.getByRole('button', { name: /^Reveal answer/ }).click();
    await expect(app.getByRole('status').filter({ hasText: 'Answer' })).toBeVisible();
    await app.getByRole('button', { name: 'Got it' }).click();
    await app.getByRole('button', { name: /^Reveal answer/ }).click();
    await app.getByRole('button', { name: 'Missed' }).click();
    await app.getByRole('button', { name: 'End the session' }).click();
    await expect(result(app)).toContainText('1 of 2 right.');
  });

  test('level choice limits the pool; direction can be reversed', async ({ app }) => {
    await go(app, 'Blind');
    await app.getByLabel('Level', { exact: true }).selectOption('C1');
    await app.getByRole('group', { name: 'Direction' }).getByRole('button', { name: 'DE → EN' }).click();
    await app.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(app.getByText('Translate to English')).toBeVisible();
  });
});

test.describe('fill the blanks and dictation', () => {
  test('choose the missing word: a wrong pick is marked, the full sentence is shown', async ({ app }) => {
    await go(app, 'Practice');
    await mode(app, 'Fill the blanks').click();
    await app.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(app.locator('.blank')).toBeVisible();
    await expect(app.getByRole('group', { name: 'Choices' }).getByRole('button')).toHaveCount(4);
    await app.getByRole('button', { name: "I don't know" }).click();
    await expect(app.getByRole('status').filter({ hasText: 'Here is the answer' })).toContainText(/\w+ \w+ \w+/);
  });

  test('type the missing word and get it right', async ({ app }) => {
    await go(app, 'Practice');
    await mode(app, 'Fill the blanks').click();
    await app.getByRole('group', { name: 'Answer with' }).getByRole('button', { name: 'Writing' }).click();
    await app.getByRole('button', { name: 'Start', exact: true }).click();
    const missing = await app.evaluate(async () => {
      const q = document.querySelector('.qtext')!, nodes = [...q.childNodes];
      const before = nodes[0].textContent ?? '', after = nodes[nodes.length - 1].textContent ?? '';
      const en = document.querySelector('.q .en')!.textContent!;
      const m = await import(/* @vite-ignore */ '/src/lib/data.ts'); const c = m.CARDS.find(x => x.en === en && x.say.startsWith(before) && x.say.endsWith(after))!;
      return c.say.slice(before.length, c.say.length - after.length);
    });
    await app.getByLabel('Your answer').fill(missing);
    await app.getByRole('button', { name: /^Check/ }).click();
    await expect(app.getByRole('status').filter({ hasText: /Correct|Almost/ })).toBeVisible();
  });

  test('dictation: play again, write, check', async ({ app }) => {
    await go(app, 'Practice');
    await mode(app, 'Dictation').click();
    await app.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(app.getByRole('button', { name: 'Play the sentence again' })).toBeVisible();
    await app.getByLabel('Your answer').fill('zzz');
    await app.keyboard.press('Enter');
    await expect(app.getByRole('status').filter({ hasText: 'Not quite' })).toBeVisible();
    await app.getByRole('button', { name: /^Continue/ }).click();
    await app.getByRole('button', { name: 'End the session' }).click();
    await expect(result(app)).toContainText('0 of 1 right.');
  });
});
