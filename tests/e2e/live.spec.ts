import { test as plain, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// The desktop-only features, driven through a stand-in for the Windows side: it records what was asked and lets the test send events.
async function fake(page: Page, ready = true) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(ready => {
    localStorage.setItem('deutsch.onboarded', '1'); localStorage.setItem('deutsch.toured', '1');
    const on: Record<string, ((p: unknown) => void)[]> = {};
    const w = window as any;
    w.__calls = []; w.__sent = [];
    w.__fire = (e: string, p: unknown) => (on[e] ?? []).forEach(f => f(p));
    const info = { ready, running: false, downloading: false, download: 480_000_000, taken_keys: ['E'] };
    w.__LIVE_TEST__ = {
      async invoke(cmd: string, args?: unknown) {
        w.__calls.push([cmd, args]);
        if (cmd === 'live_info') return { ...info };
        if (cmd === 'models_download') { w.__fire('models-progress', 240_000_000); await new Promise(r => setTimeout(r, 600)); info.ready = true; }
        if (cmd === 'lens_image') { const b = new ArrayBuffer(8 + 400 * 200 * 4), v = new DataView(b); v.setUint32(0, 400, true); v.setUint32(4, 200, true); return b; }
        if (cmd === 'lens_read') return [{ text: 'Der Hund schläft.', x: 40, y: 40, width: 200, height: 24 }];
        return null;
      },
      async listen(e: string, f: (p: unknown) => void) { (on[e] ??= []).push(f); return () => {}; },
      async emitTo(to: string, e: string, p: unknown) { w.__sent.push([to, e, JSON.parse(JSON.stringify(p ?? null))]); },
      async translate(de: string) { return 'EN: ' + de; },
    };
  }, ready);
  return errors;
}
const called = (page: Page) => page.evaluate(() => (window as any).__calls.map((c: unknown[]) => c[0]) as string[]);
const sent = (page: Page, to: string) => page.evaluate(to => (window as any).__sent.filter((s: unknown[]) => s[0] === to).map((s: any[]) => s[2]), to);
const fire = (page: Page, e: string, p: unknown) => page.evaluate(([e, p]) => (window as any).__fire(e, p), [e, p] as const);
const main = (page: Page) => page.getByRole('navigation', { name: 'Main' });

async function openLive(page: Page, ready = true) {
  const errors = await fake(page, ready);
  await page.goto('/');
  await main(page).getByRole('button', { name: 'Live', exact: true }).click({ timeout: 20_000 });
  return errors;
}

plain.describe('live captions', () => {
  plain.skip(({ isMobile }) => !!isMobile, 'Windows desktop feature');

  plain('is a fourth place in the desktop app, and starts and stops captions @smoke', async ({ page }) => {
    const errors = await openLive(page);
    await expect(main(page).getByRole('button')).toHaveText(['Today', 'Live', 'Study', 'Library']);
    await page.getByRole('button', { name: 'Start captions' }).click();
    await expect(page.getByRole('button', { name: 'Stop captions' })).toBeVisible();
    expect(await called(page)).toEqual(expect.arrayContaining(['overlay_open', 'live_start']));
    await page.getByRole('button', { name: 'Stop captions' }).click();
    await expect(page.getByRole('button', { name: 'Start captions' })).toBeVisible();
    expect(await called(page)).toEqual(expect.arrayContaining(['live_stop', 'overlay_close']));
    expect(errors).toEqual([]);
  });

  plain('translates finished sentences, feeds the overlay and keeps a transcript', async ({ page }) => {
    await openLive(page);
    await page.getByRole('button', { name: 'Start captions' }).click();
    await fire(page, 'caption', { text: 'Der Hund', done: false });
    await fire(page, 'caption', { text: 'Der Hund schläft.', done: true });
    const log = page.getByRole('list', { name: 'This session' });
    await expect(log).toContainText('Der Hund schläft.');
    await expect(log).toContainText('EN: Der Hund schläft.');
    const last = (await sent(page, 'overlay')).at(-1);
    expect(last.lines.at(-1).en).toBe('EN: Der Hund schläft.');
    expect(last.lines.at(-1).pieces.find((p: any) => p.t === 'Hund').word).toBe(true);
    const down = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save transcript' }).click();
    expect((await down).suggestedFilename()).toMatch(/\.txt$/);
  });

  plain('a word clicked in the transcript is explained, the overlay toolbar adjusts the captions, and study data is left alone', async ({ page }) => {
    await openLive(page);
    const study = () => page.evaluate(() => localStorage.getItem('deutsch.u.u1'));
    const before = await study();
    await page.getByRole('button', { name: 'Start captions' }).click();
    await fire(page, 'caption', { text: 'Xylquorp schläft.', done: true });
    await page.getByRole('list', { name: 'This session' }).getByRole('button', { name: 'Xylquorp' }).click();
    await expect(page.getByRole('dialog', { name: /Word:/ })).toContainText('EN: Xylquorp');
    await page.getByRole('button', { name: 'Close word' }).click();
    await expect(page.getByRole('dialog', { name: /Word:/ })).toHaveCount(0);
    await fire(page, 'overlay-action', { type: 'size', by: 2 });
    await expect.poll(async () => (await sent(page, 'overlay')).at(-1).size).toBe(32);
    await fire(page, 'overlay-action', { type: 'english' });
    await expect.poll(async () => (await sent(page, 'overlay')).at(-1).mode).toBe('de');
    await fire(page, 'overlay-action', { type: 'app' });
    await expect.poll(() => called(page)).toContain('app_show');
    expect(await study()).toBe(before);
  });

  plain('asks for the language models before the first start, and shows the download', async ({ page }) => {
    await openLive(page, false);
    await expect(page.getByRole('button', { name: 'Start captions' })).toBeDisabled();
    await page.getByRole('button', { name: 'Download 480 MB' }).click();
    await expect(page.getByRole('progressbar', { name: 'Model download' })).toHaveAttribute('value', '240000000');
    await expect(page.getByRole('button', { name: 'Start captions' })).toBeEnabled();
  });

  for (const theme of ['dark', 'light']) {
    plain(`the Live page passes the accessibility check, ${theme}; a key another program holds is named`, async ({ page }) => {
      await page.addInitScript(t => localStorage.setItem('deutsch.theme', t), theme);
      await openLive(page);
      await expect(page.getByText('Taken by another program')).toBeVisible();
      const check = async () => {
        await page.waitForTimeout(900);           // the entrance animation fades text in; measure it settled
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
        expect(r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id}: ${v.nodes[0].target}`)).toEqual([]);
      };
      await check();
    });
  }

  plain('overlay window: shows what it is sent, hides English on request, has a toolbar under the mouse, and never touches saved data @smoke', async ({ page }) => {
    const errors = await fake(page);
    await page.goto('/#overlay');
    await expect.poll(() => page.evaluate(() => (window as any).__sent.length), { timeout: 20_000 }).toBeGreaterThan(0);
    const view = { listening: true, mode: 'both', size: 30, bg: 0.8, reveal: false, card: null, partial: 'und dann',
      lines: [{ id: 1, en: 'The dog sleeps.', pieces: [{ t: 'Der', word: true }, { t: ' ' }, { t: 'Hund', word: true }, { t: ' schläft.' }] }] };
    await fire(page, 'overlay-view', view);
    await expect(page.getByText('The dog sleeps.')).toBeVisible();
    await expect(page.getByText('und dann')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause or play the video' })).toHaveCount(0);   // the toolbar is for the mouse only
    await fire(page, 'overlay-view', { ...view, mode: 'de' });
    await expect(page.getByText('The dog sleeps.')).toHaveCount(0);
    await fire(page, 'overlay-hover', true);
    await page.getByRole('button', { name: 'Pause or play the video' }).click();
    expect(await called(page)).toContain('media_toggle');
    await page.getByRole('button', { name: 'Larger text' }).click();
    expect((await sent(page, 'main')).at(-1)).toEqual({ type: 'size', by: 2 });
    await page.getByRole('button', { name: 'Hund' }).click();
    expect((await sent(page, 'main')).at(-1)).toEqual({ type: 'word', word: 'Hund' });
    await fire(page, 'overlay-view', { ...view, card: { de: 'der Hund', en: 'dog', forms: 'plural: die Hunde' } });
    await page.getByRole('button', { name: 'Hear' }).click();
    expect((await sent(page, 'main')).at(-1)).toEqual({ type: 'hear' });
    expect(await called(page)).toContain('overlay_box');
    expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('deutsch.u') || k.startsWith('deutsch.profiles')))).toEqual([]);
    expect(errors).toEqual([]);
  });

  plain('lens window: drag a box, English appears over the German, Escape closes', async ({ page }) => {
    const errors = await fake(page);
    await page.goto('/#lens');
    await expect(page.getByText('Drag a box around German text')).toBeVisible({ timeout: 20_000 });
    await page.mouse.move(20, 20); await page.mouse.down(); await page.mouse.move(900, 500, { steps: 5 }); await page.mouse.up();
    await expect.poll(async () => (await sent(page, 'main')).at(-1)).toEqual({ type: 'lines', texts: ['Der Hund schläft.'] });
    await fire(page, 'lens-view', { lines: [{ en: 'The dog sleeps.', pieces: [{ t: 'Der', word: true }, { t: ' ' }, { t: 'Hund', word: true }, { t: ' schläft.' }] }], card: null });
    const line = page.getByRole('button', { name: /The dog sleeps|Der Hund schläft/ }).first();
    await expect(line).toHaveText('The dog sleeps.');
    await line.hover();
    await expect(line).toHaveText('Der Hund schläft.');
    await line.click();
    await page.getByRole('button', { name: 'Hund', exact: true }).click();
    expect((await sent(page, 'main')).at(-1)).toEqual({ type: 'word', word: 'Hund' });
    await page.keyboard.press('Escape');
    await expect.poll(() => called(page)).toContain('lens_close');
    expect(errors).toEqual([]);
  });
});
