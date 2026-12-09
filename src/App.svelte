<script lang="ts">
  import { CHECK } from './lib/view';
  import { onMount } from 'svelte';
  import { startAutoSync } from './lib/sync.svelte';
  import { protectStorage, ui, profiles, prefs, currentProfile, switchProfile, addProfile, type Tab } from './lib/store.svelte';
  import { randomName } from './lib/names';
  import { upd, applyUpdate } from './lib/update.svelte';
  import { isDesktop } from './lib/kv';
  import { toggleFullscreen } from './lib/window';
  import { tick } from 'svelte';
  import Home from './components/Home.svelte';
  import Session from './components/Session.svelte';
  import Result from './components/Result.svelte';
  import Settings from './components/Settings.svelte';
  import Study from './components/Study.svelte';
  import Live from './components/Live.svelte';
  import { bridge } from './lib/bridge';
  import { initLive, live } from './lib/live.svelte';
  import Library from './components/Library.svelte';
  import Onboarding from './components/Onboarding.svelte';
  import Tour from './components/Tour.svelte';
  import Logo from './components/Logo.svelte';
  import Avatar from './components/Avatar.svelte';
  import TitleBar from './components/TitleBar.svelte';

  // Navigation: three places, plus Live in the Windows app. Settings and user switching sit behind the profile picture.
  type Place = Exclude<Tab, 'settings'>;
  const ICON: Record<Place, string> = {
    live: '<path d="M4 6h16v12H4z"/><path d="M7 11h6M16 11h1M7 14.5h3M13 14.5h4"/>',
    home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
    study: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
    library: '<path d="M4 5.5C4 5 8 4.5 12 7c4-2.5 8-2 8-1.5V18c0-.5-4-1-8 1.5C8 17 4 17.5 4 18z"/><path d="M12 7v12.5"/>',
  };
  const ORDER: Place[] = bridge ? ['home', 'live', 'study', 'library'] : ['home', 'study', 'library'];
  const TITLES: Record<Tab, string> = { home: 'Today', live: 'Live', study: 'Study', library: 'Library', settings: 'Settings' };

  const sessionOn = $derived(!!ui.sess && !ui.paused);
  const view = $derived(ui.tab + (sessionOn ? ':session' : ''));
  let ready = false;
  onMount(() => {
    protectStorage(); startAutoSync(); void initLive();
    // the landing page sends "?q=word": open the Words list on that word, then tidy the address
    const q = new URLSearchParams(location.search).get('q')?.trim();
    if (q) { ui.query = q.slice(0, 60); ui.tab = 'library'; ui.library = 'words'; history.replaceState(null, '', location.pathname + location.hash); }
    history.replaceState({ v: view }, ''); ready = true;
  });
  $effect(() => { const v = view; if (ready && history.state?.v !== v) history.pushState({ v }, ''); });
  $effect(() => { document.title = `${TITLES[ui.tab]} · Achso`; });
  const to = (t: Tab) => { ui.tab = t; scrollTo(0, 0); };
  // Escape runs in the capture phase, so it sees the screen before a book or a drill reacts to the same key.
  function escape(e: KeyboardEvent) {
    if (e.key !== 'Escape' || help) return;                              // the help dialog closes itself
    if (menu) { menu = false; adding = false; return; }
    // back to Today, unless something else owns Escape: a field, a session, a dialog, the tour, an open book or drill
    if ((e.target as HTMLElement).matches?.('input,select,textarea') || sessionOn || !prefs.onboarded || !prefs.toured || ui.tab === 'home') return;
    if (!document.querySelector('[role=dialog],dialog[open],[data-esc]')) to('home');
  }
  function keys(e: KeyboardEvent) {
    if (e.key === 'F11') { e.preventDefault(); toggleFullscreen(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('gsearch')?.focus(); return; }
    const t = e.target as HTMLElement;
    const busy = e.metaKey || e.ctrlKey || e.altKey || t.matches?.('input,select,textarea') || !prefs.onboarded || sessionOn;
    if (busy || help || e.key === 'Escape') return;
    if (e.key === '?') { help = true; return; }
    if (e.key === 'Enter' && t === document.body) { const b = document.querySelector<HTMLButtonElement>('[data-main]'); if (b) { e.preventDefault(); b.click(); tick().then(() => (document.activeElement as HTMLElement | null)?.blur()); } return; }
    const i = '1234'.indexOf(e.key); if (i >= 0 && i < ORDER.length) to(ORDER[i]);
  }
  function pop(e: PopStateEvent) {
    const [tab, s] = String(e.state?.v ?? 'home').split(':');
    ui.tab = tab in TITLES && (tab !== 'live' || bridge) ? (tab as Tab) : 'home';
    if (ui.sess) ui.paused = !s;
  }

  let help = $state(false), menu = $state(false), adding = $state(false), newName = $state(randomName()), where = $state<'side' | 'top'>('side');
  const me = $derived(currentProfile());
  const create = () => { if (newName.trim()) { addProfile(newName); newName = randomName(); adding = false; menu = false; } };
  const focus = (n: HTMLElement) => n.focus();
  const modal = (n: HTMLDialogElement) => n.showModal();
  const outside = (e: MouseEvent) => {
    if (menu && !(e.composedPath() as HTMLElement[]).some(n => n.classList?.contains('um'))) { menu = false; adding = false; }
  };
</script>

{#snippet userbtn(w: 'side' | 'top')}
  <div class="um">
    <button class="userchip" aria-haspopup="menu" aria-expanded={menu && where === w} aria-label="{me.name}, switch user" onclick={() => { where = w; menu = !menu; }}>
      <Avatar p={me} size={32} /><span class="nm">{me.name}</span>
    </button>
    {#if menu && where === w}
      <div class="menu" role="menu">
        {#each profiles.list as p (p.id)}
          <button class="item" role="menuitemradio" aria-checked={p.id === profiles.current} onclick={() => { switchProfile(p.id); menu = false; }}>
            <Avatar {p} size={28} />{p.name}
            {#if p.id === profiles.current}<span class="tick">{@html CHECK}</span>{/if}
          </button>
        {/each}
        <div class="sep"></div>
        {#if adding}
          <form style="display:flex;gap:6px;padding:4px" onsubmit={e => { e.preventDefault(); create(); }}>
            <input class="num" style="flex:1;width:auto;text-align:left;padding:0 14px;font:500 14px var(--ui)" bind:value={newName} use:focus placeholder="Name" maxlength="24" aria-label="New user name">
            <button class="btn primary" style="min-height:44px;padding:0 16px" type="submit">Add</button>
          </form>
        {:else}
          <button class="item" role="menuitem" onclick={() => adding = true}>+ Add user</button>
          <button class="item" role="menuitem" onclick={() => { to('settings'); menu = false; }}>Settings</button>
        {/if}
      </div>
    {/if}
  </div>
{/snippet}

{#snippet navbtn(t: Place)}
  <button class="tab" title={TITLES[t]} aria-current={ui.tab === t ? 'page' : 'false'} onclick={() => to(t)}>
    <svg viewBox="0 0 24 24" aria-hidden="true">{@html ICON[t]}</svg><span>{TITLES[t]}</span>{#if t === 'live' && live.running}<i class="rec" aria-hidden="true"></i>{/if}
  </button>
{/snippet}

<svelte:window onpopstate={pop} onclick={outside} onkeydown={keys} onkeydowncapture={escape} />

{#if !prefs.onboarded}<Onboarding />{:else if !prefs.toured && ui.tab === 'home' && !sessionOn}<Tour />{/if}

<div class="app" inert={!prefs.onboarded}>
  <aside class="side">
    <button class="brand" onclick={() => { ui.paused = true; to('home'); }} aria-label="Achso, home"><Logo size={36} /><span class="wm"><b>Achs<em>o</em></b></span></button>
    <nav class="sidenav" aria-label="Main" data-tour="nav">
      {#each ORDER as t}{@render navbtn(t)}{/each}
    </nav>
    <div class="sidefoot">{@render userbtn('side')}</div>
  </aside>

  <header class="topbar">
    <button class="brand" onclick={() => { ui.paused = true; to('home'); }} aria-label="Achso, home"><Logo size={32} /><span class="wm"><b>Achs<em>o</em></b></span></button>
    <div class="topr">{@render userbtn('top')}</div>
  </header>

  <div class="col">
  <TitleBar />
  <main>
    {#if ui.sum}<Result />{/if}
    {#if sessionOn}<Session />
    {:else}
      {#key ui.tab}<div class="page">
        {#if ui.tab === 'home'}<Home />
        {:else if ui.tab === 'live'}<Live />
        {:else if ui.tab === 'study'}<Study />
        {:else if ui.tab === 'library'}<Library />
        {:else}<Settings />{/if}
      </div>{/key}
    {/if}
  </main>
  </div>

  <nav class="bottom" aria-label="Main" data-tour="nav">
    {#each ORDER as t}{@render navbtn(t)}{/each}
  </nav>

  {#if help}
    <dialog class="panel help" aria-labelledby="kh" use:modal onclose={() => help = false}>
        <h2 id="kh">Keyboard shortcuts</h2>
        <dl>
          {#each [[ORDER.map((_, i) => i + 1).join(' '), ORDER.map(t => TITLES[t]).join(', ')], ['Enter', 'Main action on Today'], ['Esc', 'Back'], ['Space', 'Flip the card'], ['P', 'Play audio'], ['S', 'Star'], ['U', 'Undo'], ['Ctrl K', 'Search'], ['F11', 'Full screen'], ['?', 'This list']] as [k, v]}
            <dt><kbd>{k}</kbd></dt><dd>{v}</dd>
          {/each}
        </dl>
        <form method="dialog"><button class="btn primary sm">Close</button></form>
    </dialog>
  {/if}

  {#if upd.ready}
    <div class="update" role="status"><span>{upd.version ? `Version ${upd.version} is ready.` : 'A new version is ready.'}</span>
      <span class="acts"><button class="btn primary sm" onclick={applyUpdate}>Update now</button><button class="link muted" onclick={() => upd.ready = false}>Later</button></span></div>
  {/if}
</div>

<style>
  .tab { position: relative; }
  .rec { position: absolute; top: 8px; right: 10px; width: 7px; height: 7px; border-radius: 50%; background: var(--bad); }
</style>
