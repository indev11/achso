import { test, expect, nav, go } from './fixtures';
import type { Page } from '@playwright/test';

// the card on screen, read from the saved session through the dev server's own data module
const current = (app: Page) => app.evaluate(async () => {
  const s = JSON.parse(localStorage.getItem('deutsch.s.u1')!), m = await import(/* @vite-ignore */ '/src/lib/data.ts'), c = m.BY[s.q[0]];
  return { say: c.say as string, en: c.en as string, toEn: s.dir === 'target-en' };
});
async function runTest(app: Page, right: boolean) {
  await app.getByRole('button', { name: 'Take the test' }).click();
  const total = +((await app.getByText(/^1 of \d+$/).innerText()).split(' of ')[1]);
  for (let i = 0; i < total; i++) {
    const c = await current(app);
    await app.getByLabel('Your answer').fill(right ? (c.toEn ? c.en : c.say) : 'zzzzzz');
    await app.keyboard.press('Enter');
    await app.keyboard.press('Enter');                                  // continue with the suggested mark
  }
}

test.describe('course path', () => {
  test('a unit shows its grammar note and words; passing the test marks it done @smoke', async ({ app }) => {
    await nav(app, 'Path').click();
    await expect(app.getByRole('heading', { name: 'Start here: sounds and letters' })).toBeVisible();
    await expect(app.getByText(/0 of \d+ units passed/)).toBeVisible();
    await runTest(app, true);
    await expect(app.getByText(/Unit passed with \d+%/)).toBeVisible();
    await app.getByRole('button', { name: 'Back to the course path' }).click();
    await expect(app.getByText(/1 of \d+ units passed/)).toBeVisible();
    await expect(app.getByText(/^Best \d+%$/)).toBeVisible();
    await expect(app.getByRole('heading', { name: 'Greetings, and du or Sie' })).toBeVisible();       // the next unit opens by itself
    await app.getByRole('button', { name: /Unit 1: Start here/ }).click();               // open it again: passing the test ticked every step
    await expect(app.locator('.stepc.ok')).toHaveCount(3);
    await app.getByRole('button', { name: /Unit 1: Start here/ }).click();
  });

  test('a failed test needs another try', async ({ app }) => {
    await nav(app, 'Path').click();
    await runTest(app, false);
    await expect(app.getByText(/You need 80% to pass/)).toBeVisible();
    await app.getByRole('button', { name: 'Back to the course path' }).click();
    await expect(app.getByText(/0 of \d+ units passed/)).toBeVisible();
  });

  test('Learn runs a normal flip session on the unit cards', async ({ app }) => {
    await nav(app, 'Path').click();
    await app.getByRole('button', { name: /^Learn \d+ cards/ }).click();
    await expect(app.getByText(/^1 of \d+$/)).toBeVisible();
    await expect(app.getByRole('button', { name: /^Flip card/ })).toBeVisible();
  });
});

// the settings panel is open by default on wide screens and closed on phones
const panel = async (app: Page) => { const p = app.getByRole('complementary', { name: 'Reading settings' }); if (!(await p.isVisible())) await app.getByRole('button', { name: 'Reading settings' }).click(); await expect(p).toBeVisible(); };

const closePanel = async (app: Page) => { const d = app.getByRole('button', { name: 'Done' }); if (await d.isVisible()) await d.click(); };   // on a phone the panel covers the text

// a one-page PDF with two paragraphs (pdf.js rebuilds the missing cross-reference table)
const tinyPdf = () => {
  const text = 'BT /F1 12 Tf 72 700 Td 14 TL (Ich habe einen Hund.) Tj T* (Er heisst Max.) Tj 0 -40 Td (Wir gehen in den Park.) Tj ET';
  return Buffer.from(`%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length ${text.length}>>stream
${text}
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R/Size 6>>
%%EOF`);
};

test.describe('reader', () => {
  test('open a starter story: twin text, word meaning, pages remember where you stopped @smoke', async ({ app }) => {
    await nav(app, 'Read').click();
    await app.getByRole('button', { name: 'Anna und der Hund, A1' }).click();
    await expect(app.getByText('Das ist Anna.')).toBeVisible();
    await expect(app.getByText(/This is Anna\./)).toBeVisible();                 // paragraph translation, clustered under the text
    await panel(app);
    await app.getByRole('group', { name: 'Translation' }).getByRole('button', { name: 'Off' }).click();
    await expect(app.getByText('This is Anna.')).toHaveCount(0);
    await closePanel(app);
    await app.locator('.w', { hasText: /^Hund$/ }).first().click();
    const gloss = app.getByRole('dialog', { name: 'Word meaning' });
    await expect(gloss).toContainText('der Hund'); await expect(gloss).toContainText('dog');
    await gloss.getByRole('button', { name: 'Star to study' }).click();
    await expect(gloss.getByRole('button', { name: 'Starred' })).toBeVisible();
    await gloss.getByRole('button', { name: 'Close' }).click();
    await app.getByRole('button', { name: 'Next page' }).click();
    await expect(app.getByText(/^Page 2 of 2$/)).toBeVisible();
    await app.getByRole('button', { name: 'All books' }).click();
    await app.getByRole('button', { name: 'Anna und der Hund, A1' }).click();
    await expect(app.getByText(/^Page 2 of 2$/)).toBeVisible();
  });

  test('the same story exists at another level', async ({ app }) => {
    await nav(app, 'Read').click();
    await app.getByRole('button', { name: 'Anna und der Hund, A2' }).click();
    await expect(app.getByText(/seit zwei Jahren/)).toBeVisible();
  });

  test('difficulty meter and highlighting of unfamiliar words', async ({ app }) => {
    await nav(app, 'Read').click();
    await app.getByRole('button', { name: 'Ein Tag in Berlin, B1' }).click();
    await panel(app);
    await expect(app.getByRole('complementary', { name: 'Reading settings' })).toContainText(/\d+% of the words/);
    await app.getByLabel('Highlight unfamiliar words').check();
    await expect(app.locator('.w.hl').first()).toBeVisible();
  });

  test('add a PDF with real text and read it', async ({ app }) => {
    await nav(app, 'Read').click();
    await app.locator('#bf').setInputFiles({ name: 'buch.pdf', mimeType: 'application/pdf', buffer: tinyPdf() });
    await app.getByRole('button', { name: 'Add to my books' }).click();
    await expect(app.getByText('Added "buch".')).toBeVisible({ timeout: 20_000 });
    await app.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(app.getByText('Ich habe einen Hund. Er heisst Max.')).toBeVisible();
    await expect(app.getByText('Wir gehen in den Park.')).toBeVisible();
  });

  test('add your own book with a translation, read it, delete it @smoke', async ({ app }) => {
    await nav(app, 'Read').click();
    await expect(app.locator('#bf')).toBeVisible();                    // the add panel is open while the shelf is empty
    await app.locator('#bf').setInputFiles({ name: 'mein-buch.txt', mimeType: 'text/plain', buffer: Buffer.from('Ich habe einen Hund. Er heißt Max.\n\nWir gehen in den Park.') });
    await app.locator('#tf').setInputFiles({ name: 'my-book.txt', mimeType: 'text/plain', buffer: Buffer.from('I have a dog. He is called Max.\n\nWe go to the park.') });
    await app.getByRole('button', { name: 'Add to my books' }).click();
    await expect(app.getByText('Added "mein-buch".')).toBeVisible();
    await expect(app.getByText(/3 sentences · about .* · with translation/)).toBeVisible();
    await app.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(app.getByText('Wir gehen in den Park.')).toBeVisible();
    await expect(app.getByText('We go to the park.')).toBeVisible();
    await app.getByRole('button', { name: 'All books' }).click();
    app.once('dialog', d => d.accept());
    await app.getByRole('button', { name: 'Delete mein-buch' }).click();
    await expect(app.getByText('Nothing here yet.')).toBeVisible();
  });

  test('free book sources link out safely', async ({ app }) => {
    await nav(app, 'Read').click();
    const a = app.getByRole('link', { name: 'Project Gutenberg, German' });
    await expect(a).toHaveAttribute('href', /gutenberg\.org/);
    await expect(a).toHaveAttribute('rel', /noopener/);
  });
});

test.describe('app updates', () => {
  test('Settings shows the version, the check and what is new', async ({ app }) => {
    await nav(app, 'About').click();
    await expect(app.getByText('Version')).toBeVisible();
    await app.getByRole('button', { name: 'Check for updates' }).click();
    await expect(app.getByRole('status').filter({ hasText: /dev server|latest|new version/ })).toBeVisible();
    await app.getByText("What's new").click();
    await expect(app.getByText('Course path with unit lessons and tests')).toBeVisible();
  });
});

test.describe('reader controls', () => {
  test('translation styles, listening speed and text size from the side panel @smoke', async ({ app }) => {
    await nav(app, 'Read').click();
    await app.getByRole('button', { name: 'Anna und der Hund, A1' }).click();
    await panel(app);
    const tr = app.getByRole('group', { name: 'Translation' });
    await tr.getByRole('button', { name: 'Sentences' }).click();
    await expect(app.locator('.sent .en').first()).toHaveText('This is Anna.');
    await tr.getByRole('button', { name: 'Words' }).click();
    await expect(app.locator('.w.iw').first()).toBeVisible();                   // small meanings above known words
    await tr.getByRole('button', { name: 'Paragraph' }).click();
    await app.getByRole('group', { name: 'Speed presets' }).getByRole('button', { name: '0.8×' }).click();
    expect(await app.evaluate(() => JSON.parse(localStorage.getItem('deutsch.u.u1')!).set.rate)).toBe(0.8);
    const size = () => app.locator('.book2').evaluate(e => parseFloat(getComputedStyle(e).fontSize));
    const before = await size();
    await app.getByRole('button', { name: 'Larger text' }).click();
    expect(await size()).toBeGreaterThan(before);
    await closePanel(app);
    await app.getByRole('button', { name: 'Translate this sentence' }).first().click();
    await expect(app.locator('.inl').first()).toHaveText('This is Anna.');
  });
});
