import { test, expect } from '@playwright/test';
import { go, startBtn } from './fixtures';

test.describe('welcome tour and navigation', () => {
  test('first visit shows the welcome; finishing it sets name, level and goal @smoke', async ({ page }) => {
    await page.goto('/');
    const tour = page.getByRole('dialog');
    await expect(tour.getByRole('heading')).toContainText('Learn German');
    await expect(tour.getByPlaceholder('Your name')).not.toHaveValue('');          // a random Reddit-style name is suggested
    await tour.getByPlaceholder('Your name').fill('Ana');
    await tour.getByRole('button', { name: 'Next' }).click();
    await tour.getByRole('radio', { name: /B1/ }).click();
    await tour.getByRole('button', { name: '20 cards' }).click();
    await tour.getByRole('button', { name: 'Show me around' }).click();
    const guide = page.getByRole('dialog', { name: 'Quick tour' });             // the guided tour follows
    await expect(guide).toContainText('Find your way');
    await guide.getByRole('button', { name: 'Next' }).click();
    await expect(guide).toContainText('Your next step');
    await guide.getByRole('button', { name: 'Skip' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Ana,/ }).first()).toBeVisible();
    await go(page, 'Study');
    await expect(page.getByLabel('Level')).toHaveValue('B1');
    await page.reload();                                                  // seen once, never again
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('skip closes the welcome and Settings can bring it back', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('dialog').getByRole('button', { name: 'Skip' }).click();
    await page.getByRole('dialog', { name: 'Quick tour' }).getByRole('button', { name: 'Skip' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await go(page, 'Learning');
    await page.getByRole('button', { name: 'Show again' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('browser Back walks screens; the Menu button and Esc leave a session', async ({ page }) => {
    await page.addInitScript(() => { localStorage.setItem('deutsch.onboarded', '1'); localStorage.setItem('deutsch.toured', '1'); });
    await page.goto('/');
    await go(page, 'Words');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Library');
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Guten');
    await go(page, 'Study');
    await startBtn(page).click();
    await expect(page.getByText(/^1 of /)).toBeVisible();
    await page.goBack();                                                  // leaves the session, keeps it paused
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Study');
    await page.goForward();
    await expect(page.getByText(/^1 of /)).toBeVisible();
    await page.keyboard.press('Escape');                                  // Esc = Menu
    await go(page, 'Home');
    await expect(page.getByRole('button', { name: /^Resume/ }).first()).toBeVisible();
  });

  test('number keys jump between screens on desktop', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard');
    await page.addInitScript(() => { localStorage.setItem('deutsch.onboarded', '1'); localStorage.setItem('deutsch.toured', '1'); });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Guten');
    await page.keyboard.press('2');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Study');
    await page.keyboard.press('3');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Library');
  });
});
