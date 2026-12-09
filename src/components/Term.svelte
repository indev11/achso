<script lang="ts">
  import type { Card } from '../lib/data';
  import { S } from '../lib/store.svelte';
  let { c }: { c: Card } = $props();
  const m = $derived(c.deck === 'w' ? c.say.match(/^(der|die|das)\s+(.*)$/) : null);
</script>

<span lang={S.set.lang}>{#if m}<span class="art {m[1]}">{m[1]}</span> {m[2]}{:else}{c.say}{/if}</span>
