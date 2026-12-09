import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, nav, startBtn, setCount } from './fixtures';

// axe must not sample a page that is mid-animation (half-transparent text fails contrast)
const settled = (p: Page) => p.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));   // the looping logo never settles

const TABS = ['Home', 'Study', 'Blind', 'Path', 'Read', 'Words', 'Progress', 'Settings'] as const;

for (const theme of ['dark', 'oled', 'grey', 'light'] as const) {
  test.describe(`accessibility, ${theme} @a11y`, () => {
    test.beforeEach(async ({ app }) => {
      if (theme !== 'dark') {
        await nav(app, 'Appearance').click();
        await app.getByRole('group', { name: 'Theme' }).getByRole('button', { name: { oled: 'OLED', grey: 'Grey', light: 'Light' }[theme], exact: true }).click();
        await expect(app.locator('html')).toHaveAttribute('data-theme', theme);
        await nav(app, 'Study').click();
      }
    });

    for (const tab of TABS) {
      test(`${tab} tab has no serious or critical violations`, async ({ app }) => {
        await nav(app, tab).click();
        await settled(app);
        const r = await new AxeBuilder({ page: app }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
        const bad = r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
        expect(bad).toEqual([]);
      });
    }

    test('study session (front and back of the card) has no violations', async ({ app }) => {
      await setCount(app, 2);
      await startBtn(app).click();
      for (const flipped of [false, true]) {
        if (flipped) await app.getByRole('button', { name: /^Flip card/ }).click();
        await settled(app);
        const r = await new AxeBuilder({ page: app }).withTags(['wcag2a', 'wcag2aa']).analyze();
        const bad = r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
        expect(bad, flipped ? 'back' : 'front').toEqual([]);
      }
    });

    test('user menu and cover mode have no violations', async ({ app }) => {
      await app.getByRole('button', { name: /^Me,/ }).click();
      await settled(app);
      let r = await new AxeBuilder({ page: app }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
      await app.keyboard.press('Escape');
      await nav(app, 'Words').click();
      await app.getByLabel('Test yourself').selectOption('target');
      await settled(app);
      r = await new AxeBuilder({ page: app }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
    });
  });
}
