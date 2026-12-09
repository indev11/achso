<script lang="ts">
  // A small drawn flag for a language. Windows has no flag emoji (it shows letters), so these are drawn and look the same everywhere.
  // The two-letter code stays in the page as hidden text, so screen readers, search and tests still see "DE" or "EN".
  let { code, size = 20 }: { code: string; size?: number } = $props();
  const c = $derived(code.toLowerCase());
</script>

<span class="flag" style="width:{size}px;height:{Math.round(size * 0.68)}px">
  <svg viewBox="0 0 30 20" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient></defs>
    {#if c === 'de'}
      <rect width="30" height="6.67" fill="#000"/><rect y="6.67" width="30" height="6.67" fill="#dd0000"/><rect y="13.33" width="30" height="6.67" fill="#ffce00"/>
    {:else if c === 'en'}
      <rect width="30" height="20" fill="#fff"/>
      {#each [0, 1, 2, 3] as i}<rect y={i * 5.714} width="30" height="2.857" fill="#bf0a30"/>{/each}
      <rect width="13" height="11.43" fill="#002868"/>
      {#each [2.4, 6.5, 10.6] as x}{#each [2.4, 5.7, 9] as y}<circle cx={x} cy={y} r="1.05" fill="#fff"/>{/each}{/each}
    {:else}
      <rect width="30" height="20" fill="#6b7280"/>
    {/if}
    <rect width="30" height="20" fill="url(#g)"/>
  </svg>
  <span class="sr">{code.toUpperCase()}</span>
</span>

<style>
  .flag{display:inline-block;position:relative;vertical-align:middle;border-radius:3px;overflow:hidden;box-shadow:0 0 0 1px rgb(255 255 255 / .16),0 1px 3px rgb(0 0 0 / .4);flex:none}
  svg{display:block;width:100%;height:100%}
  .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
</style>
