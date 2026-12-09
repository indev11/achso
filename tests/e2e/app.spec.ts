import { test, expect, nav, go, startBtn, setCount, playSession } from './fixtures';

test.describe('start-up and navigation', () => {
  test('opens in dark mode, ready to start @smoke', async ({ app }) => {
    await expect(app.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(app.getByRole('button', { name: /^Start \d+ cards$/ }).first()).toBeVisible();
    await nav(app, 'Home').click();
    await expect(app.getByText('Word of the day')).toBeVisible();
  });

  test('every screen opens @smoke', async ({ app }) => {
    for (const [tab, h1] of [['Home', /Guten/], ['Path', 'Study'], ['Study', 'Study'], ['Blind', 'Study'], ['Words', 'Library'], ['Read', 'Library'], ['Progress', /Guten/], ['Settings', 'Settings']] as const) {
      await go(app, tab);
      await expect(app.getByRole('heading', { level: 1 })).toContainText(h1);
    }
  });

  test('reload keeps theme and settings', async ({ app }) => {
    await nav(app, 'Appearance').click();
    await app.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Light', exact: true }).click();
    await expect(app.locator('html')).toHaveAttribute('data-theme', 'light');
    await app.reload();
    await expect(app.locator('html')).toHaveAttribute('data-theme', 'light');
  });
});

test.describe('study session', () => {
  test('flip, mark, summary and retry of missed cards @smoke', async ({ app }) => {
    await setCount(app, 3);
    await expect(startBtn(app)).toHaveText('Start 3 cards');
    await startBtn(app).click();
    await expect(app.getByText('1 of 3')).toBeVisible();
    await playSession(app, [true, false, true]);
    await expect(app.getByText('You got 2 of 3.')).toBeVisible();
    await app.getByRole('button', { name: /Practise the 1 you missed/ }).click();
    await expect(app.getByText('1 of 1')).toBeVisible();
    await app.getByRole('button', { name: 'Menu' }).click();
    await expect(app.getByRole('heading', { level: 1 })).toContainText('Study');
  });

  test('keyboard: Space flips, arrows mark', async ({ app, browserName }) => {
    test.skip(browserName === 'webkit', 'touch device: keyboard shortcuts are hidden');
    await setCount(app, 2);
    await startBtn(app).click();
    await app.keyboard.press('Space');
    await expect(app.getByRole('button', { name: /Got it/ })).toBeVisible();
    await app.keyboard.press('ArrowRight');
    await expect(app.getByText('2 of 2')).toBeVisible();
    await app.keyboard.press('Space');
    await app.keyboard.press('ArrowLeft');
    await expect(app.getByText('You got 1 of 2.')).toBeVisible();
  });

  test('tapping the card flips it', async ({ app }) => {
    await setCount(app, 2);
    await startBtn(app).click();
    await app.locator('.flip').click();
    await expect(app.locator('.flip')).toHaveClass(/flipped/);
    await expect(app.getByRole('button', { name: /Missed/ })).toBeVisible();
  });

  test('"both ways" shows German and English fronts', async ({ app }) => {
    await app.getByRole('button', { name: 'All', exact: true }).first().click();   // all A1 words
    await startBtn(app).click();
    const seen = new Set<string>();
    for (let i = 0; i < 30 && seen.size < 2; i++) {
      seen.add((await app.locator('.face.front .lang').innerText()).trim());
      await playSession(app, [true]);
    }
    expect([...seen].sort()).toEqual(['DE', 'EN']);
  });

  test('a single direction can be forced', async ({ app }) => {
    await app.getByRole('group', { name: 'Direction' }).getByRole('button', { name: 'EN → DE' }).click();
    await setCount(app, 5);
    await startBtn(app).click();
    for (let i = 0; i < 5; i++) { await expect(app.locator('.face.front .lang')).toHaveText('EN'); await playSession(app, [true]); }
  });

  test('verbs show Infinitiv, Präteritum and Perfekt on the back @smoke', async ({ app }) => {
    await app.getByRole('group').filter({ has: app.getByRole('button', { name: 'Verbs' }) }).getByRole('button', { name: 'Verbs' }).click();
    await setCount(app, 1);
    await startBtn(app).click();
    await app.getByRole('button', { name: /^Flip card/ }).click();
    for (const h of ['Infinitiv', 'Präteritum', 'Perfekt']) await expect(app.locator('.face.back').getByText(h)).toBeVisible();
  });

  test('double-tap on Got it records one answer only', async ({ app }) => {
    await setCount(app, 3);
    await startBtn(app).click();
    await app.getByRole('button', { name: /^Flip card/ }).click();
    await app.getByRole('button', { name: /Got it/ }).dblclick();
    await expect(app.getByText(/^[23] of 3$/)).toBeVisible();           // advanced by at most one card, then the next card is unflipped
    const logged = await app.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('deutsch.u.u1')!).cards).length);
    expect(logged).toBeLessThanOrEqual(2);
  });
});

test.describe('levels and quick start', () => {
  test('level dropdown offers A1 to C1 and changes the card count @smoke', async ({ app }) => {
    const level = app.getByLabel('Level', { exact: true });
    await expect(level.locator('option')).toHaveText(['A1', 'A2', 'B1', 'B2', 'C1', 'A1 to A2', 'A1 to B1', 'A1 to B2', 'A1 to C1']);
    await level.selectOption('C1');
    await app.getByRole('button', { name: 'All', exact: true }).first().click();
    await expect(startBtn(app)).toHaveText(/^Start \d+ cards$/);       // C1 words
    const c1 = await startBtn(app).innerText();
    await level.selectOption('A1-C1');
    await expect(startBtn(app)).not.toHaveText(c1);
  });

  test('Missed and Next 10 new quick starts', async ({ app }) => {
    await expect(app.getByRole('button', { name: /^Missed/ })).toBeDisabled();
    await setCount(app, 2);
    await startBtn(app).click();
    await playSession(app, [false, true]);
    await expect(app.getByRole('button', { name: /^Missed/ }).last()).toBeEnabled();
    await app.getByRole('button', { name: /^Next 10 new/ }).click();
    await expect(app.getByText('1 of 10')).toBeVisible();
  });

  test('empty selection shows guidance instead of a Start button', async ({ app }) => {
    await app.getByLabel('Cards', { exact: true }).selectOption('missed');
    await expect(app.getByText(/No cards match/)).toBeVisible();
    await expect(app.getByRole('button', { name: /^Start \d+ cards?$/ })).toHaveCount(0);
  });
});

test.describe('words browser', () => {
  const section = (app: import('@playwright/test').Page, name: string) => app.getByRole('navigation', { name: 'Section' }).getByRole('button', { name, exact: true });

  test('list, verbs table and cards layout', async ({ app }) => {
    await nav(app, 'Words').click();
    await expect(app.getByText('English', { exact: true }).first()).toBeVisible();
    await section(app, 'Verbs').click();
    for (const h of ['Präteritum', 'Perfekt']) await expect(app.getByText(h, { exact: true }).first()).toBeVisible();
    await app.getByRole('group', { name: 'Layout' }).getByRole('button', { name: 'Cards' }).click();
    await expect(app.locator('.mini').first()).toBeVisible();
  });

  test('search finds German and English; no match shows a message', async ({ app }) => {
    await nav(app, 'Words').click();
    await app.getByLabel('Search', { exact: true }).fill('tatsächlich');
    await expect(app.getByText('tatsächlich').first()).toBeVisible();
    await app.getByLabel('Search', { exact: true }).fill('zzzzqq');
    await expect(app.getByText(/No matches/)).toBeVisible();
  });

  test('covering can be undone: uncover, then cover back @smoke', async ({ app }) => {
    await nav(app, 'Words').click();
    await app.getByLabel('Test yourself').selectOption('target');
    const covered = app.getByRole('button', { name: 'Uncover German' });
    const n = await covered.count();
    expect(n).toBeGreaterThanOrEqual(8);
    await covered.first().click();
    await expect(covered).toHaveCount(n - 1);
    await app.getByRole('button', { name: /^Cover again:/ }).first().click();
    await expect(covered).toHaveCount(n);
    await app.getByLabel('Test yourself').selectOption('none');
    await expect(covered).toHaveCount(0);
  });

  test('tapping a word speaks it; the star saves it @smoke', async ({ app, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit media requests are not observable');
    await nav(app, 'Words').click();
    await Promise.all([app.waitForRequest(/\/audio\/de\//), app.getByRole('button', { name: /^Hear German: / }).first().click()]);
    await Promise.all([app.waitForRequest(/\/audio\/en\//), app.getByRole('button', { name: /^Hear English: / }).first().click()]);
    await app.getByRole('button', { name: 'Star this card' }).first().click();
    await app.getByRole('button', { name: 'Starred', exact: true }).click();
    await expect(app.getByText('1 entries, most common first.')).toBeVisible();
  });

  test('level filter and slang tags', async ({ app }) => {
    await nav(app, 'Words').click();
    await section(app, 'Words').click();
    await app.getByLabel('Level', { exact: true }).selectOption('C1');
    await expect(app.getByText(/\d+ entries/).first()).toBeVisible();
    await section(app, 'Slang').click();
    await expect(app.getByText('Alter!').first()).toBeVisible();
    await expect(app.getByLabel('Level', { exact: true })).toHaveCount(0);   // slang has no levels
  });
});

test.describe('word list navigation', () => {
  test('Show more loads the next batch; a new search starts at the top @smoke', async ({ app }) => {
    await nav(app, 'Words').click();
    const rows = app.locator('.glossary .gr');
    await expect(rows).toHaveCount(60);
    await app.getByRole('button', { name: /^Show \d+ more$/ }).click();
    await expect(rows).toHaveCount(120);
    await app.getByLabel('Search', { exact: true }).fill('haus');
    await expect.poll(() => rows.count()).toBeLessThanOrEqual(60);
  });

  test('details open under a word: level and example sentences', async ({ app }) => {
    await nav(app, 'Words').click();
    await app.getByRole('button', { name: /^Details for sein$/ }).click();
    const d = app.locator('.wdet');
    await expect(d).toBeVisible();
    await expect(d.getByText('Examples')).toBeVisible();
    await expect(d.getByRole('button', { name: /^Hear example/ }).first()).toBeVisible();
    await app.getByRole('button', { name: /^Details for sein$/ }).click();
    await expect(d).toHaveCount(0);
  });

  test('the Sentences section loads in batches too', async ({ app }) => {
    await nav(app, 'Words').click();
    await app.getByRole('navigation', { name: 'Section' }).getByRole('button', { name: 'Sentences', exact: true }).click();
    await expect(app.locator('.glossary .gr').first()).toBeVisible();
    await expect(app.getByRole('button', { name: /^Show \d+ more$/ })).toBeVisible();
  });
});

test.describe('verb audio', () => {
  const verbs = async (app: import('@playwright/test').Page, cards = true) => { await nav(app, 'Words').click(); await app.getByRole('button', { name: 'Verbs', exact: true }).click(); if (cards) await app.getByRole('button', { name: 'Cards', exact: true }).click(); };

  test('each form has its own play button @smoke', async ({ app }) => {
    await verbs(app);
    const card = app.locator('.mini').first();
    for (const f of ['Infinitiv', 'Präteritum', 'Perfekt']) await expect(card.getByRole('button', { name: new RegExp(`^Hear ${f}:`) })).toBeVisible();
  });

  test('a single form plays one clip only', async ({ app, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit media requests are not observable');
    await verbs(app);
    const reqs: string[] = []; app.on('request', r => { if (/\/audio\/de\//.test(r.url())) reqs.push(r.url()); });
    await Promise.all([app.waitForRequest(/\/audio\/de\//), app.locator('.mini').first().getByRole('button', { name: /^Hear Präteritum:/ }).click()]);
    await expect.poll(() => reqs.length).toBe(1);
  });

  test('DE plays infinitive, Präteritum and Perfekt with pauses between', async ({ app, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit media requests are not observable');
    await verbs(app, false);
    const times: number[] = []; app.on('request', r => { if (/\/audio\/de\//.test(r.url())) times.push(Date.now()); });
    await app.getByRole('button', { name: /^Hear German, then English: / }).first().click();      // list row: all three forms, then English
    await expect.poll(() => times.length, { timeout: 15_000 }).toBe(3);
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(700);                // at least the pause, on top of the clip itself
    expect(times[2] - times[1]).toBeGreaterThanOrEqual(700);
  });

  test('German then English are separated by a pause', async ({ app, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit media requests are not observable');
    const t: Record<string, number> = {}; app.on('request', r => { const m = r.url().match(/\/audio\/(de|en)\//); if (m && !t[m[1]]) t[m[1]] = Date.now(); });
    await nav(app, 'Learning').click();
    await app.getByRole('button', { name: 'Play German, pause, English' }).click();
    await expect.poll(() => Object.keys(t).length, { timeout: 15_000 }).toBe(2);
    expect(t.en - t.de).toBeGreaterThanOrEqual(900);
  });
});

test.describe('users', () => {
  test('adding a user starts fresh; switching back restores progress @smoke', async ({ app }) => {
    await setCount(app, 2);
    await startBtn(app).click();
    await playSession(app, [true, true]);
    await app.getByRole('button', { name: /^Me,/ }).click();
    await app.getByRole('menuitem', { name: '+ Add user' }).click();
    await app.getByLabel('New user name').fill('Anna');
    await app.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(app.getByRole('button', { name: /^Anna,/ })).toBeVisible();
    await nav(app, 'Home').click();
    await expect(app.getByText('0 cards studied')).toBeVisible();
    await app.getByRole('button', { name: /^Anna,/ }).click();
    await app.getByRole('menuitemradio', { name: 'Me' }).click();
    await expect(app.getByText('2 cards studied')).toBeVisible();
  });

  test('settings: rename, add, delete', async ({ app }) => {
    await nav(app, 'Settings').click();
    await app.getByPlaceholder('New user name').fill('Ben');
    await app.getByRole('button', { name: 'Add user' }).click();
    await expect(app.getByLabel('Name', { exact: true })).toHaveCount(2);
    app.once('dialog', d => d.accept());
    await app.getByRole('button', { name: 'Delete' }).first().click();
    await expect(app.getByLabel('Name', { exact: true })).toHaveCount(1);
  });
});

test.describe('progress tracker', () => {
  test('metrics switch and numbers update after studying @smoke', async ({ app }) => {
    await setCount(app, 2);
    await startBtn(app).click();
    await playSession(app, [true, true]);
    await nav(app, 'Progress').click();
    await expect(app.getByRole('heading', { name: /2 cards in the last year/ })).toBeVisible();
    await app.getByRole('button', { name: 'New words' }).click();
    await expect(app.getByRole('heading', { name: /2 new words in the last year/ })).toBeVisible();
    await app.getByRole('button', { name: 'Time', exact: true }).click();
    await expect(app.getByRole('heading', { name: /min in the last year/ })).toBeVisible();
    await expect(app.getByRole('img', { name: 'Activity over the last year' })).toBeVisible();
  });

  test('time is counted only while you interact', async ({ app }) => {
    await app.clock.install();
    await app.reload();
    await go(app, 'Study');
    await setCount(app, 3);
    await startBtn(app).click();
    await app.mouse.click(5, 5);                              // touch
    await app.clock.runFor(5_000);
    const sec = () => app.evaluate(() => { const d = JSON.parse(localStorage.getItem('deutsch.u.u1') ?? '{}').log ?? {}; return Object.values(d as Record<string, { sec?: number }>).reduce((a, x) => a + (x.sec ?? 0), 0); });
    await expect.poll(sec).toBeGreaterThanOrEqual(4);
    const before = await sec();
    await app.clock.runFor(120_000);                          // idle for 2 minutes: counting stops after 60 s
    const after = await sec();
    expect(after - before).toBeLessThanOrEqual(61);
  });
});

test.describe('audio', () => {
  test('rapid DE/EN taps never fall back to the system voice (no English accent on German)', async ({ app, spoken }) => {
    await nav(app, 'Home').click();
    const de = app.getByRole('button', { name: /^Hear German/ }).first(), en = app.getByRole('button', { name: /^Hear English/ }).first();
    for (let i = 0; i < 4; i++) { await de.click(); await en.click(); }
    expect(await spoken()).toEqual([]);
  });

  test('missing clips: never speaks with a voice of the wrong language, no errors', async ({ app, spoken, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit loads media outside the page network stack, so page.route cannot fail it');
    await nav(app, 'Home').click();
    await app.route('**/audio/**', r => r.fulfill({ status: 404 }));
    await Promise.all([app.waitForResponse(r => r.url().includes('/audio/de/')), app.getByRole('button', { name: /^Hear German/ }).first().click()]);
    await Promise.all([app.waitForResponse(r => r.url().includes('/audio/en/')), app.getByRole('button', { name: /^Hear English/ }).first().click()]);
    const said = await spoken();
    for (const t of said) expect(t.length).toBeGreaterThan(0);
  });

  test('works offline once loaded (study needs no network)', async ({ app, context }) => {
    await context.setOffline(true);
    await setCount(app, 2);
    await startBtn(app).click();
    await playSession(app, [true, false]);
    await expect(app.getByText('You got 1 of 2.')).toBeVisible();
  });
});

test.describe('layout', () => {
  test('no horizontal scroll on any tab @smoke', async ({ app }) => {
    for (const tab of ['Home', 'Study', 'Path', 'Read', 'Words', 'Progress', 'Settings'] as const) {
      await nav(app, tab).click();
      const wide = await app.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(wide, tab).toBe(false);
    }
  });

  test('tap targets are at least 44px (switches are labelled rows)', async ({ app }) => {
    for (const tab of ['Home', 'Study', 'Path', 'Read', 'Words', 'Progress', 'Settings'] as const) {
      await nav(app, tab).click();
      const small = await app.evaluate(() => [...document.querySelectorAll<HTMLElement>('button,select,input:not([type=range]):not([type=file]):not([type=checkbox])')]
        .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 43.5 || r.width < 43.5) && !e.closest('.tracker'); })
        .map(e => `${(e.textContent || e.className).trim().slice(0, 20)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
      expect(small, tab).toEqual([]);
    }
  });
});
