<script lang="ts">
  import type { Profile } from '../lib/store.svelte';
  import { avatarSrc } from '../lib/avatar.svelte';
  let { p, size = 32 }: { p: Profile; size?: number } = $props();
  const src = $derived(avatarSrc(p));
</script>

<span class="avatar" style="width:{size}px;height:{size}px;font-size:{Math.round(size * .42)}px" aria-hidden="true">
  {#if src}<img {src} alt="" draggable="false">{:else}{p.name.slice(0, 1).toUpperCase()}{/if}
</span>
