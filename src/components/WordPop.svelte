<script lang="ts">
  import type { WordCard } from '../lib/words';
  import type { Action } from '../lib/live.svelte';
  let { card, send }: { card: WordCard; send: (a: Action) => void } = $props();
</script>

<div class="pop" role="dialog" aria-label="Word: {card.de}">
  <p><b lang="de">{card.de}</b> <span>{card.en}</span>{#if card.forms}<small lang="de">{card.forms}</small>{/if}</p>
  <div>
    <button onclick={() => send({ type: 'hear' })}>Hear</button>
    <button onclick={() => send({ type: 'close' })} aria-label="Close word">×</button>
  </div>
</div>

<style>
  .pop { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 10px 14px; border-radius: 10px; background: #121a31; border: 1px solid #38477a; color: #eef2ff; font: 15px "Inter", system-ui, sans-serif; text-shadow: none; }
  p { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
  b { font: 700 20px "Source Serif 4", Georgia, serif; }
  small { color: #a2b0d2; font-size: 13px; }
  div div { display: flex; gap: 8px; }
  button { min-height: 40px; min-width: 40px; padding: 0 14px; border-radius: 8px; border: 1px solid #38477a; background: transparent; color: inherit; font: 600 13px "Inter", system-ui, sans-serif; cursor: pointer; }
  button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
</style>
