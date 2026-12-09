import { test, expect, go, startBtn, setCount, playSession } from './fixtures';

const h1 = (p: import('@playwright/test').Page) => p.getByRole('heading', { level: 1 });
const main = (p: import('@playwright/test').Page) => p.getByRole('navigation', { name: 'Main' });

test.describe('simpler navigation', () => {
  test('three destinations, and nothing else in the chrome @smoke', async ({ app }) => {
    await expect(main(app).getByRole('button')).toHaveText(['Today', 'Study', 'Library']);
    for (const name of [/^Switch to .* mode$/, /^Zoom /, 'Full screen', /sidebar labels$/, 'More'])
      await expect(app.getByRole('button', { name })).toHaveCount(0);
    await expect(app.locator('footer')).toHaveCount(0);
  });

  test('every old screen is still reachable @smoke', async ({ app }) => {
    for (const [dest, group, section] of [
      ['Study', 'Study section', 'Course'], ['Study', 'Study section', 'Review'], ['Study', 'Study section', 'Practice'],
      ['Library', 'Library section', 'Words'], ['Library', 'Library section', 'Reader'],
    ]) {
      await main(app).getByRole('button', { name: dest, exact: true }).click();
      await app.getByRole('group', { name: group }).getByRole('button', { name: section, exact: true }).click();
      await expect(h1(app)).toHaveText(dest);
    }
    await go(app, 'Words');
    await app.getByLabel('Test yourself').selectOption('target');
    await expect(app.getByRole('button', { name: 'Uncover German' }).first()).toBeVisible();
    await go(app, 'Home');
    await app.getByRole('button', { name: 'All progress' }).click();
    await expect(app.getByRole('img', { name: 'Activity over the last year' })).toBeVisible();
    await app.getByRole('button', { name: /^Me,/ }).click();
    await app.getByRole('menuitem', { name: 'Settings', exact: true }).click();
    await expect(h1(app)).toHaveText('Settings');
  });

  test('Today has a level picker but no language picker', async ({ app }) => {
    await go(app, 'Home');
    await expect(app.getByLabel('Level', { exact: true })).toBeVisible();
    await expect(app.getByLabel('Language you are learning')).toHaveCount(0);
    await go(app, 'Study');
    await expect(app.getByLabel('Language you are learning')).toHaveCount(0);
  });

  test("Today's session: what is due first, then new cards", async ({ app }) => {
    await setCount(app, 2);
    await startBtn(app).click();
    await playSession(app, [true, true]);
    await go(app, 'Home');
    await expect(app.getByRole('heading', { name: '8 new' })).toBeVisible();      // both cards come back tomorrow
    await app.evaluate(() => { const k = 'deutsch.u.u1', s = JSON.parse(localStorage.getItem(k)!); for (const c of Object.values(s.cards) as { due?: number }[]) c.due = 0; localStorage.setItem(k, JSON.stringify(s)); });
    await app.reload();
    await expect(app.getByRole('heading', { name: '2 cards to review and 8 new' })).toBeVisible();
    await app.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(app.getByText('1 of 10')).toBeVisible();
  });

  test('keyboard: digits switch, Escape goes back, Enter runs the main action, ? shows the keys', async ({ app, isMobile }) => {
    test.skip(isMobile, 'keyboard');
    await go(app, 'Home');
    await app.locator('body').click({ position: { x: 5, y: 400 } });
    await app.keyboard.press('3');
    await expect(h1(app)).toHaveText('Library');
    await app.keyboard.press('Escape');
    await expect(h1(app)).toContainText('Guten');
    await app.keyboard.press('?');
    const help = app.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(help).toBeVisible();
    await app.keyboard.press('Escape');
    await expect(app.locator('dialog.help')).toHaveCount(0);   // gone from the page, not just closed: only then do keys work again
    await app.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await app.keyboard.press('Enter');
    await expect(app.getByText('1 of 10')).toBeVisible();                // the main action on Today is the daily session
  });

  test('Escape closes a book or a drill without also leaving the screen', async ({ app, isMobile }) => {
    test.skip(isMobile, 'keyboard');
    await go(app, 'Read');
    await app.getByRole('button', { name: 'Anna und der Hund, A1' }).click();
    await expect(app.getByText('Das ist Anna.')).toBeVisible();
    await app.keyboard.press('Escape');
    await expect(app.getByRole('button', { name: 'Anna und der Hund, A1' })).toBeVisible();
    await expect(h1(app)).toHaveText('Library');
    await go(app, 'Blind');
    await app.getByRole('button', { name: 'Start', exact: true }).click();
    await app.getByRole('button', { name: 'End the session' }).focus();
    await app.keyboard.press('Escape');
    await expect(app.getByRole('button', { name: 'Change setup' })).toBeVisible();
    await expect(h1(app)).toHaveText('Study');
  });

  test('targets in the main navigation and the profile button are at least 44 px', async ({ app }) => {
    const targets = [...await main(app).getByRole('button').all(), app.getByRole('button', { name: /^Me,/ })];
    for (const t of targets) {
      const b = (await t.boundingBox())!;
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
    }
  });
});
