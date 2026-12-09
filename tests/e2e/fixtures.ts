import { test as base, expect, type Page } from '@playwright/test';

// Every test gets a clean browser profile, fails on console errors, and records any system-voice fallback.
export const test = base.extend<{ app: Page; spoken: () => Promise<string[]> }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.addInitScript(() => {
      localStorage.setItem('deutsch.onboarded', '1'); localStorage.setItem('deutsch.toured', '1');
      (window as any).__spoken = [];
      const orig = window.speechSynthesis?.speak?.bind(window.speechSynthesis);
      if (orig) window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { (window as any).__spoken.push(u.text); orig(u); };
    });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Guten', { timeout: 20_000 });   // the first load of a cold dev server is slow
    await go(page, 'Study');                                              // most tests start on the flashcard setup
    await use(page);
    expect(errors, 'console / page errors').toEqual([]);
  },
  spoken: async ({ app }, use) => { await use(() => app.evaluate(() => (window as any).__spoken as string[])); },
});
export { expect };

type Name = 'Home' | 'Learn' | 'Revise' | 'Practice' | 'Path' | 'Read' | 'Words' | 'Progress' | 'Appearance' | 'Learning' | 'Data' | 'About' | 'Sync' | 'Feedback' | 'Settings' | 'Study' | 'Blind';
// Call sites keep the old screen names: 'Path' and 'Learn' are Study / Course, 'Study' and 'Revise' are Study / Review, 'Blind' is Study / Practice / Translate.
type Step = [group: string, button: string];
const study = (b: string): ['Study', Step] => ['Study', ['Study section', b]];
const library = (b: string): ['Library', Step] => ['Library', ['Library section', b]];
const settings = (b: string): ['Settings', Step] => ['Settings', ['Settings sections', b]];
const WHERE: Record<Name, ['Today' | 'Study' | 'Library' | 'Settings', ...Step[]]> = {
  Home: ['Today'], Progress: ['Today'], Settings: ['Settings'],
  Learn: study('Course'), Path: study('Course'), Revise: study('Review'), Study: study('Review'), Practice: study('Practice'),
  Blind: [...study('Practice'), ['Practice mode', 'Translate']],
  Words: library('Words'), Read: library('Reader'),
  Appearance: settings('Appearance'), Learning: settings('Learning'), Data: settings('Your data'), About: settings('About'), Sync: settings('Sync'), Feedback: settings('Feedback'),
};
/** Open a screen. Settings sits behind the profile button, everything else is in the main navigation. */
export async function go(page: Page, name: Name) {
  const [main, ...steps] = WHERE[name];
  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(bar).toBeVisible();                                      // the app loads in a second step, wait for it
  if (main === 'Settings') {
    await page.getByRole('button', { name: /, switch user$/ }).filter({ visible: true }).click();
    await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
  } else await bar.getByRole('button', { name: main, exact: true }).click();
  for (const [group, button] of steps) await page.getByRole('group', { name: group }).getByRole('button', { name: button, exact: true }).click();
  if (name === 'Study' || name === 'Revise') {                          // most tests use the custom card setup, which is folded under today's session
    const own = page.locator('details.more');
    if (!(await own.evaluate(d => (d as HTMLDetailsElement).open))) await own.locator('summary').click();
  }
  if (name === 'Words') {                                               // on phones the extra filters start folded
    await expect(page.getByRole('group', { name: 'Library section' })).toBeVisible();
    const more = page.locator('.ftoggle');
    if (await more.isVisible() && await more.getAttribute('aria-expanded') !== 'true') await more.click();
  }
  if (name === 'Progress') {
    const all = page.getByRole('button', { name: 'All progress' });
    if (await all.getAttribute('aria-expanded') !== 'true') await all.click();
  }
}
/** Call sites read nav(page, 'Words').click(). */
export const nav = (page: Page, name: Name) => ({ click: () => go(page, name) });
export const startBtn = (page: Page) => page.locator('details.more').getByRole('button', { name: /^Start \d+ cards?$/ });

/** Set the "How many" amount (custom field commits on change). */
export async function setCount(page: Page, n: number) {
  const f = page.getByLabel('Custom amount');
  await f.fill(String(n)); await f.press('Tab');
}
/** Play a whole session, marking each card with the given results. */
export async function playSession(page: Page, marks: boolean[]) {
  for (const ok of marks) {
    await page.getByRole('button', { name: /^Flip card/ }).click();
    await page.getByRole('button', { name: ok ? /Got it/ : /Missed/ }).click();
  }
}
