// Live captions and the lens, as seen by the main window. A feature of its own: it translates and looks words up.
// The caption overlay and the lens are plain screens: they get a "view" to draw and send back what was clicked.
import { bridge } from './bridge';
import { kvGet, kvSet } from './kv';
import { pieces, wordCard, type Piece, type WordCard } from './words';
import { speakSeq } from './audio';

export type CaptionMode = 'both' | 'de' | 'reveal';
export interface OverlayView { listening: boolean; mode: CaptionMode; size: number; bg: number; reveal: boolean; partial: string; card: WordCard | null; lines: { id: number; pieces: Piece[]; en: string }[] }
export interface LensView { lines: { pieces: Piece[]; en: string }[] | null; card: WordCard | null; error?: string }
export type Action = { type: 'ready' | 'hear' | 'close' | 'stop' | 'english' | 'app' } | { type: 'size'; by: number } | { type: 'word'; word: string } | { type: 'lines'; texts: string[] };
interface Info { ready: boolean; running: boolean; downloading: boolean; download: number; taken_keys: string[] }

export const KEYS: [string, string][] = [['C', 'Start or stop captions'], ['W', 'Pause or play the video'], ['E', 'Show or hide the English'], ['L', 'Read the screen (lens)']];

const SKEY = 'deutsch.live';
function stored(): { mode: CaptionMode; size: number; bg: number } {
  const usual = { mode: 'both' as CaptionMode, size: 30, bg: 0.78 };
  try { return { ...usual, ...JSON.parse(kvGet(SKEY) ?? '{}') }; } catch { return usual; }
}
export const look = $state(stored());
export const live = $state<{ info: Info | null; running: boolean; busy: boolean; error: string; partial: string; got: number; reveal: boolean;
  lines: { id: number; de: string; en: string }[]; card: WordCard | null }>({
  info: null, running: false, busy: false, error: '', partial: '', got: 0, reveal: false, lines: [], card: null,
});

const why = (e: unknown) => (e instanceof Error ? e.message : String(e));
const translate = (de: string) => bridge!.translate(de);

function overlayView(): OverlayView {
  return { listening: live.running, mode: look.mode, size: look.size, bg: look.bg, reveal: live.reveal, partial: live.partial,
    card: $state.snapshot(live.card), lines: live.lines.slice(-2).map(l => ({ id: l.id, en: l.en, pieces: pieces(l.de) })) };
}
const show = () => { void bridge?.emitTo('overlay', 'overlay-view', overlayView()); };

export async function refresh() { if (bridge) live.info = await bridge.invoke<Info>('live_info'); }

export function setLook(change: Partial<typeof look>) {
  Object.assign(look, change);
  try { kvSet(SKEY, JSON.stringify(look)); } catch { /* storage blocked */ }
  show();
}

export async function start() {
  if (!bridge || live.running || live.busy) return;
  live.busy = true; live.error = '';
  try {
    await refresh();
    if (!live.info?.ready) throw new Error('Download the language models first.');
    await translate('Hallo.');                       // load the translator before the first sentence arrives
    live.lines = []; live.partial = ''; live.card = null; live.reveal = false;
    await bridge.invoke('overlay_open');
    await bridge.invoke('live_start');
    live.running = true; show();
  } catch (e) {
    live.error = why(e);
    await bridge.invoke('overlay_close').catch(() => {});
  } finally { live.busy = false; }
}
export async function stop() {
  if (!bridge || !live.running) return;
  live.running = false; live.partial = ''; live.card = null;
  await bridge.invoke('live_stop').catch(e => (live.error = why(e)));
  await bridge.invoke('overlay_close').catch(e => (live.error = why(e)));
}

let nextId = 0;
async function caption(c: { text: string; done: boolean }) {
  if (!live.running && !c.done) return;
  if (!c.done) { live.partial = c.text; show(); return; }
  const id = ++nextId;
  live.partial = ''; live.reveal = false;
  live.lines.push({ id, de: c.text, en: '' });
  show();
  try {
    const en = await translate(c.text), line = live.lines.find(l => l.id === id);
    if (line) { line.en = en; show(); }
  } catch (e) { live.error = 'Translation failed: ' + why(e); }
}

export function hear(w: WordCard) { void speakSeq([{ text: w.de, lang: 'target' }]); }

async function overlayAction(a: Action) {
  if (a.type === 'ready') return show();
  if (a.type === 'stop') return stop();
  if (a.type === 'app') return void bridge!.invoke('app_show');
  if (a.type === 'english') return setLook({ mode: look.mode === 'de' ? 'both' : 'de' });
  if (a.type === 'size') return setLook({ size: Math.min(48, Math.max(20, look.size + a.by)) });
  try {
    if (a.type === 'word') live.card = await wordCard(a.word, translate);
    else if (a.type === 'hear' && live.card) hear(live.card);
    else if (a.type === 'close') live.card = null;
  } catch (e) { live.error = 'Translation failed: ' + why(e); }
  show();
}

// ---- the lens ----
let seen: string[] = [], english: string[] = [], lensCard: WordCard | null = null;
const lensShow = (error?: string) => {
  const v: LensView = { lines: seen.length ? seen.map((de, i) => ({ en: english[i] ?? '', pieces: pieces(de) })) : null, card: lensCard, error };
  void bridge?.emitTo('lens', 'lens-view', v);
};
export async function openLens(hideFirst = false) {
  if (!bridge) return;
  live.error = '';
  try {
    await refresh();
    if (!live.info?.ready) throw new Error('Download the language models first.');
    seen = []; english = []; lensCard = null;
    await bridge.invoke('lens_open', { hideMain: hideFirst });   // from the app's own button, the app steps aside for the picture
  } catch (e) { live.error = why(e); }
}
async function lensAction(a: Action) {
  try {
    if (a.type === 'lines') {
      const mine = (seen = a.texts); english = []; lensCard = null; lensShow();
      for (let i = 0; i < mine.length; i++) {
        const en = await translate(mine[i]);
        if (seen !== mine) return;                    // a new box was drawn meanwhile
        english[i] = en; lensShow();
      }
      return;
    }
    if (a.type === 'word') lensCard = await wordCard(a.word, translate);
    else if (a.type === 'hear' && lensCard) hear(lensCard);
    else if (a.type === 'close') lensCard = null;
    lensShow();
  } catch (e) { lensShow('Translation failed: ' + why(e)); }
}

export async function downloadModels() {
  if (!bridge || !live.info) return;
  live.info.downloading = true; live.error = ''; live.got = 0;
  try { await bridge.invoke('models_download'); }
  catch (e) { live.error = why(e); }
  await refresh();
}
export async function deleteModels() {
  if (!bridge) return;
  live.error = '';
  try { await bridge.invoke('models_delete'); } catch (e) { live.error = why(e); }
  await refresh();
}

let listening = false;
/** Called once by the app: from then on captions and keys work whichever screen is open. */
export async function initLive() {
  if (!bridge || listening) return;
  listening = true;
  await bridge.listen<{ text: string; done: boolean }>('caption', c => void caption(c));
  await bridge.listen<number>('models-progress', n => { live.got = n; });
  await bridge.listen<Action>('overlay-action', a => void overlayAction(a));
  await bridge.listen<Action>('lens-action', a => void lensAction(a));
  await bridge.listen<string>('hotkey', k => {
    if (k === 'captions') void (live.running ? stop() : start());
    else if (k === 'lens') void openLens();
    else if (live.running && k === 'english') { live.reveal = !live.reveal; show(); }
  });
  await refresh();
  if (live.info?.running) { await bridge.invoke('live_stop'); await bridge.invoke('overlay_close'); }   // the page was reloaded mid-session
}
