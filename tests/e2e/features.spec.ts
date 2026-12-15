import { readFileSync, writeFileSync } from 'node:fs';
import { test, expect, nav, go, startBtn, setCount, playSession } from './fixtures';

test.describe('pause, resume, undo and stars', () => {
  test('pause keeps the session; it survives a reload and resumes where it stopped @smoke', async ({ app }) => {
    await setCount(app, 5);
    await startBtn(app).click();
    await playSession(app, [true]);
    await app.getByRole('button', { name: 'Menu' }).click();
    await nav(app, 'Home').click();
    await expect(app.getByRole('heading', { name: '4 cards left in your session' })).toBeVisible();
    await app.reload();
    await expect(app.getByRole('heading', { name: '4 cards left in your session' })).toBeVisible();
    await app.getByRole('button', { name: 'Resume', exact: true }).click();
    await expect(app.getByText('2 of 5')).toBeVisible();
  });

  test('a paused session can be discarded', async ({ app }) => {
    await setCount(app, 3);
    await startBtn(app).click();
    await app.getByRole('button', { name: 'Menu' }).click();
    await nav(app, 'Home').click();
    await app.getByRole('button', { name: 'Discard' }).click();
    await expect(app.getByRole('button', { name: /^Resume/ })).toHaveCount(0);
    await nav(app, 'Study').click();
    await expect(startBtn(app)).toBeVisible();
  });

  test('undo takes back a mis-tap and shows the same card again @smoke', async ({ app }) => {
    await setCount(app, 3);
    await startBtn(app).click();
    await expect(app.getByRole('button', { name: 'Undo last answer' })).toBeDisabled();
    const first = await app.locator('.face.front').innerText();
    await playSession(app, [false]);
    await expect(app.getByText('2 of 4')).toBeVisible();                // the missed card was put back in the queue
    await app.getByRole('button', { name: 'Undo last answer' }).click();
    await expect(app.getByText('1 of 3')).toBeVisible();
    expect(await app.locator('.face.front').innerText()).toBe(first);
    const cards = await app.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('deutsch.u.u1')!).cards).length);
    expect(cards).toBe(0);                                              // the missed answer was fully taken back
  });

  test('star a card while studying, then practise only starred cards', async ({ app }) => {
    await setCount(app, 2);
    await startBtn(app).click();
    await app.getByRole('button', { name: /^Flip card/ }).click();
    await app.getByRole('button', { name: /Star this card/ }).click();
    await expect(app.getByRole('button', { name: 'Remove star' })).toBeVisible();
    await app.getByRole('button', { name: 'Menu' }).click();
    await nav(app, 'Revise').click();
    await app.getByLabel('Cards', { exact: true }).selectOption('starred');
    await startBtn(app).click();
    await expect(app.getByText('1 of 1')).toBeVisible();
  });

  test('the brand takes you home', async ({ app, isMobile }) => {
    test.skip(isMobile, 'phones have no brand bar: the Today tab goes home');
    await nav(app, 'Progress').click();
    await app.getByRole('button', { name: 'Achso, home' }).click();
    await expect(app.getByRole('heading', { level: 1 })).toContainText('Guten');
  });
});

test.describe('saving progress', () => {
  test('daily goal shows on the dashboard', async ({ app }) => {
    await nav(app, 'Learning').click();
    await app.getByLabel('Daily goal').selectOption('10');
    await nav(app, 'Home').click();
    await expect(app.getByText('Goal: 10 cards')).toBeVisible();
    await nav(app, 'Learning').click();
    await app.getByLabel('Daily goal').selectOption('0');
    await nav(app, 'Home').click();
    await expect(app.getByText(/^Goal:/)).toHaveCount(0);
  });

  test('download a backup of all users and restore it @smoke', async ({ app }, testInfo) => {
    await setCount(app, 2);
    await startBtn(app).click();
    await playSession(app, [true, true]);
    await nav(app, 'Data').click();
    const [dl] = await Promise.all([app.waitForEvent('download'), app.getByRole('button', { name: /^Download backup/ }).click()]);
    expect(dl.suggestedFilename()).toMatch(/^lrq-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const file = testInfo.outputPath('backup.json'); await dl.saveAs(file);
    const json = JSON.parse(readFileSync(file, 'utf8'));
    expect(json.version).toBe(2); expect(Object.keys(json.data)).toHaveLength(1);
    app.once('dialog', d => d.accept());                                  // reset
    await app.getByRole('button', { name: /^Reset .*progress$/ }).click();
    await nav(app, 'Progress').click();
    await expect(app.getByRole('heading', { name: /0 cards in the last year/ })).toBeVisible();
    await nav(app, 'Data').click();
    app.once('dialog', d => d.accept());
    await app.locator('input[type=file][accept="application/json"]').setInputFiles(file);
    await expect(app.getByText('Backup restored.')).toBeVisible();
    await nav(app, 'Progress').click();
    await expect(app.getByRole('heading', { name: /2 cards in the last year/ })).toBeVisible();
  });

  test('a file that is not a backup is refused', async ({ app }, testInfo) => {
    const bad = testInfo.outputPath('bad.json'); writeFileSync(bad, '{"hello":1}');
    await nav(app, 'Data').click();
    await app.locator('input[type=file][accept="application/json"]').setInputFiles(bad);
    await expect(app.getByText('That file is not a Achso backup.')).toBeVisible();
  });

  test('backup reminder appears after a few days of study and goes away after a backup', async ({ app }) => {
    await app.evaluate(() => {
      const k = 'deutsch.u.u1', d = JSON.parse(localStorage.getItem(k)!); const t = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
      for (let i = 1; i <= 4; i++) d.log[t - i] = { n: 5 };
      localStorage.setItem(k, JSON.stringify(d));
    });
    await app.reload();
    await expect(app.getByRole('note')).toContainText('only on this device');
    await app.getByRole('note').getByRole('button', { name: 'Later' }).click();
    await expect(app.getByRole('note')).toHaveCount(0);
    await app.reload();
    const [dl] = await Promise.all([app.waitForEvent('download'), app.getByRole('note').getByRole('button', { name: 'Download backup' }).click()]);
    expect(dl.suggestedFilename()).toContain('lrq-backup');
    await expect(app.getByRole('note')).toHaveCount(0);
  });

});

test.describe('voice speed', () => {
  test('slider in Settings and the speed button in a session share one setting @smoke', async ({ app }) => {
    await nav(app, 'Learning').click();
    await app.getByLabel('Voice speed').fill('0.8');
    await expect(app.locator('output')).toHaveText('0.8×');
    await nav(app, 'Study').click();
    await setCount(app, 3);
    await startBtn(app).click();
    const spd = app.getByRole('button', { name: /^Voice speed 0\.8×/ });
    await spd.click();                                                    // 0.8 -> 1
    await expect(app.getByRole('button', { name: /^Voice speed 1×/ })).toBeVisible();
    const saved = await app.evaluate(() => JSON.parse(localStorage.getItem('deutsch.u.u1')!).set.rate);
    expect(saved).toBe(1);
  });
});

test.describe('type mode', () => {
  test('a right answer is marked Got it, a wrong one Missed; Enter continues @smoke', async ({ app }) => {
    await app.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Type' }).click();
    await app.getByRole('group', { name: 'Direction' }).getByRole('button', { name: 'DE → EN' }).click();
    await setCount(app, 3);
    await startBtn(app).click();
    // the meaning sits on the hidden back of the card, so the test can type the real answer
    const meaning = async () => ((await app.locator('.face.back .mean').textContent()) ?? '').split(/[;,]/)[0].replace(/^to /, '').trim();
    await app.getByLabel('Your answer').fill(await meaning());
    await app.getByRole('button', { name: 'Check' }).click();
    await expect(app.getByRole('status').filter({ hasText: /Correct|Almost/ })).toBeVisible();
    await app.keyboard.press('Enter');                                    // continues as Got it
    await expect(app.getByText('2 of 3')).toBeVisible();
    await app.getByLabel('Your answer').fill('zzzzzz');
    await app.keyboard.press('Enter');                                    // Enter in the box = Check
    await expect(app.getByRole('status').filter({ hasText: 'Not quite' })).toBeVisible();
    await app.keyboard.press('Enter');                                    // continues as Missed
    await expect(app.getByText('3 of 4')).toBeVisible();
    await app.getByRole('button', { name: 'Reveal answer' }).click();     // giving up shows the card, you decide
    await expect(app.getByRole('button', { name: /Got it/ })).toBeVisible();
    const cards = await app.evaluate(() => Object.values(JSON.parse(localStorage.getItem('deutsch.u.u1')!).cards) as { last: number }[]);
    expect(cards.map(c => c.last).sort()).toEqual([0, 1]);       // one right, one missed
  });
});

test.describe('profile', () => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const profile = (app: import('@playwright/test').Page) => app.evaluate(() => JSON.parse(localStorage.getItem('deutsch.profiles')!).list[0]);

  test('get a random name; it survives a reload @smoke', async ({ app }) => {
    await nav(app, 'Settings').click();
    await app.getByRole('button', { name: 'Give me a random name' }).click();
    const name = await app.getByLabel('Display name').inputValue();
    expect(name).toMatch(/^[A-Z][a-z]+[A-Z][a-z]+\d{3}$/);                  // like BrightOtter482
    await app.reload();
    await nav(app, 'Settings').click();
    await expect(app.getByLabel('Display name')).toHaveValue(name);
    await expect(app.locator('.profile .avatar img')).toHaveCount(0);       // no picture: the initial is shown
  });

  test('five pictures; one saved by an older version still shows', async ({ app }) => {
    await nav(app, 'Settings').click();
    const group = app.getByRole('radiogroup', { name: 'Profile picture' });
    await expect(group.getByRole('radio')).toHaveCount(5);
    await group.getByRole('radio', { name: 'Picture 3', exact: true }).click();
    expect((await profile(app)).avatar).toBe('preset:p3');
    await expect(app.locator('.profile .avatar img')).toHaveAttribute('src', /pfps\/p3\.svg/);
    expect(await app.evaluate(() => fetch('pfps/p5.svg').then(r => r.headers.get('content-type')))).toContain('image/svg');
    await app.evaluate(() => localStorage.setItem('deutsch.profiles', JSON.stringify({ list: [{ id: 'u1', name: 'Asha', avatar: 'preset:p17' }], current: 'u1' })));
    await app.reload();
    await nav(app, 'Settings').click();
    await expect(app.locator('.profile .avatar img')).toHaveAttribute('src', /pfps\/p2\.svg/);
  });

  test('upload your own image, then go back to the initial', async ({ app }) => {
    await nav(app, 'Settings').click();
    await app.locator('input[type=file][aria-label="Choose a picture file"]').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
    await expect(app.getByText('Picture updated.')).toBeVisible();
    expect((await profile(app)).avatar).toBe('custom');
    await expect(app.locator('.profile .avatar img')).toHaveAttribute('src', /^data:image\/jpeg/);
    await app.reload();                                                      // the app must still open with your own picture
    await nav(app, 'Settings').click();
    await expect(app.locator('.profile .avatar img')).toHaveAttribute('src', /^data:image\/jpeg/);
    await app.getByRole('button', { name: 'Use my initial' }).click();
    await expect(app.locator('.profile .avatar img')).toHaveCount(0);
  });

  test('a GIF is accepted as it is, a huge one is refused', async ({ app }) => {
    await nav(app, 'Settings').click();
    const input = app.locator('input[type=file][aria-label="Choose a picture file"]');
    const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
    await input.setInputFiles({ name: 'a.gif', mimeType: 'image/gif', buffer: gif });
    await expect(app.locator('.profile .avatar img')).toHaveAttribute('src', /^data:image\/gif/);
    await input.setInputFiles({ name: 'big.gif', mimeType: 'image/gif', buffer: Buffer.alloc(700_000, 1) });
    await expect(app.getByText(/bigger than 600 KB/)).toBeVisible();
  });

  test('text size and reduced motion apply to the whole app', async ({ app }) => {
    await nav(app, 'Appearance').click();
    await app.getByRole('group', { name: 'Text size' }).getByRole('button', { name: 'Larger' }).click();
    expect(await app.evaluate(() => getComputedStyle(document.documentElement).zoom)).toBe('1.25');   // the whole page is scaled
    await app.getByLabel('Reduce motion').check();
    await expect(app.locator('html')).toHaveAttribute('data-motion', 'reduce');
  });
});

test.describe('full screen', () => {
  test('F11 and the Settings button toggle full screen', async ({ app, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'the Fullscreen API is only checked in desktop Chromium');
    await app.keyboard.press('F11');
    await expect.poll(() => app.evaluate(() => !!document.fullscreenElement)).toBe(true);
    await app.keyboard.press('F11');
    await expect.poll(() => app.evaluate(() => !!document.fullscreenElement)).toBe(false);
    await nav(app, 'Appearance').click();
    await app.getByRole('button', { name: 'Toggle (F11)' }).click();
    await expect.poll(() => app.evaluate(() => !!document.fullscreenElement)).toBe(true);
  });
});

test.describe('themes and the title bar', () => {
  test('Ctrl+K searches the cards from the title bar and opens the word list', async ({ app, isMobile }) => {
    test.skip(isMobile, 'the title bar is for wide screens');
    await app.keyboard.press('Control+k');
    await expect(app.getByLabel('Search cards')).toBeFocused();
    await app.keyboard.type('haus');
    await app.keyboard.press('Enter');
    await expect(app.getByRole('heading', { level: 1 })).toContainText('Library');
    await expect(app.getByLabel('Search', { exact: true })).toHaveValue('haus');
    await expect(app.getByText(/entries/).first()).toBeVisible();
  });

  test('back and forward buttons walk the screens; window buttons only exist in the desktop app', async ({ app, isMobile }) => {
    test.skip(isMobile, 'the title bar is for wide screens');
    await nav(app, 'Home').click();
    await app.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(app.getByRole('heading', { level: 1 })).toContainText('Study');
    await app.getByRole('button', { name: 'Forward', exact: true }).click();
    await expect(app.getByRole('heading', { level: 1 })).toContainText('Guten');
    await expect(app.getByRole('button', { name: 'Minimise' })).toHaveCount(0);
  });
});

test.describe('home: language and level', () => {
  test('choose the level on Home; the status line follows', async ({ app }) => {
    await go(app, 'Home');
    await app.getByLabel('Level').selectOption('B1');
    await expect(app.getByLabel('Course status')).toContainText('German · B1');
  });
});

test.describe('landing page link', () => {
  test('/?q=word opens the Words list on that word', async ({ app }) => {
    await app.goto('/?q=Hund');
    await expect(app.getByRole('heading', { level: 1 })).toContainText('Library');
    await expect(app.getByLabel('Search', { exact: true })).toHaveValue('Hund');
    await expect(app.getByText(/entr(y|ies)/).first()).toBeVisible();
    expect(new URL(app.url()).search).toBe('');
  });
});

test.describe('sync and feedback', () => {
  // an in-memory stand-in for the sync server, shared by two "devices"
  const server = () => {
    const rows = new Map<string, { rev: number; blob: string }>(), reports: unknown[] = [];
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,PUT,DELETE,POST,OPTIONS' };
    const handler = async (route: import('@playwright/test').Route) => {
      const req = route.request(), url = new URL(req.url()), m = url.pathname.match(/^\/v1\/sync\/([0-9a-f]{64})$/);
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (url.pathname === '/v1/feedback') { reports.push(req.postDataJSON()); return route.fulfill({ status: 200, headers: cors, json: { ok: true } }); }
      if (!m) return route.fulfill({ status: 404, headers: cors, json: {} });
      const id = m[1], row = rows.get(id);
      if (req.method() === 'GET') return row ? route.fulfill({ status: 200, headers: cors, json: row }) : route.fulfill({ status: 404, headers: cors, json: {} });
      if (req.method() === 'DELETE') { rows.delete(id); return route.fulfill({ status: 200, headers: cors, json: { ok: true } }); }
      const b = req.postDataJSON() as { baseRev: number; blob: string };
      if ((row?.rev ?? 0) !== b.baseRev) return route.fulfill({ status: 409, headers: cors, json: {} });
      rows.set(id, { rev: b.baseRev + 1, blob: b.blob }); return route.fulfill({ status: 200, headers: cors, json: { rev: b.baseRev + 1 } });
    };
    return { rows, reports, handler };
  };
  const card = (n: number) => ({ cards: { w1: { ok: n, no: 0, last: 1 } }, stars: {}, log: {}, path: {}, read: {}, set: { lang: 'de', levels: ['A1'], count: 20, shuffle: true, filter: 'all', dir: 'mixed', auto: true, autoEn: true, rate: 1, deck: 'w', goal: 20, mode: 'flip', bdir: 'mixed', bmode: 'bank', cmode: 'type' } });

  test('turn sync on, join from a second device with the key, and the progress follows', async ({ app, browser }) => {
    const srv = server();
    await app.route('http://sync.test/**', srv.handler);
    await app.evaluate(p => localStorage.setItem('deutsch.u.u1', JSON.stringify(p)), card(3)); await app.reload();
    await nav(app, 'Sync').click();
    await app.getByRole('button', { name: 'Turn on sync' }).click();
    await expect(app.getByText('Synced.')).toBeVisible();
    await app.getByRole('button', { name: 'Show key' }).click();
    const key = (await app.getByLabel('Your sync key').innerText()).trim();
    expect(key).toMatch(/^[A-Z2-7]{5}(-[A-Z2-7]{5}){3}-[A-Z2-7]{6}$/);
    expect(srv.rows.size).toBe(1);
    expect([...srv.rows.values()][0].blob).not.toContain('"w1"');           // the server only holds the locked copy

    const ctx = await browser.newContext(app.context() ? {} : {});          // a second device: its own storage
    const b = await ctx.newPage();
    await b.addInitScript(() => { localStorage.setItem('deutsch.onboarded', '1'); localStorage.setItem('deutsch.toured', '1'); });
    await b.route('http://sync.test/**', srv.handler);
    await b.goto('/'); await expect(b.getByRole('heading', { level: 1 })).toContainText('Guten', { timeout: 20_000 });
    await go(b, 'Sync');
    await b.getByLabel('Sync key').fill(key.toLowerCase());
    await b.getByRole('button', { name: 'Connect' }).click();
    await expect(b.getByText('Synced.')).toBeVisible();
    expect(await b.evaluate(() => JSON.parse(localStorage.getItem('deutsch.u.u1')!).cards.w1)).toEqual({ ok: 3, no: 0, last: 1 });
    await ctx.close();
  });

  test('a new phone joins by scanning the code on the computer', async ({ app, browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'the stand-in camera needs canvas.captureStream');
    const srv = server();
    await app.route('http://sync.test/**', srv.handler);
    await app.evaluate(p => localStorage.setItem('deutsch.u.u1', JSON.stringify(p)), card(4)); await app.reload();
    await nav(app, 'Sync').click();
    await app.getByRole('button', { name: 'Turn on sync' }).click();
    await expect(app.getByText('Synced.')).toBeVisible();
    await app.getByRole('button', { name: 'Show QR code' }).click();
    const png = (await app.getByRole('img', { name: 'Pairing code for your phone' }).screenshot()).toString('base64');

    const ctx = await browser.newContext();
    const b = await ctx.newPage();
    await b.addInitScript(data => {                                          // a camera that sees the other screen
      navigator.mediaDevices.getUserMedia = async () => {
        const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
        const c = document.createElement('canvas'); c.width = c.height = 600;
        const draw = () => { const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 600); g.drawImage(img, 50, 50, 500, 500); };
        draw(); setInterval(draw, 100);
        return c.captureStream(10);
      };
    }, png);
    await b.route('http://sync.test/**', srv.handler);
    await b.goto('/');
    await b.getByRole('button', { name: /Scan its QR code/ }).click({ timeout: 20_000 });
    await expect(b.getByRole('dialog', { name: /Learn German/ })).toBeHidden({ timeout: 20_000 });
    await expect.poll(() => b.evaluate(() => JSON.parse(localStorage.getItem('deutsch.u.u1') ?? '{}').cards?.w1)).toEqual({ ok: 4, no: 0, last: 1 });
    await ctx.close();
  });

  test('name, picture and study settings travel with the key, and a later change goes back', async ({ app, browser }) => {
    const srv = server();
    await app.route('http://sync.test/**', srv.handler);
    await app.evaluate(p => {
      localStorage.setItem('deutsch.profiles', JSON.stringify({ list: [{ id: 'u1', name: 'Asha', avatar: 'preset:p3' }], current: 'u1' }));
      localStorage.setItem('deutsch.u.u1', JSON.stringify(p));
    }, { ...card(1), set: { ...card(1).set, goal: 55, levels: ['B1'] } });
    await app.reload();
    await nav(app, 'Sync').click();
    await app.getByRole('button', { name: 'Turn on sync' }).click();
    await expect(app.getByText('Synced.')).toBeVisible();
    await app.getByRole('button', { name: 'Show key' }).click();
    const key = (await app.getByLabel('Your sync key').innerText()).trim();

    const ctx = await browser.newContext();
    const b = await ctx.newPage(), errors: string[] = [];
    b.on('pageerror', e => errors.push(e.message));
    await b.addInitScript(() => { localStorage.setItem('deutsch.onboarded', '1'); localStorage.setItem('deutsch.toured', '1'); });
    await b.route('http://sync.test/**', srv.handler);
    const loaded = () => expect(b.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
    await b.goto('/'); await loaded();
    await go(b, 'Sync');
    await b.getByLabel('Sync key').fill(key);
    await b.getByRole('button', { name: 'Connect' }).click();
    await expect(b.getByText('Synced.')).toBeVisible();
    const stored = (page: typeof b) => page.evaluate(() => ({ me: JSON.parse(localStorage.getItem('deutsch.profiles')!).list[0], set: JSON.parse(localStorage.getItem('deutsch.u.u1')!).set }));
    await expect.poll(async () => (await stored(b)).me).toMatchObject({ name: 'Asha', avatar: 'preset:p3' });
    expect((await stored(b)).set).toMatchObject({ goal: 55, levels: ['B1'] });

    // the second device renames the learner and uploads its own picture; the first one picks both up
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWMNAAAAAElFTkSuQmCC';
    await b.evaluate(url => {
      localStorage.setItem('deutsch.av.u1', url);
      localStorage.setItem('deutsch.profiles', JSON.stringify({ list: [{ id: 'u1', name: 'Asha K', avatar: 'custom' }], current: 'u1' }));
    }, png);
    await b.reload(); await loaded();
    await go(b, 'Sync');
    await b.getByRole('button', { name: 'Sync now' }).click();
    await expect(b.getByText('Synced.')).toBeVisible();
    await app.getByRole('button', { name: 'Sync now' }).click();
    await expect.poll(async () => (await stored(app)).me).toMatchObject({ name: 'Asha K', avatar: 'custom' });
    expect(await app.evaluate(() => localStorage.getItem('deutsch.av.u1'))).toBe(png);
    await expect(app.getByText(/Sync is on for Asha K/)).toBeVisible();
    expect(errors, 'errors on the second device').toEqual([]);
    await ctx.close();
  });

  test('an upload that keeps losing the race is reported as failed, not as synced', async ({ app }) => {
    const srv = server();
    let puts = 0;
    await app.route('http://sync.test/**', route => route.request().method() === 'PUT'
      ? (puts++, route.fulfill({ status: 409, headers: { 'access-control-allow-origin': '*' }, json: {} }))
      : srv.handler(route));
    await nav(app, 'Sync').click();
    await app.getByRole('button', { name: 'Turn on sync' }).click();
    await expect(app.getByText(/^Sync failed/)).toBeVisible();
    await expect(app.getByText('Synced.')).toHaveCount(0);
    expect(puts).toBe(4);
  });

  test('a wrong key is refused, and stopping sync forgets the key on this device', async ({ app }) => {
    const srv = server(); await app.route('http://sync.test/**', srv.handler);
    await nav(app, 'Sync').click();
    await app.getByLabel('Sync key').fill('not a key'); await app.getByRole('button', { name: 'Connect' }).click();
    await expect(app.getByText(/not a sync key/)).toBeVisible();
    await app.getByRole('button', { name: 'Turn on sync' }).click(); await expect(app.getByText('Synced.')).toBeVisible();
    await app.getByRole('button', { name: 'Stop syncing on this device' }).click();
    await expect(app.getByRole('button', { name: 'Turn on sync' })).toBeVisible();
    expect(await app.evaluate(() => localStorage.getItem('deutsch.sync'))).toBeNull();
  });

  test('send a bug report', async ({ app }) => {
    const srv = server(); await app.route('http://sync.test/**', srv.handler);
    await nav(app, 'Feedback').click();
    await app.getByRole('group', { name: 'Feedback type' }).getByRole('button', { name: 'Bug' }).click();
    await app.getByLabel('What happened, or what would you like?').fill('The reader button does nothing on my phone');
    await app.getByLabel(/^Contact/).fill('me@example.com');
    await app.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(app.getByText('Thank you. Your message was sent.')).toBeVisible();
    expect(srv.reports).toEqual([expect.objectContaining({ kind: 'bug', message: 'The reader button does nothing on my phone', contact: 'me@example.com' })]);
  });
});

test.describe('folded sidebar', () => {
  test('the user menu opens beside the rail and its items are on screen', async ({ app, isMobile }) => {
    test.skip(isMobile, 'the sidebar is a desktop layout');
    await app.setViewportSize({ width: 1000, height: 720 });
    expect((await app.locator('.side').boundingBox())!.width).toBeLessThan(90);
    await app.getByRole('button', { name: /switch user/ }).first().click();
    const item = app.getByRole('menuitem', { name: 'Settings', exact: true });
    await expect(item).toBeVisible();
    const box = await item.boundingBox(); const vw = app.viewportSize()!.width;
    expect(box!.x).toBeGreaterThan(70); expect(box!.x + box!.width).toBeLessThan(vw);      // not hidden behind the sidebar or off the screen
  });
});

test.describe('1.6: reading, themes and saying a word', () => {
  test('"Sentences for you" opens a page of sentences with translations', async ({ app }) => {
    await go(app, 'Read');
    await app.getByRole('button', { name: 'Read them' }).click();
    await expect(app.getByRole('button', { name: 'Translate this sentence' }).first()).toBeVisible();
  });

  test('an old OLED or Grey theme choice opens as Dark', async ({ app }) => {
    await app.evaluate(() => localStorage.setItem('deutsch.theme', 'oled'));
    await app.reload();
    await expect(app.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('Say it tells you when no microphone can be opened', async ({ app, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium has a predictable answer without a microphone');
    await setCount(app, 2);
    await startBtn(app).click();
    await app.getByRole('button', { name: /^Flip card/ }).click();
    await app.getByRole('button', { name: 'Say it' }).click();
    await expect(app.getByRole('alert').filter({ hasText: /microphone/i })).toBeVisible();
  });
});
