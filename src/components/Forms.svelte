<script lang="ts">
  import type { Card } from '../lib/data';
  import { speakForm } from '../lib/audio';
  import { S } from '../lib/store.svelte';
  let { c, big = false }: { c: Card; big?: boolean } = $props();
  const cols = $derived([['Infinitiv', c.say], ['Präteritum', c.forms[0]], ['Perfekt', c.forms[1]]] as const);
</script>

<!-- principal parts of a verb; each form has its own play button -->
<div class="forms" class:big>
  {#each cols as [label, word], i}
    <div>
      <small>{label}</small>
      <b lang={S.set.lang}>{word}</b>
      <button class="fplay" onclick={() => speakForm(c, i)} aria-label="Hear {label}: {word}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>
      </button>
    </div>
  {/each}
</div>
