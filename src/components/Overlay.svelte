<script lang="ts">
  import { onMount } from 'svelte';
  import { bridge } from '../lib/bridge';
  import type { OverlayView, Action } from '../lib/live.svelte';
  import WordPop from './WordPop.svelte';

  // The caption window: a see-through strip with a box only as big as the words. The last two sentences, large German over English.
  // Clicks pass through to the video. Over the box the mouse is caught instead and a small toolbar appears (the Windows side tells us).
  let v = $state<OverlayView | null>(null), over = $state(false), quiet = $state(false), box = $state<HTMLElement>();
  const send = (a: Action) => { void bridge!.emitTo('main', 'overlay-action', a); };
  onMount(async () => {
    await bridge!.listen<OverlayView>('overlay-view', next => (v = next));
    await bridge!.listen<boolean>('overlay-hover', on => (over = on));
    send({ type: 'ready' });
  });
  const english = $derived(!!v && (v.mode === 'both' || v.reveal));

  // after a few quiet seconds the box fades away, unless the mouse is on it or a word is open
  const latest = $derived(v ? `${v.lines.at(-1)?.id}|${v.lines.at(-1)?.en}|${v.partial}` : '');
  $effect(() => {
    void latest; quiet = false;
    const t = setTimeout(() => (quiet = true), 7000);
    return () => clearTimeout(t);
  });
  const faded = $derived(quiet && !over && !v?.card);

  // tell the Windows side where the visible box is, so it only catches the mouse there
  $effect(() => {
    if (!box) return;
    const report = () => {
      const r = box!.getBoundingClientRect();
      void bridge!.invoke('overlay_box', faded ? { x: 0, y: 0, width: 0, height: 0 } : { x: r.x, y: r.y, width: r.width, height: r.height });
    };
    const watch = new ResizeObserver(report);
    watch.observe(box); report();
    return () => watch.disconnect();
  });
</script>

{#if v}
  <div class="dock">
    <div class="box" class:faded bind:this={box} style="--size:{v.size}px;--bg:{v.bg}">
      {#if over}
        <div class="bar" data-tauri-drag-region>
          <span data-tauri-drag-region>Drag to move</span>
          <button onclick={() => void bridge!.invoke('media_toggle')} aria-label="Pause or play the video">Pause</button>
          <button onclick={() => send({ type: 'english' })} aria-pressed={english}>English</button>
          <button onclick={() => send({ type: 'size', by: -2 })} aria-label="Smaller text">A−</button>
          <button onclick={() => send({ type: 'size', by: 2 })} aria-label="Larger text">A+</button>
          <button onclick={() => send({ type: 'app' })}>Achso</button>
          <button onclick={() => send({ type: 'stop' })}>Stop</button>
        </div>
      {/if}
      {#if v.card}<WordPop card={v.card} {send} />{/if}
      <div class="lines" aria-live="polite">
        {#each v.lines as l, i (l.id)}
          <div class:old={i < v.lines.length - 1 || !!v.partial}>
            <p class="de" lang="de">{#each l.pieces as p}{#if p.word}<button class="w" onclick={() => send({ type: 'word', word: p.t })}>{p.t}</button>{:else}<span>{p.t}</span>{/if}{/each}</p>
            {#if english && l.en}<p class="en">{l.en}</p>{/if}
          </div>
        {/each}
        {#if v.partial}<p class="de part" lang="de">{v.partial}</p>
        {:else if !v.lines.length}<p class="en">Listening. Machine captions can be wrong.</p>{/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .dock { position: fixed; inset: 0; display: flex; align-items: flex-end; justify-content: center; user-select: none; }
  .box { display: flex; flex-direction: column; gap: 8px; max-width: 100%; box-sizing: border-box; padding: 10px 20px 12px; border-radius: 14px; background: rgb(6 9 20 / var(--bg)); color: #fff; opacity: 1; transition: opacity .15s ease-out; }
  .box.faded { opacity: 0; transition-duration: .8s; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font: 13px "Inter", system-ui, sans-serif; color: #c3cdec; cursor: move; }
  .bar span { flex: 1; min-width: 80px; }
  .bar button { min-height: 32px; min-width: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid #38477a; background: #121a31; color: #fff; font: 600 12px "Inter", system-ui, sans-serif; cursor: pointer; }
  .bar button[aria-pressed='true'] { background: #2a3d78; }
  .bar button:hover, .bar button:focus-visible { background: #1d2a52; }
  .lines { display: flex; flex-direction: column; gap: 6px; text-align: center; text-shadow: 0 1px 3px #000; }
  p { margin: 0; }
  .de { font: 600 var(--size)/1.3 "Source Serif 4", Georgia, serif; text-wrap: balance; }
  .en { font: 500 calc(var(--size) * .62)/1.35 "Inter", system-ui, sans-serif; color: #c3cdec; }
  .old .de { opacity: .72; }
  .part { opacity: .85; }
  .w { font: inherit; color: inherit; text-shadow: inherit; background: none; border: 0; padding: 0; border-radius: 4px; cursor: pointer; }
  .w:hover, .w:focus-visible { background: rgb(122 155 255 / .35); outline: 0; }
</style>
