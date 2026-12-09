<script lang="ts">
  import { onMount } from 'svelte';
  import { bridge } from '../lib/bridge';
  import type { LensView, Action } from '../lib/live.svelte';
  import WordPop from './WordPop.svelte';

  // The lens: a still picture of the screen. Drag a box; English is drawn over each German line found in it.
  interface Found { text: string; x: number; y: number; width: number; height: number }
  type Box = { x0: number; y0: number; x1: number; y1: number };
  let canvas: HTMLCanvasElement;
  let shot = $state({ width: 1, height: 1 }), box = $state<Box | null>(null), dragging = false;
  let found = $state<Found[]>([]), v = $state<LensView>({ lines: null, card: null });
  let note = $state('Drag a box around German text'), open = $state<number | null>(null), over = $state<number | null>(null), height = $state(800);

  const send = (a: Action) => { void bridge!.emitTo('main', 'lens-action', a); };
  const close = () => { void bridge!.invoke('lens_close'); };

  onMount(async () => {
    await bridge!.listen<LensView>('lens-view', next => { v = next; if (next.error) note = next.error; });
    try {
      const data = await bridge!.invoke<ArrayBuffer>('lens_image'), head = new DataView(data);
      const width = head.getUint32(0, true), h = head.getUint32(4, true);
      shot = { width, height: h };
      canvas.width = width; canvas.height = h;
      canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data, 8, width * h * 4), width, h), 0, 0);
    } catch (e) { note = String(e); }
  });

  function down(e: PointerEvent) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button,.sheet')) return;
    dragging = true; box = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY }; found = []; open = null; v = { lines: null, card: null };
  }
  function move(e: PointerEvent) { if (dragging && box) box = { ...box, x1: e.clientX, y1: e.clientY }; }
  async function up() {
    if (!dragging || !box) return;
    dragging = false;
    const sx = shot.width / canvas.clientWidth, sy = shot.height / canvas.clientHeight;
    const x = Math.round(Math.min(box.x0, box.x1) * sx), y = Math.round(Math.min(box.y0, box.y1) * sy);
    const w = Math.round(Math.abs(box.x1 - box.x0) * sx), h = Math.round(Math.abs(box.y1 - box.y0) * sy);
    if (w < 8 || h < 8) { box = null; return; }
    note = 'Reading…';
    try {
      found = await bridge!.invoke<Found[]>('lens_read', { x, y, width: w, height: h });
      note = found.length ? 'Hover for the German, click a line for its words. Esc closes.' : 'No text found there. Try a larger box.';
      if (found.length) send({ type: 'lines', texts: found.map(f => f.text) });
    } catch (e) { note = String(e); }
  }
  const pct = (n: number, of: number) => `${(100 * n) / of}%`;
</script>

<svelte:window bind:innerHeight={height} onkeydown={e => { if (e.key === 'Escape') close(); }} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="lens" onpointerdown={down} onpointermove={move} onpointerup={up}>
  <canvas bind:this={canvas} aria-label="Picture of your screen"></canvas>
  {#if box && !found.length}
    <div class="box" style="left:{Math.min(box.x0, box.x1)}px;top:{Math.min(box.y0, box.y1)}px;width:{Math.abs(box.x1 - box.x0)}px;height:{Math.abs(box.y1 - box.y0)}px"></div>
  {/if}
  {#each found as f, i}
    <button class="found" style="left:{pct(f.x, shot.width)};top:{pct(f.y, shot.height)};min-width:{pct(f.width, shot.width)};min-height:{pct(f.height, shot.height)};font-size:{Math.max(12, (f.height / shot.height) * height * 0.72)}px"
      onpointerenter={() => (over = i)} onpointerleave={() => (over = null)} onfocus={() => (over = i)} onblur={() => (over = null)} onclick={() => (open = i)}>
      {#if over === i}<span lang="de">{f.text}</span>{:else}{v.lines?.[i]?.en || '…'}{/if}
    </button>
  {/each}

  <div class="sheet">
    {#if v.card}<WordPop card={v.card} {send} />{/if}
    {#if open !== null && v.lines?.[open]}
      <p class="de" lang="de">{#each v.lines[open].pieces as p}{#if p.word}<button class="w" onclick={() => send({ type: 'word', word: p.t })}>{p.t}</button>{:else}<span>{p.t}</span>{/if}{/each}</p>
      <p>{v.lines[open].en}</p>
    {/if}
    <div class="foot"><span role="status">{note}</span><button class="shut" onclick={close}>Close</button></div>
  </div>
</div>

<style>
  .lens { position: fixed; inset: 0; cursor: crosshair; user-select: none; touch-action: none; background: #060914; overflow: hidden; }
  canvas { width: 100%; height: 100%; display: block; filter: brightness(.82); }
  .box { position: absolute; border: 2px solid #7a9bff; background: rgb(122 155 255 / .16); pointer-events: none; }
  .found { position: absolute; padding: 0 4px; border: 0; border-radius: 3px; background: #121a31; color: #fff; font-family: "Inter", system-ui, sans-serif; line-height: 1.15; text-align: left; white-space: nowrap; cursor: pointer; }
  .found:hover, .found:focus-visible { background: #1d2a52; outline: 2px solid #7a9bff; z-index: 1; }
  .sheet { position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%); width: min(760px, calc(100vw - 32px)); box-sizing: border-box; display: grid; gap: 8px; padding: 12px; border-radius: 14px; background: rgb(6 9 20 / .94); border: 1px solid #38477a; color: #eef2ff; font: 15px "Inter", system-ui, sans-serif; cursor: default; z-index: 2; }
  p { margin: 0; text-align: center; }
  .de { font: 600 24px/1.4 "Source Serif 4", Georgia, serif; }
  .w { font: inherit; color: inherit; background: none; border: 0; padding: 0; border-radius: 4px; cursor: pointer; }
  .w:hover, .w:focus-visible { background: rgb(122 155 255 / .35); outline: 0; }
  .foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; color: #c3cdec; font-size: 13px; }
  .shut { min-height: 40px; padding: 0 16px; border-radius: 8px; border: 1px solid #38477a; background: transparent; color: #fff; font: 600 13px "Inter", system-ui, sans-serif; cursor: pointer; }
</style>
