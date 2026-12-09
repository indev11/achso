<script lang="ts">
  import Flag from './Flag.svelte';
  // flags: show "DE" and "EN" inside a label as small flags. The letters stay as hidden text, so the button's name is unchanged.
  let { items, value, onpick, label, flags = false }: { items: [string, string][]; value: string; onpick: (v: string) => void; label?: string; flags?: boolean } = $props();
  const parts = (l: string) => l.split(/\b(DE|EN)\b/);
</script>

<div class="seg" role="group" aria-label={label}>
  {#each items as [v, l]}
    <button aria-pressed={v === value} onclick={() => onpick(v)}>
      {#if flags}{#each parts(l) as p}{#if p === 'DE' || p === 'EN'}<Flag code={p} size={26} />{:else}{p}{/if}{/each}{:else}{l}{/if}
    </button>
  {/each}
</div>
