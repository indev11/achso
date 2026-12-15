// Takes the screenshots in the README and on the landing page. Needs the dev server (npm run dev).
// usage: node tools/shots.mjs [http://localhost:5173] [msedge]
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const BASE = process.argv[2] ?? 'http://localhost:5173';
const root = fileURLToPath(new URL('..', import.meta.url));
const browser = await chromium.launch({ channel: process.argv[3] });

async function open(width, height, scale = 1) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
  await ctx.addInitScript(() => { localStorage.setItem('deutsch.onboarded', '1'); localStorage.setItem('deutsch.toured', '1'); localStorage.setItem('deutsch.theme', 'light'); localStorage.setItem('deutsch.look', 'bauhaus'); });
  const page = await ctx.newPage();
  const home = async () => { await page.goto(BASE); await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 60_000 }); };
  const nav = n => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: n, exact: true }).first().click();
  const pick = n => page.getByRole('button', { name: n, exact: true }).first().click();
  const shot = async path => {
    await page.addStyleTag({ content: '*{animation:none!important;transition:none!important}' });
    await page.waitForTimeout(700);
    await page.screenshot({ path: root + path, ...(path.endsWith('.jpg') ? { quality: 84 } : {}) });
    console.log('saved', path);
  };
  const reader = async () => { await home(); await nav('Library'); await pick('Reader'); await page.getByRole('button', { name: 'Anna und der Hund, A2' }).click(); };
  await home();
  return { page, home, nav, pick, shot, reader };
}

const desk = await open(1280, 800);
await desk.shot('docs/img/home-desktop.png');
await desk.nav('Study'); await desk.pick('Course'); await desk.shot('docs/img/learn-path.png');
await desk.home(); await desk.nav('Study'); await desk.pick('Practice'); await desk.pick('Translate'); await desk.pick('Start'); await desk.shot('docs/img/practice.png');
await desk.reader(); await desk.shot('docs/img/reader.png');

const wide = await open(1280, 800, 1.5);
await wide.shot('landing/img/home.jpg');

const phone = await open(390, 844, 2);
await phone.shot('docs/img/phone-home.png');
await phone.reader(); await phone.shot('docs/img/phone-reader.png');
await browser.close();
