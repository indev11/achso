<script lang="ts">
  import { pluralOf, type Card } from '../lib/data';
  let { c }: { c: Card } = $props();
  const p = $derived(pluralOf(c));
</script>
{#if p}<div class="pl" title="Plural ending (¨ = umlaut)">{p.head}{#if p.end} <span class="pn">{p.end}</span>{/if}</div>{/if}
