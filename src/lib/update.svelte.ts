import { registerSW } from 'virtual:pwa-register';
import { isDesktop } from './kv';
import { isNative } from './native';

/** Version shown in Settings. Bump "version" in package.json and add a line to CHANGES for each release. */
export const VERSION = __APP_VERSION__;
export const CHANGES: [string, string[]][] = [
  ['1.7.0', ['New Bauhaus look: paper and ink, flat surfaces, one hard shadow on the card and the main button', 'Choose a look in Settings, Appearance: Bauhaus, Schwarzwald or Nordlicht', 'New logo and five new profile pictures drawn from it']],
  ['1.6.1', ['Pair an iPhone by pointing its Camera at the code on your computer', 'The app asks before it pairs from a link']],
  ['1.6.0', [
    "Today's session: one button, built from what is due plus new cards; cards you miss come back a few cards later",
    'Reviews now space themselves: a card comes back after 1, 3, 7, 15 and 33 days. Known now means remembered for three weeks',
    'Typing instead of marking yourself on cards you have met; the article (der, die, das) is checked, with a hint on what you got wrong',
    'Say it: record yourself and hear it next to the German clip. The recording is never saved',
    'Sentences for you: short sentences at your level, built from the words you already know',
    'Plurals on nouns, and cards with several English meanings accept any of them',
    'A1 cards now start with the words you need first',
    'Six profile pictures, a QR code to pair a phone with the computer, and a separate interface for phones',
    'Windows: progress bar for updates and a Check for updates button',
    'Three themes: Dark, Light and System',
    'Removed: live captions, the screen lens and Word of the day. A separate app for live translation is planned',
  ]],
  ['1.5.0', ['Klartext is now Achso, with a new logo', 'Apps for Android and iPhone', 'New profile pictures']],
  ['1.4.0', ['LearnRealQuick is now Klartext, with a new logo', 'Windows: live German captions with English underneath, floating over a video; point at them for pause, text size and more', 'Windows: a tray icon and keys that work from any program', 'Tidier Today screen and a word list that fits phones', 'Windows: a screen lens that translates the German you drag a box around', 'Click a word in either one to see its meaning and forms', 'Simpler navigation: Today, Live, Study and Library']],
  ['1.3.2', ['Sync between your devices with a key only you hold (Settings, Sync)', 'Send a bug report or idea from Settings, Feedback', 'The profile menu in the icon-only sidebar is no longer clipped']],
  ['1.3.1', ['Icon-only sidebar with a Show labels button; Settings split into sections', 'Add a book: keep only the main text, skipping copyright, contents and afterwords', 'Linux and macOS builds (not tested yet)']],
  ['1.3.0', ['About 4,000 cards: many more B2 and C1 words, verbs, phrases and sentences', 'Course path rebuilt: collapsible stages, 114 units, more grammar notes and a Start here unit', 'Text size now scales the whole app', 'Language and level pickers on Home', 'PDF books in the reader', 'Profile pictures with a More window; quieter layout, glass pills and clearer flags', 'New German voice (thorsten-medium); open icon; credits and licences']],
  ['1.2.0', ['New layout: sidebar on desktop, tab bar on phones', 'Practice hub: flashcards, translate, fill the blanks and dictation, with endless sessions', 'Course path in stages with four steps per unit', 'Book-style reader with a settings panel, translations, word meanings and listening speed', 'Words list with filters, details and example sentences', 'Profile pictures, random names, text size and reduced motion', 'New blue glass theme']],
  ['1.1.0', ['Course path with unit lessons and tests', 'Reader with side-by-side translations, your own books and free sources', 'Blind translation test, type mode, voice speed', 'Update check in Settings']],
  ['1.0.0', ['First full release: words, verbs, phrases, slang and sentences from A1 to C1']],
];

export const upd = $state({ ready: false, checking: false, downloading: false, installing: false, msg: '', version: '', progress: 0 });
let apply: ((reload?: boolean) => Promise<void>) | null = null, reg: ServiceWorkerRegistration | undefined;

// ---- desktop app: signed updates from GitHub Releases (Tauri updater) ----
type Pending = { version: string; download: (cb?: (e: { event: string; data?: { chunkLength?: number; contentLength?: number } }) => void) => Promise<void>; install: () => Promise<void> };
let pending: Pending | null = null, running: Promise<'none' | 'ready'> | null = null;
// one check at a time: the timer, the title bar and Settings may all ask, and one download is enough
const checkDesktop = () => running ??= fetchUpdate().finally(() => { running = null; });
async function fetchUpdate(): Promise<'none' | 'ready'> {
  if (pending) return 'ready';
  const { check } = await import('@tauri-apps/plugin-updater');
  const u = await check();
  if (!u) return 'none';
  upd.version = u.version; upd.progress = 0; upd.downloading = true;
  let total = 0, got = 0;
  try {
    await u.download(e => {                                 // fetched in the background, then you are asked to restart
      if (e.event === 'Started') total = e.data?.contentLength ?? 0;
      else if (e.event === 'Progress') { got += e.data?.chunkLength ?? 0; upd.progress = total ? Math.round((100 * got) / total) : 0; }
    });
  } finally { upd.downloading = false; }
  pending = u as unknown as Pending; upd.ready = true;
  return 'ready';
}

export function startUpdates() {
  if (isNative) return;                                        // a new APK or AltStore replaces the phone apps
  if (isDesktop) {
    const run = () => checkDesktop().catch(() => { /* offline or no release yet: try again later */ });
    setTimeout(run, 5000); setInterval(run, 4 * 60 * 60 * 1000);
    return;
  }
  apply = registerSW({
    immediate: true,
    onNeedRefresh() { upd.ready = true; },
    onRegisteredSW(_url, r) { reg = r; if (r) setInterval(() => r.update().catch(() => {}), 60 * 60 * 1000); },   // look again every hour
  });
}
export async function applyUpdate() {
  if (isDesktop) {
    if (!pending || upd.installing) return;
    upd.installing = true;
    try {
      await pending.install();                                 // on Windows the installer closes the app; this is the restart
      const { relaunch } = await import('@tauri-apps/plugin-process'); await relaunch();
    } catch { upd.msg = 'The update could not be installed. Try again, or download it from the releases page.'; upd.installing = false; }
    return;
  }
  await apply?.(true);
}
export async function checkUpdate() {
  upd.checking = true; upd.msg = '';
  try {
    if (isDesktop) upd.msg = (await checkDesktop()) === 'ready' ? `Version ${upd.version} is ready.` : 'You have the latest version.';
    else if (isNative) upd.msg = 'New versions arrive through AltStore on iPhone, or as a new APK on the releases page for Android.';
    else if (!reg) upd.msg = 'Updates are checked in the installed app, not in the dev server.';
    else { await reg.update(); await new Promise(r => setTimeout(r, 800)); upd.msg = upd.ready ? 'A new version is ready.' : 'You have the latest version.'; }
  } catch { upd.msg = 'Could not check. Are you offline?'; }
  upd.checking = false;
}
