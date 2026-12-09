import { hash, spokenDe, spokenEn, spokenForms, type Card } from './data';
import { S } from './store.svelte';

// Pre-generated neural voices in public/audio/{de,en}/<hash>.mp3; a matching system voice is the fallback.
// Several clips in a row are played one after another with a pause between them.
export interface Step { text: string; lang: 'target' | 'en' }   // 'target' = the language you are learning
const FORM_GAP = 700, LANG_GAP = 900;          // ms between verb forms / between German and English (scaled by speed)

let gen = 0, cancelCurrent: (() => void) | null = null;
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const gap = (ms: number) => ms / S.set.rate;

// Only ever speak with a voice of the right language: silence beats English reading German.
const code = (lang: 'target' | 'en') => (lang === 'en' ? 'en' : S.set.lang);
function tts(t: string, lang: 'target' | 'en', done: () => void) {
  const voice = 'speechSynthesis' in window ? speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith(code(lang))) : undefined;
  if (!voice) { done(); return; }
  const u = new SpeechSynthesisUtterance(t); u.voice = voice; u.lang = voice.lang; u.rate = S.set.rate;
  u.onend = done; u.onerror = done;
  speechSynthesis.speak(u);
}

function playOne({ text, lang }: Step): Promise<void> {
  return new Promise<void>(resolve => {
    const a = new Audio(`${import.meta.env.BASE_URL}audio/${code(lang)}/${hash(text)}.mp3`);
    a.playbackRate = S.set.rate; a.preservesPitch = true;
    let finished = false, fellBack = false;
    const finish = () => { if (finished) return; finished = true; cancelCurrent = null; resolve(); };
    const fallback = () => { if (finished || fellBack) return; fellBack = true; tts(text, lang, finish); };
    cancelCurrent = () => { a.onended = null; a.pause(); finish(); };
    a.onended = finish; a.onerror = fallback;
    // pausing a clip (we do that when a newer one starts) rejects play() with AbortError: that is not a failure
    a.play()?.catch(e => { if (e?.name !== 'AbortError') fallback(); });
  });
}

export function stop() {
  gen++; cancelCurrent?.();
  try { speechSynthesis.cancel(); } catch { /* ignore */ }
}
export async function speakSeq(steps: (Step & { gap?: number })[]) {
  stop(); const mine = gen;
  for (let i = 0; i < steps.length; i++) {
    if (i > 0) { await sleep(gap(steps[i].gap ?? FORM_GAP)); if (mine !== gen) return; }
    await playOne(steps[i]);
    if (mine !== gen) return;
  }
}

const deSteps = (c: Card, from = 0) => spokenForms(c).slice(from).map(text => ({ text, lang: 'target' as const }));
const enStep = (c: Card) => ({ text: spokenEn(c.en), lang: 'en' as const, gap: LANG_GAP });

/** DE button: the German side (a verb plays infinitive, Präteritum, Perfekt with pauses). */
export const speak = (c: Card, lang: 'target' | 'en') => speakSeq(lang === 'target' ? deSteps(c) : [enStep(c)]);
/** One verb form on its own: 0 infinitive, 1 Präteritum, 2 Perfekt. */
export const speakForm = (c: Card, i: number) => speakSeq([deSteps(c)[i]]);
/** German, a pause, then English. */
export const sayBoth = (c: Card) => speakSeq([...deSteps(c), enStep(c)]);
/** When a card appears with German on the front: only the headword (verbs: the infinitive). */
export const speakFront = (c: Card) => speakSeq(deSteps(c).slice(0, 1));
/** When a card is flipped. `germanPlayed`: the headword was already spoken on the front. */
export function playAnswer(c: Card, germanPlayed: boolean) {
  const steps: (Step & { gap?: number })[] = germanPlayed ? deSteps(c, 1) : deSteps(c);
  if (S.set.autoEn) steps.push(enStep(c));
  if (steps.length) speakSeq(steps);
}
export const forms = (c: Card) => spokenForms(c);
export { spokenDe };
