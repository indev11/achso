// Drives the installed Android app on an emulator or phone (adb) through its web view. Run in CI by mobile.yml.
import { _android } from '@playwright/test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';

const PKG = 'io.github.indev11.achso';
const [device] = await _android.devices();
assert(device, 'no Android device or emulator');
await device.shell(`am force-stop ${PKG}`);
await device.shell(`am start -W -n ${PKG}/.MainActivity`);
const page = await (await device.webView({ pkg: PKG }, { timeout: 120_000 })).page();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
try {
  // first start: the welcome can be skipped, then Today appears
  await page.getByRole('button', { name: /skip/i }).first().click({ timeout: 60_000 }).catch(() => {});
  await page.getByRole('heading', { level: 1 }).filter({ hasText: /Guten|Hallo/ }).waitFor({ timeout: 60_000 });
  // the three-step tour covers the screen until skipped
  await page.getByRole('button', { name: /skip/i }).first().click({ timeout: 15_000 }).catch(() => {});
  await page.screenshot({ path: 'android-today.png' });
  assert(await page.evaluate(() => window.Capacitor?.getPlatform() === 'android'), 'not running as the Android app');
  assert.equal(await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Live', exact: true }).count(), 0, 'Windows-only Live tab shown on a phone');
  // the course audio is inside the app
  const clip = readdirSync('public/audio/de')[0];
  assert(await page.evaluate(async f => { const r = await fetch('audio/de/' + f); return r.ok && (await r.arrayBuffer()).byteLength > 1000; }, clip), 'bundled audio does not load');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Library', exact: true }).first().click();
  await page.getByRole('heading', { level: 1, name: 'Library' }).waitFor();
  await page.screenshot({ path: 'android-library.png' });
  // Android's back button walks back instead of closing the app
  await device.shell('input keyevent 4');
  await page.getByRole('heading', { level: 1 }).filter({ hasText: /Guten|Hallo/ }).waitFor({ timeout: 20_000 });
  // the link in the computer's QR code opens the app, which asks before pairing
  const asked = new Promise((ok, no) => { setTimeout(() => no(new Error('the pairing link asked nothing')), 30_000); page.once('dialog', d => { ok(d.message()); d.dismiss(); }); });
  await device.shell(`am start -a android.intent.action.VIEW -d achso://pair/AAAAA-AAAAA-AAAAA-AAAAA-AAAAAA ${PKG}`);
  assert.match(await asked, /Pair this phone/);
  assert.deepEqual(errors, [], 'page errors');
  console.log('Android smoke test passed');
} finally {
  await page.screenshot({ path: 'android-last.png' }).catch(() => {});
  await device.close();
}
