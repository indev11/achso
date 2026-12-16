// Captures for the landing page: the study card and the three looks. Needs the built app (npm run build, npm run preview).
// usage: node tools/landing-shots.mjs [http://localhost:4173] [msedge]
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const BASE = process.argv[2] ?? 'http://localhost:4173';
const root = fileURLToPath(new URL('..', import.meta.url));
const browser = await chromium.launch({ channel: process.argv[3] });

async function open(width, height, scale, look, theme = 'light') {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, serviceWorkers: 'block' });
  await ctx.addInitScript(([l, t]) => { localStorage.setItem('deutsch.onboarded', '1'); localStorage.setItem('deutsch.toured', '1'); localStorage.setItem('deutsch.theme', t); localStorage.setItem('deutsch.look', l); }, [look, theme]);
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 60_000 });
  const shot = async path => {
    await page.addStyleTag({ content: '*{animation:none!important;transition:none!important}' });
    await page.waitForTimeout(700);
    await page.screenshot({ path: root + path });
    console.log('saved', path);
  };
  return { page, shot };
}

const card = await open(1280, 800, 2, 'bauhaus');
const pg = card.page;
await pg.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Study', exact: true }).first().click();
const clip = { x: 380, y: 100, width: 800, height: 520 };
let found = '';
for (const idx of [2, 3]) {
  await pg.locator('button.uh').nth(idx).click();
  await pg.getByRole('button', { name: /^Learn \d+ cards$/ }).first().click();
  await pg.waitForTimeout(900);
  const front = await pg.locator('.paper').first().innerText();
  for (let i = 0; i < 12; i++) {
    await pg.keyboard.press('Space'); await pg.waitForTimeout(350);
    const t = (await pg.locator('.paper').first().innerText()).trim();
    console.log(JSON.stringify(t.slice(0,40))); if (/(^|\s)(der|die|das)\s+[A-ZÄÖÜ]/.test(t)) { found = t; break; }
    await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(350);
  }
  if (found) break;
  await pg.getByRole('button', { name: 'Menu' }).first().click().catch(() => {});
  await pg.waitForTimeout(500);
}
console.log('noun card:', found.replace(/\s+/g, ' ').slice(0, 80));
await pg.addStyleTag({ content: '*{animation:none!important;transition:none!important}' });
await pg.waitForTimeout(700);
await pg.screenshot({ path: root + 'landing/img/card-back.png', clip });
await pg.keyboard.press('Space'); await pg.waitForTimeout(500);
await pg.screenshot({ path: root + 'landing/img/card-front.png', clip });

for (const look of ['bauhaus', 'schwarzwald', 'nordlicht']) {
  const p = await open(390, 844, 2, look, look === 'bauhaus' ? 'light' : 'dark');
  await p.shot(`landing/img/look-${look}.png`);
}
await browser.close();
