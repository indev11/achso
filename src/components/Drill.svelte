<script lang="ts">
  import { onDestroy } from 'svelte';
  import { CARDS, cleanDe, type Card } from '../lib/data';
  import { S, ui } from '../lib/store.svelte';
  import { LEVEL_OPTIONS, levelValue, setLevel, shuf, recordResult } from '../lib/study';
  import { check, checkSentence, type Verdict } from '../lib/answer';
  import { speakFront, speakSeq, stop } from '../lib/audio';
  import { lookup, wordsOf } from '../lib/reader';
  import { langOf } from '../lib/langs';
  import { plural } from '../lib/view';
  import Seg from './Seg.svelte';
  import Spk from './Spk.svelte';

  // Free practice with no fixed length: translate, fill the blanks, or write what you hear. End it whenever you like.
  let { kind }: { kind: 'translate' | 'cloze' | 'dictation' } = $props();
  type Tile = { id: number; w: string };
  interface Item { c: Card; dir: 'en-target' | 'target-en'; prompt: string; expected: string; bank: Tile[]; before: string; after: string; options: string[] }

  const L = $derived(langOf(S.set.lang)), CODE = $derived(L.code.toUpperCase());
  const pool = $derived(CARDS.filter(c => (c.deck === 's' || c.deck === 'p') && S.set.levels.includes(c.lvl) && (kind !== 'cloze' || wordsOf(c.say).length >= 4)));
  const SPEEDS = [0.6, 0.8, 1, 1.2];

  let phase = $state<'setup' | 'play' | 'done'>('setup');
  let it = $state<Item | null>(null), typed = $state(''), picked = $state<number[]>([]), choice = $state(''), revealed = $state(false);
  let verdict = $state<Verdict | null>(null), skipped = $state(false);
  let n = $state(0), ok = $state(0), missed = $state<Card[]>([]);
  let recent: string[] = [];

  const toTarget = $derived(it?.dir === 'en-target');
  const mode = $derived(kind === 'translate' ? S.set.bmode : kind === 'cloze' ? S.set.cmode : 'type');
  const answer = $derived(kind === 'cloze' ? (S.set.cmode === 'choose' ? choice : typed) : mode === 'bank' ? picked.map(k => it!.bank.find(t => t.id === k)!.w).join(' ') : typed);
  const words = (s: string) => s.split(/\s+/).filter(Boolean);

  function build(c: Card): Item {
    const dir = kind === 'translate' && (S.set.bdir === 'target-en' || (S.set.bdir === 'mixed' && Math.random() < .5)) ? 'target-en' : 'en-target';
    const it: Item = { c, dir, prompt: '', expected: '', bank: [], before: '', after: '', options: [] };
    if (kind === 'translate') {
      it.prompt = dir === 'en-target' ? c.en : c.say; it.expected = dir === 'en-target' ? c.say : c.en;
      const want = words(it.expected), other = pool.filter(q => q !== c).flatMap(q => words(dir === 'en-target' ? q.say : q.en)).filter(w => !want.includes(w));
      it.bank = shuf([...want, ...shuf([...new Set(other)]).slice(0, 3)].map((w, id) => ({ id, w })));
    } else if (kind === 'cloze') {
      const toks = [...c.say.matchAll(/[\p{L}][\p{L}'’-]*/gu)].filter(m => m[0].length >= 4 && m.index! > 0);
      const known = toks.filter(m => lookup(m[0]));
      const m = shuf([...(known.length ? known : toks)])[0] ?? [...c.say.matchAll(/[\p{L}]+/gu)].pop()!;
      it.before = c.say.slice(0, m.index); it.after = c.say.slice(m.index! + m[0].length); it.expected = m[0]; it.prompt = c.en;
      const others = [...new Set(pool.filter(q => q !== c).flatMap(q => wordsOf(q.say)).filter(w => w.length >= 4 && w.toLowerCase() !== m[0].toLowerCase() && /^\p{Lu}/u.test(w) === /^\p{Lu}/u.test(m[0])))];
      it.options = shuf([m[0], ...shuf(others).slice(0, 3)]);
    } else { it.expected = c.say; it.prompt = c.en; }
    return it;
  }
  function next() {
    stop(); verdict = null; skipped = false; typed = ''; picked = []; choice = ''; revealed = false;
    const fresh = pool.filter(c => !recent.includes(c.id)), c = shuf([...(fresh.length ? fresh : pool)])[0];
    recent = [c.id, ...recent].slice(0, Math.min(25, Math.floor(pool.length / 2)));
    it = build(c);
    if (kind === 'dictation') speakSeq([{ text: cleanDe(c.say), lang: 'target' }]); else if (it.dir === 'target-en') speakFront(c);
  }
  function start() { if (!pool.length) return; n = 0; ok = 0; missed = []; recent = []; phase = 'play'; ui.blind = true; next(); }
  function finish() { stop(); phase = 'done'; ui.blind = false; }
  function grade(good: boolean) { if (!it) return; n++; if (good) ok++; else missed = [...missed, it.c]; recordResult(it.c.id, good); }
  function submit(giveUp = false) {
    if (verdict || !it) return;
    skipped = giveUp;
    verdict = giveUp ? 'wrong' : kind === 'cloze' ? check(answer, it.expected) : checkSentence(answer, it.expected);
    grade(verdict !== 'wrong');
    if (kind !== 'translate' || it.dir === 'en-target') speakSeq([{ text: cleanDe(it.c.say), lang: 'target' }]);
  }
  function selfMark(good: boolean) { grade(good); next(); }
  const add = (t: Tile) => { if (!verdict && !picked.includes(t.id)) picked = [...picked, t.id]; };
  const drop = (id: number) => { if (!verdict) picked = picked.filter(k => k !== id); };
  const ins = (ch: string) => { typed += ch; };
  const focusIn = (e: HTMLElement) => { e.focus({ preventScroll: true }); };
  const cycle = () => { S.set.rate = SPEEDS.find(v => v > S.set.rate + .01) ?? SPEEDS[0]; };
  onDestroy(() => { ui.blind = false; stop(); });

  function onkey(e: KeyboardEvent) {
    if (phase !== 'play' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter') { e.preventDefault(); if (verdict) next(); else if (revealed) return; else if (mode === 'reveal') revealed = true; else if (answer.trim()) submit(); }
    else if (e.key === 'Escape') finish();
  }
  const VERDICT = { right: 'Correct', close: 'Almost, mind the spelling', wrong: 'Not quite' };
  const TITLES = { translate: 'Translate', cloze: 'Fill the blanks', dictation: 'Dictation' };
</script>

<svelte:window onkeydown={onkey} />

{#if phase === 'setup'}
  <section class="panel cmd" aria-label="{TITLES[kind]} setup">
    <p class="muted">{kind === 'translate' ? 'You get a sentence in one language and write, build or reveal it in the other.' : kind === 'cloze' ? 'A word is missing from a sentence. Fill it in.' : 'Listen to a sentence and write what you hear.'} There is no set length. End the session whenever you like.</p>
    <div class="cmdrow">
      <label class="pick">Level
        <select value={levelValue()} onchange={e => setLevel(e.currentTarget.value)} aria-label="Level">{#each LEVEL_OPTIONS as [v, l]}<option value={v}>{l}</option>{/each}</select>
      </label>
      {#if kind === 'translate'}
        <div class="pick"><span>Translate</span>
          <Seg flags label="Direction" items={[['en-target', `EN → ${CODE}`], ['target-en', `${CODE} → EN`], ['mixed', 'Both ways']]} value={S.set.bdir} onpick={v => S.set.bdir = v as typeof S.set.bdir} /></div>
        <div class="pick"><span>Answer by</span>
          <Seg label="Answer with" items={[['bank', 'Word bank'], ['type', 'Writing'], ['reveal', 'Reveal and learn']]} value={S.set.bmode} onpick={v => S.set.bmode = v as typeof S.set.bmode} /></div>
      {:else if kind === 'cloze'}
        <div class="pick"><span>Answer by</span>
          <Seg label="Answer with" items={[['choose', 'Choosing'], ['type', 'Writing']]} value={S.set.cmode} onpick={v => S.set.cmode = v as typeof S.set.cmode} /></div>
      {:else}
        <div class="pick"><span>Voice speed</span><button class="btn sm" onclick={cycle} aria-label="Voice speed {+S.set.rate.toFixed(2)}×, tap to change">{+S.set.rate.toFixed(2)}×</button></div>
      {/if}
    </div>
    {#if pool.length}
      <button class="btn primary block go" onclick={start}>Start</button>
      <p class="muted small">{plural(pool.length, 'sentence')} to draw from at this level.</p>
    {:else}<p class="muted">Nothing at this level yet. Pick another level.</p>{/if}
  </section>
{:else if phase === 'play' && it}
  <div class="stage blind" data-esc>
    <div class="top-actions">
      <button class="link back2" onclick={finish} aria-label="End the session"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>End session</button>
      <span class="cnt">Question {n + (verdict || revealed ? 0 : 1)}</span>
      <span class="tr"><span class="score" aria-label="{ok} right, {n - ok} missed">{ok} ✓ · {n - ok} ✗</span></span>
    </div>

    {#key it.c.id + n}
      <section class="panel q" aria-label="Question">
        {#if kind === 'translate'}
          <span class="ask">Translate to {toTarget ? L.name : 'English'}</span>
          <div class="qtext" lang={toTarget ? 'en' : S.set.lang}>{it.prompt}{#if !toTarget}<Spk c={it.c} lang="target" />{/if}</div>
        {:else if kind === 'cloze'}
          <span class="ask">Fill the blank</span>
          <div class="qtext" lang={S.set.lang}>{it.before}<span class="blank" class:filled={!!answer}>{verdict ? it.expected : answer || '      '}</span>{it.after}</div>
          <p class="en">{it.prompt}</p>
        {:else}
          <span class="ask">Listen and write what you hear</span>
          <div class="qtext"><button class="btn sm" onclick={() => speakSeq([{ text: cleanDe(it!.c.say), lang: 'target' }])} aria-label="Play the sentence again">▶ Play again</button>
            <button class="btn sm" onclick={cycle} aria-label="Voice speed {+S.set.rate.toFixed(2)}×, tap to change">{+S.set.rate.toFixed(2)}×</button></div>
        {/if}

        {#if mode === 'reveal' && kind === 'translate'}
          {#if revealed}
            <div class="fb v-close" role="status"><b>Answer</b><span class="ans" lang={toTarget ? S.set.lang : 'en'}>{it.expected}</span><span class="spks"><Spk c={it.c} lang="target" /><Spk c={it.c} lang="en" /></span></div>
          {/if}
        {:else if kind === 'cloze' && S.set.cmode === 'choose'}
          <div class="opts" role="group" aria-label="Choices" lang={S.set.lang}>
            {#each it.options as o}<button class="tile" class:on={choice === o} onclick={() => { if (!verdict) { choice = o; submit(); } }} disabled={!!verdict && choice !== o && o !== it.expected} >{o}</button>{/each}
          </div>
        {:else if mode === 'bank'}
          <div class="line" aria-label="Your answer" lang={toTarget ? S.set.lang : 'en'}>
            {#each picked as k (k)}<button class="tile on" onclick={() => drop(k)} disabled={!!verdict}>{it.bank.find(t => t.id === k)!.w}</button>{/each}
            {#if !picked.length}<span class="muted hint">Tap the words in order</span>{/if}
          </div>
          <div class="bank" aria-label="Word bank" lang={toTarget ? S.set.lang : 'en'}>
            {#each it.bank as t (t.id)}<button class="tile" onclick={() => add(t)} disabled={picked.includes(t.id) || !!verdict}>{t.w}</button>{/each}
          </div>
        {:else}
          <input class="typeline" bind:value={typed} use:focusIn aria-label="Your answer" autocomplete="off" autocapitalize="off" spellcheck="false" disabled={!!verdict}
            placeholder={kind === 'cloze' ? 'The missing word' : kind === 'dictation' ? `Write the ${L.name} you hear` : toTarget ? `Write it in ${L.name}` : 'Write it in English'} lang={kind === 'translate' && !toTarget ? 'en' : S.set.lang}>
          {#if (kind !== 'translate' || toTarget) && L.code === 'de'}<div class="umlauts" aria-label="Special letters">{#each ['ä', 'ö', 'ü', 'ß'] as ch}<button class="chip" onclick={() => ins(ch)} disabled={!!verdict}>{ch}</button>{/each}</div>{/if}
        {/if}

        {#if verdict}
          <div class="fb v-{verdict}" role="status">
            <b>{skipped ? 'Here is the answer' : VERDICT[verdict]}</b>
            {#if kind === 'cloze'}<span class="ans" lang={S.set.lang}>{it.c.say}</span><span class="muted">{it.c.en}</span>
            {:else if kind === 'dictation'}<span class="ans" lang={S.set.lang}>{it.c.say}</span><span class="muted">{it.c.en}</span>
            {:else}<span class="ans" lang={toTarget ? S.set.lang : 'en'}>{it.expected}</span>{/if}
            <span class="spks"><Spk c={it.c} lang="target" />{#if kind !== 'dictation'}<Spk c={it.c} lang="en" />{/if}</span>
          </div>
        {/if}
      </section>
    {/key}

    <div class="ctl">
      {#if verdict}
        <button class="btn primary block reveal" onclick={next}>Continue <kbd>Enter</kbd></button>
      {:else if mode === 'reveal' && kind === 'translate'}
        {#if revealed}
          <div class="mark">
            <button class="btn miss" onclick={() => selfMark(false)}>Missed</button>
            <button class="btn got" onclick={() => selfMark(true)}>Got it</button>
          </div>
        {:else}<button class="btn primary block reveal" onclick={() => revealed = true}>Reveal answer <kbd>Enter</kbd></button>{/if}
      {:else if kind === 'cloze' && S.set.cmode === 'choose'}
        <button class="btn block" onclick={() => submit(true)}>I don't know</button>
      {:else}
        <div class="mark">
          <button class="btn" onclick={() => submit(true)}>I don't know</button>
          <button class="btn primary" onclick={() => submit()} disabled={!answer.trim()}>Check <kbd>Enter</kbd></button>
        </div>
      {/if}
    </div>
  </div>
{:else}
  <section class="panel result" role="status" aria-label="Session result">
    <b>{ok} of {n} right.</b>
    <span class="muted">{n ? Math.round(100 * ok / n) : 0}% · answers count toward your streak. Missed ones are in Flashcards → Missed.</span>
    {#if missed.length}
      <div class="mlist">{#each missed.slice(0, 8) as m}<div><span lang={S.set.lang}>{m.say}</span> <span class="muted">{m.en}</span></div>{/each}
        {#if missed.length > 8}<span class="muted">and {missed.length - 8} more</span>{/if}</div>
    {/if}
    <div class="acts"><button class="btn primary" onclick={start}>Keep going</button><button class="link" onclick={() => phase = 'setup'}>Change setup</button></div>
  </section>
{/if}
