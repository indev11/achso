<script lang="ts">
  import { onDestroy } from 'svelte';
  import { ui, S } from '../lib/store.svelte';
  import { synonymsOf } from '../lib/data';
  import { examplesOf } from '../lib/examples';
  import { cur, flip, mark, undo, pause, toggleStar, isStarred } from '../lib/study';
  import { sayBoth, stop } from '../lib/audio';
  import { artOf, isLong, CHECK, CROSS } from '../lib/view';
  import { langOf } from '../lib/langs';
  import Term from './Term.svelte';
  import Spk from './Spk.svelte';
  import Forms from './Forms.svelte';
  import Flag from './Flag.svelte';
  import Pl from './Pl.svelte';
  import { check, articleSlip, type Verdict } from '../lib/answer';
  import Shadow from './Shadow.svelte';

  const SPEEDS = [0.6, 0.8, 1, 1.2];
  onDestroy(stop);
  const s = $derived(ui.sess!);
  const c = $derived(cur());
  const L = $derived(langOf(S.set.lang));
  const target = $derived(s.dir === 'target-en');
  const long = $derived(isLong(c));
  const starred = $derived(isStarred(c));

  // type mode: you type the answer, the app checks it, Enter moves on with the suggested mark
  // in today's session a card you have met before is typed, so you cannot just tell yourself "got it"; a brand-new card is shown first
  const typing = $derived(S.set.mode === 'type' || !!s.test || !!s.write || (!!s.daily && !!S.cards[c.id]));
  let typed = $state(''), verdict = $state<Verdict | null>(null);
  $effect(() => { void s.done; typed = ''; verdict = null; });
  const expected = $derived(target ? c.en : [c.say, ...synonymsOf(c)].join(';'));
  const slip = $derived(verdict === 'close' && !target ? articleSlip(typed, c.say) : null);
  const example = $derived(verdict && verdict !== 'right' ? examplesOf(c, 1)[0] : undefined);
  function submit() { if (s.rev) return; verdict = check(typed, expected); flip(); }
  const focusIn = (n: HTMLElement) => { n.focus({ preventScroll: true }); };
  const VERDICT = { right: 'Correct', close: 'Almost, check the spelling', wrong: 'Not quite' };

  function onkey(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).matches('input,select,textarea')) return;
    if (e.key === 'Escape') { pause(); return; }
    if (s.rev && verdict && e.key === 'Enter') { e.preventDefault(); mark(verdict !== 'wrong'); return; }
    if (e.key === 'p' || e.key === 'P') { sayBoth(c); return; }
    if (e.key === 'u' || e.key === 'U' || e.key === 'Backspace') { undo(); return; }
    if (e.key === 's' || e.key === 'S') { toggleStar(c); return; }
    if (!s.rev) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } }
    else if (e.key === '1' || e.key === 'ArrowLeft') mark(false);
    else if (e.key === '2' || e.key === 'ArrowRight') mark(true);
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="stage">
  <div class="top-actions">
    <button class="link back2" onclick={pause} aria-label="Pause and back to menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Menu</button>
    <span class="cnt">{s.done + 1} of {s.total}</span>
    <span class="tr">
      <button class="link spd" onclick={() => S.set.rate = SPEEDS.find(v => v > S.set.rate + .01) ?? SPEEDS[0]} aria-label="Voice speed {+S.set.rate.toFixed(2)}×, tap to change" title="Voice speed">{+S.set.rate.toFixed(2)}×</button>
      <button class="link" onclick={undo} disabled={!s.hist.length} aria-label="Undo last answer">Undo</button>
    </span>
  </div>
  <div class="sbar">
    {#if s.total > 150}
      <div class="ticks" role="progressbar" aria-label="Session progress" aria-valuenow={s.done} aria-valuemin="0" aria-valuemax={s.total}>
        <i class="g" style="flex:{s.got}"></i><i class="m" style="flex:{s.missed.length}"></i><i style="flex:{s.total - s.done}"></i></div>
    {:else}
      <div class="ticks" role="progressbar" aria-label="Session progress" aria-valuenow={s.done} aria-valuemin="0" aria-valuemax={s.total}>
        {#each s.res as r, i}<i class:g={r === 1} class:m={r === 0} class:c={r === undefined && i === s.done}></i>{/each}</div>
    {/if}
  </div>

  {#key s.done}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="flip" class:flipped={s.rev} class:tap={!s.rev && !typing} onclick={() => { if (!s.rev && !typing) flip(); }}>
      <div class="face front paper {artOf(c)}" inert={s.rev}>
        <span class="lang"><Flag code={target ? L.code : 'en'} /></span>
        <span class="ask">{target ? 'What does it mean?' : `How do you say it in ${L.name}?`}</span>
        {#if target}
          <div class="term" class:long><Term {c} /></div><div class="spks"><Spk {c} lang="target" /></div>
        {:else}
          <div class="mean big" class:long>{c.en}</div>
        {/if}
        {#if typing && !s.rev}
          <form class="typebox" onsubmit={e => { e.preventDefault(); submit(); }}>
            <input bind:value={typed} use:focusIn aria-label="Your answer" placeholder={target ? 'Type the English meaning' : `Type it in ${L.name}`}
              autocomplete="off" autocapitalize="off" spellcheck="false" lang={target ? 'en' : S.set.lang}>
            <button class="btn primary sm" type="submit">Check</button>
          </form>
        {/if}
      </div>
      <div class="face back paper {artOf(c)}" inert={!s.rev}>
        <span class="lang"><Flag code={L.code} /><Flag code="en" /></span>
        {#if verdict}<div class="verdict v-{verdict}" role="status">{slip ? `Right word, check the article: ${c.say}` : VERDICT[verdict]}{typed.trim() ? ` · you typed “${typed.trim()}”` : ''}</div>{/if}
        <button class="star" aria-pressed={starred} aria-label={starred ? 'Remove star' : 'Star this card to practise it later'} onclick={() => toggleStar(c)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/></svg>
        </button>
        {#if c.deck === 'v'}
          <Forms {c} big />
        {:else}
          <div class="term" class:long><Term {c} /></div>
          <Pl {c} />
        {/if}
        <div class="mean" class:long>{c.en}</div>
        {#if c.note}<span class="note">{c.note}</span>{/if}
        {#if example}<p class="ex1"><span lang={S.set.lang}>{example.say}</span><br><span class="muted">{example.en}</span></p>{/if}
        <div class="spks"><Spk {c} lang="target" /><Spk {c} lang="en" /></div>
        {#if s.rev}<Shadow {c} />{/if}
      </div>
    </div>
  {/key}

  <div class="ctl">
    {#if !s.rev}
      {#if typing}
        <button class="btn block reveal" onclick={flip}>Reveal answer</button>
      {:else}
        <button class="btn primary block reveal" onclick={flip}>Flip card <kbd>Space</kbd></button>
      {/if}
    {:else}
      <div class="mark">
        <button class="btn miss" class:sugg={verdict === 'wrong'} onclick={() => mark(false)}>{@html CROSS} Missed <kbd>Left</kbd></button>
        <button class="btn got" class:sugg={verdict === 'right' || verdict === 'close'} onclick={() => mark(true)}>{@html CHECK} Got it <kbd>Right</kbd></button>
      </div>
    {/if}
  </div>
  <div class="hints">{#if verdict}<span><kbd>Enter</kbd> continue as {verdict === 'wrong' ? 'Missed' : 'Got it'}</span>{/if}<span><kbd>Space</kbd> flip</span><span><kbd>P</kbd> play audio</span><span><kbd>S</kbd> star</span><span><kbd>U</kbd> undo</span></div>
</div>
