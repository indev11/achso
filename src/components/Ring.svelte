<script lang="ts">
  // A small progress ring with a label inside, like the ones on INDEX 0's topic cards.
  let { done, total, size = 44 }: { done: number; total: number; size?: number } = $props();
  const pct = $derived(total ? Math.round((100 * done) / total) : 0);
</script>

<span class="ring" style="--p:{pct};width:{size}px;height:{size}px" role="img" aria-label="{done} of {total}"><b>{done}</b></span>
