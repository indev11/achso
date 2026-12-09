<script lang="ts">
  import { onMount } from 'svelte';
  import { CARDS } from '../lib/data';
  import { ui } from '../lib/store.svelte';
  import { upd, applyUpdate, checkUpdate, VERSION } from '../lib/update.svelte';
  import { isDesktop } from '../lib/kv';

  // The bar across the top of the content. In the desktop app the window has no system title bar, so this bar is the title bar:
  // drag it to move the window, double-click to maximise, and the three buttons on the right are minimise, maximise and close.
  let q = $state(''), maximized = $state(false);
  type Win = { minimize: () => Promise<void>; toggleMaximize: () => Promise<void>; close: () => Promise<void>; isMaximized: () => Promise<boolean>; onResized: (f: () => void) => Promise<() => void> };
  let win: Win | null = null;
  onMount(async () => {
    if (!isDesktop) return;
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    win = getCurrentWindow() as unknown as Win;
    maximized = await win.isMaximized();
    await win.onResized(async () => { maximized = await win!.isMaximized(); });
  });
  function search(e: SubmitEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    ui.query = q.trim(); ui.tab = 'library'; ui.library = 'words'; q = ''; (document.activeElement as HTMLElement | null)?.blur(); scrollTo(0, 0);
  }
</script>

<div class="titlebar" data-tauri-drag-region>
  <div class="tnav">
    <button aria-label="Back" onclick={() => history.back()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
    <button aria-label="Forward" onclick={() => history.forward()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
  </div>
  <form class="tsearch" role="search" onsubmit={search}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
    <input id="gsearch" bind:value={q} type="search" aria-label="Search cards" placeholder="Search {CARDS.length.toLocaleString('en')} cards" autocomplete="off">
    <kbd aria-hidden="true">Ctrl K</kbd>
  </form>
  <div class="tright" data-tauri-drag-region>
    {#if isDesktop}
      <button class="upill" class:ready={upd.ready} title="Version {VERSION}. Click to check for updates." disabled={upd.checking || upd.installing}
        onclick={() => upd.ready ? applyUpdate() : checkUpdate()}>
        {upd.installing ? 'Installing…' : upd.ready ? 'Restart to update' : upd.downloading ? `Downloading ${upd.progress}%` : upd.checking ? 'Checking…' : upd.msg.startsWith('Could not') ? 'Check failed, retry' : 'Up to date'}
      </button>
      <div class="wc">
        <button aria-label="Minimise" onclick={() => win?.minimize()}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8"/></svg></button>
        <button aria-label={maximized ? 'Restore' : 'Maximise'} onclick={() => win?.toggleMaximize()}>
          <svg viewBox="0 0 12 12" aria-hidden="true">{#if maximized}<path d="M4 4V2h6v6H8M2 4h6v6H2z"/>{:else}<rect x="2" y="2" width="8" height="8"/>{/if}</svg>
        </button>
        <button class="x" aria-label="Close" onclick={() => win?.close()}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8"/></svg></button>
      </div>
    {/if}
  </div>
</div>
