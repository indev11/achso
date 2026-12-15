<script lang="ts">
  import { CARDS } from '../lib/data';
  import { S, prefs, profiles, currentProfile, importBackup, resetProgress, addProfile, renameProfile, deleteProfile, switchProfile, protectStorage } from '../lib/store.svelte';
  import { sayBoth } from '../lib/audio';
  import { downloadBackup } from '../lib/backup';
  import { langOf } from '../lib/langs';
  import Seg from './Seg.svelte';
  import Avatar from './Avatar.svelte';
  import { saveCustom, avatarSrc, presetSrc, PRESETS } from '../lib/avatar.svelte';
  import { sync, syncOn, available, startSync, joinSync, syncNow, stopSync, deleteCloud, canScan } from '../lib/sync.svelte';
  import { pairText } from '../lib/synccrypto';
  import PairQr from './PairQr.svelte';
  import Scan from './Scan.svelte';
  import { SYNC_URL, ISSUES_URL } from '../lib/config';
  import { isDesktop } from '../lib/kv';
  import { isNative, nativeName } from '../lib/native';
  import { randomName } from '../lib/names';
  import { setOnboarded, setToured } from '../lib/store.svelte';
  import { toggleFullscreen } from '../lib/window';
  import type { Theme, Look } from '../lib/store.svelte';
  import { upd, VERSION, CHANGES, checkUpdate, applyUpdate } from '../lib/update.svelte';

  const fmt = (r: number) => `${+r.toFixed(2)}×`;
  let fileEl = $state<HTMLInputElement>(), picEl = $state<HTMLInputElement>();
  const SECTIONS: [string, string][] = [['profile', 'Profile'], ['appearance', 'Appearance'], ['learning', 'Learning'], ['data', 'Your data'], ['sync', 'Sync'], ['feedback', 'Feedback'], ['about', 'About']];
  let section = $state('profile');
  // sync
  let joinKey = $state(''), showKey = $state(false), copied = $state(false), showQr = $state(false), scanning = $state(false);
  $effect(() => { if (section !== 'sync') showQr = false; });     // the code is a secret: gone once you look elsewhere
  const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString('en', { month: 'short', day: 'numeric' }); };
  async function copyKey() { try { await navigator.clipboard.writeText(sync.key); copied = true; setTimeout(() => copied = false, 2000); } catch { showKey = true; } }
  // feedback
  let fbKind = $state<'bug' | 'idea'>('idea'), fbText = $state(''), fbContact = $state(''), fbBusy = $state(false), fbMsg = $state(''), fbOk = $state(false);
  const platform = () => `${isNative ? nativeName : isDesktop ? 'Desktop app' : 'Browser'}; ${navigator.userAgent.slice(0, 120)}`;
  async function sendFeedback(e: Event) {
    e.preventDefault(); fbMsg = ''; fbOk = false;
    if (fbText.trim().length < 5) { fbMsg = 'Please write a little more.'; return; }
    if (!SYNC_URL) {      // no server in this build: a prefilled GitHub issue instead
      const body = `${fbText.trim()}\n\n---\nVersion: ${VERSION}\nPlatform: ${platform()}`;
      window.open(`${ISSUES_URL}?title=${encodeURIComponent(fbKind === 'bug' ? 'Bug: ' : 'Idea: ')}&body=${encodeURIComponent(body)}`, '_blank', 'noopener');
      fbMsg = 'Opened a GitHub issue with your text. Press Submit there to send it.'; return;
    }
    fbBusy = true;
    try {
      const r = await fetch(`${SYNC_URL}/v1/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: fbKind, message: fbText, contact: fbContact, version: VERSION, platform: platform() }) });
      const j = await r.json().catch(() => ({})) as { error?: string };
      if (r.ok) { fbOk = true; fbMsg = 'Thank you. Your message was sent.'; fbText = ''; } else fbMsg = j.error ?? 'Could not send it. Please try again later.';
    } catch { fbMsg = 'Could not reach the server. Check your connection and try again.'; }
    fbBusy = false;
  }
  let picMsg = $state('');
  const setPreset = (p: string) => { me.avatar = `preset:${p}`; picMsg = ''; };
  async function onPic(e: Event) {
    const inp = e.currentTarget as HTMLInputElement, f = inp.files?.[0]; if (!f) return;
    picMsg = (await saveCustom(me, f)) ?? 'Picture updated.'; inp.value = '';
  }
  let adding = $state(''), msg = $state('');
  const sample = CARDS.find(c => c.say.startsWith('Schönes Wochenende')) ?? CARDS[0];
  const count = (d: string) => CARDS.filter(c => c.deck === d).length;
  const me = $derived(currentProfile());
  const L = $derived(langOf(S.set.lang));
  const when = (t: number) => t ? new Date(t).toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' }) : 'never';

  async function restore(e: Event) {
    const input = e.currentTarget as HTMLInputElement, f = input.files?.[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      const all = j?.version === 2;
      if (!(all || j?.cards)) throw new Error('bad');
      if (!confirm(all ? 'Replace every user on this device with the users in this backup?' : `Replace ${me.name}'s progress with the progress in this file?`)) return;
      importBackup(JSON.stringify(j)); msg = all ? 'Backup restored.' : `Progress restored for ${me.name}.`;
    } catch { msg = 'That file is not a Achso backup.'; }
    input.value = '';
  }
</script>

<header class="dh"><h1>Settings</h1></header>

<div class="setlayout">
  <div class="setnav" role="group" aria-label="Settings sections">
    {#each SECTIONS as [k, l]}<button aria-pressed={section === k} onclick={() => section = k}>{l}</button>{/each}
  </div>
  <div class="setbody">
{#if section === 'profile'}
<section class="panel profile" aria-labelledby="pf">
  <h2 id="pf">Profile</h2>
  <div class="pfrow">
    <Avatar p={me} size={96} />
    <div class="pfcol">
      <label class="pick">Display name
        <span class="namerow"><input class="txt" value={me.name} maxlength="24" aria-label="Display name" onchange={e => renameProfile(me.id, e.currentTarget.value)}>
          <button class="btn sm" onclick={() => renameProfile(me.id, randomName())} aria-label="Give me a random name">Random</button></span>
      </label>
      <div class="pick"><span>Picture</span>
        <div class="pfps" role="radiogroup" aria-label="Profile picture">
          {#each PRESETS as p, i}<button class="pfp" role="radio" aria-checked={!!me.avatar?.startsWith('preset:') && presetSrc(me.avatar.slice(7)) === presetSrc(p)} aria-label="Picture {i + 1}" onclick={() => setPreset(p)}><img src={presetSrc(p)} alt="" draggable="false"></button>{/each}
          {#if me.avatar === 'custom' && avatarSrc(me)}<button class="pfp" role="radio" aria-checked="true" aria-label="Your own picture"><img src={avatarSrc(me)} alt="" draggable="false"></button>{/if}
        </div>
        <div class="acts">
          <button class="btn sm" onclick={() => picEl?.click()}>Upload an image or GIF</button>
          {#if me.avatar}<button class="link" onclick={() => { me.avatar = undefined; picMsg = ''; }}>Use my initial</button>{/if}
          <input bind:this={picEl} type="file" accept="image/*" hidden onchange={onPic} aria-label="Choose a picture file">
        </div>
      </div>
      {#if picMsg}<p class="foot" role="status">{picMsg}</p>{/if}
      <p class="muted small">{syncOn() ? 'Your picture syncs to your other devices.' : 'Pictures stay on this device unless you turn on sync.'} GIFs up to 600 KB keep their animation. Without a picture, your initial is shown.</p>
    </div>
  </div>
</section>
  <section class="panel"><h2>Users</h2>
    {#each profiles.list as p (p.id)}
      <div class="row">
        <Avatar {p} size={36} />
        <button class="chip" aria-pressed={p.id === profiles.current} onclick={() => switchProfile(p.id)} style="min-width:84px">{p.id === profiles.current ? 'Active' : 'Switch'}</button>
        <input class="num" style="flex:1;width:auto;text-align:left;padding:0 16px;font:500 15px var(--ui)" value={p.name} maxlength="24" aria-label="Name"
          onchange={e => renameProfile(p.id, e.currentTarget.value)}>
        {#if profiles.list.length > 1}<button class="link red" onclick={() => confirm(`Delete ${p.name} and all their progress?`) && deleteProfile(p.id)}>Delete</button>{/if}
      </div>
    {/each}
    <form class="row" onsubmit={e => { e.preventDefault(); if (adding.trim()) { addProfile(adding); adding = ''; } }}>
      <input class="num" style="flex:1;width:auto;text-align:left;padding:0 16px;font:500 15px var(--ui)" bind:value={adding} placeholder="New user name" maxlength="24" aria-label="New user name">
      <button class="btn primary" type="submit" style="min-height:44px;padding:0 20px">Add user</button>
    </form>
  </section>
{:else if section === 'appearance'}
  <section class="panel"><h2>Appearance</h2>
    <div class="row"><span>Look</span>
      <Seg label="Look" items={[['bauhaus', 'Bauhaus'], ['schwarzwald', 'Schwarzwald'], ['nordlicht', 'Nordlicht']]} value={prefs.look} onpick={v => prefs.look = v as Look} /></div>
    {#if prefs.look === 'bauhaus'}
    <div class="row"><span>Theme</span>
      <Seg label="Theme" items={[['dark', 'Dark'], ['light', 'Light'], ['system', 'System']]} value={prefs.theme} onpick={v => prefs.theme = v as Theme} /></div>
    {/if}
    <div class="row"><span>Text size</span>
      <Seg label="Text size" items={[['0.9', 'Small'], ['1', 'Normal'], ['1.1', 'Large'], ['1.25', 'Larger']]} value={String(prefs.zoom)} onpick={v => prefs.zoom = +v} /></div>
    <div class="row"><label for="mot">Reduce motion</label><input class="sw" id="mot" type="checkbox" role="switch" checked={prefs.motion === 'reduce'} onchange={e => prefs.motion = e.currentTarget.checked ? 'reduce' : 'auto'}></div>
    <div class="row pconly"><span>Full screen</span><button class="link" onclick={toggleFullscreen}>Toggle (F11)</button></div>
    <div class="row pconly"><label for="hnt">Show keyboard shortcuts</label><input class="sw" id="hnt" type="checkbox" role="switch" bind:checked={prefs.hints}></div>
  </section>
{:else if section === 'learning'}
  <section class="panel"><h2>Learning</h2>
    <div class="row"><span>Welcome tour</span><button class="link" onclick={() => { setOnboarded(false); setToured(false); }}>Show again</button></div>
    <div class="row"><label for="goal">Daily goal</label>
      <select id="goal" bind:value={S.set.goal}><option value={0}>No goal</option>{#each [10, 20, 30, 50, 100] as g}<option value={g}>{g} cards a day</option>{/each}</select></div>
  </section>
  <section class="panel"><h2>Voice</h2>
    <div class="row"><label for="auto">Play audio automatically</label><input class="sw" id="auto" type="checkbox" role="switch" bind:checked={S.set.auto}></div>
    <div class="row"><label for="autoEn">Also say the English meaning</label><input class="sw" id="autoEn" type="checkbox" role="switch" bind:checked={S.set.autoEn}></div>
    <div class="row"><label for="rate">Voice speed</label>
      <div class="rate"><input class="rng" id="rate" type="range" min="0.5" max="1.25" step="0.05" bind:value={S.set.rate} onchange={() => sayBoth(sample)} aria-valuetext="{fmt(S.set.rate)}"><output for="rate">{fmt(S.set.rate)}</output></div></div>
    <div class="row"><span>Try it</span><button class="link" onclick={() => sayBoth(sample)}>Play {L.name}, pause, English</button></div>
  </section>
{:else if section === 'data'}
  <section class="panel"><h2>Save your progress</h2>
    <div class="row"><span>Last backup</span><span class="muted">{when(prefs.lastBackup)}</span></div>
    <div class="row"><button class="link" onclick={downloadBackup}>Download backup (all users)</button></div>
    <div class="row"><button class="link" onclick={() => fileEl?.click()}>Restore from a backup…</button><input bind:this={fileEl} type="file" accept="application/json" hidden onchange={restore}></div>
    <div class="row"><span>Protect from clearing</span>
      {#if prefs.persisted === true}<span class="muted">On</span>{:else}<button class="link" onclick={protectStorage}>{prefs.persisted === false ? 'Not granted, try again' : 'Turn on'}</button>{/if}</div>
    <div class="row"><button class="link red" onclick={() => confirm(`Delete all progress for ${me.name}? This cannot be undone.`) && resetProgress()}>Reset {me.name}'s progress</button></div>
    {#if msg}<p class="foot" role="status">{msg}</p>{/if}
    <p class="foot">Browsers can clear data of sites you rarely open. Keep a backup.</p>
  </section>
{:else if section === 'sync'}
  <section class="panel"><h2>Sync between devices</h2>
  {#if !available}
    <p class="muted">Sync is not switched on in this version of the app.</p>
  {:else if !syncOn()}
    <p class="muted">Keep your name, picture, study settings and progress the same on your phone and your computer. They are locked on this device with a key that only you have, so the server stores a copy it cannot read. No account and no email.</p>
    <div class="row"><button class="btn primary" onclick={startSync} disabled={sync.busy}>{sync.busy ? 'Setting up…' : 'Turn on sync'}</button></div>
    {#if canScan}
      <p class="muted small">Already on another device? There, open Settings, Sync, Show QR code, then scan it here.</p>
      <div class="row"><button class="btn block" onclick={() => scanning = true} disabled={sync.busy}>Scan QR code</button></div>
      <p class="muted small">Or type its key:</p>
    {:else}
      <p class="muted small">Already turned it on on another device? Type its key here:</p>
    {/if}
    <form class="row" onsubmit={e => { e.preventDefault(); joinSync(joinKey); }}>
      <input class="num" style="flex:1;width:auto;text-align:left;padding:0 16px;font:500 15px var(--mono)" bind:value={joinKey} placeholder="ABCDE-FGHIJ-KLMNO-PQRST-UVWXYZ" autocomplete="off" spellcheck="false" aria-label="Sync key">
      <button class="btn" type="submit" disabled={sync.busy}>Connect</button>
    </form>
  {:else}
    <p class="muted">Sync is on for <b>{currentProfile().name}</b>. Show the QR code, then point an iPhone's camera at it, or in Achso on the phone open Settings, Sync, Scan QR code (or type the key). That device then takes this name, picture and study settings, and adds this progress to its own. Theme, text size and your own books stay on each device.</p>
    <div class="row"><button class="btn block" aria-expanded={showQr} onclick={() => showQr = !showQr}>{showQr ? 'Hide QR code' : 'Show QR code'}</button></div>
    {#if showQr}
      <PairQr text={pairText(sync.key)} />
      <p class="muted small">Anyone who scans this can read and change your synced progress. Hide it when your phone is connected.</p>
    {/if}
    <div class="row"><span>Your sync key</span><span class="keybox" aria-label="Your sync key">{showKey ? sync.key : '•••••-•••••-•••••-•••••-••••••'}</span></div>
    <div class="row"><button class="link" onclick={() => showKey = !showKey}>{showKey ? 'Hide key' : 'Show key'}</button><button class="link" onclick={copyKey}>{copied ? 'Copied' : 'Copy key'}</button></div>
    <p class="foot">Save this key somewhere safe, such as a password manager. If you lose every device and the key, the online copy cannot be recovered.</p>
    <div class="row"><span>Last synced</span><span class="muted">{sync.last ? ago(sync.last) : 'not yet'}</span></div>
    <div class="row"><button class="btn primary" onclick={syncNow} disabled={sync.busy}>{sync.busy ? 'Syncing…' : 'Sync now'}</button></div>
    <div class="row"><button class="link" onclick={stopSync}>Stop syncing on this device</button></div>
    <div class="row"><button class="link red" onclick={() => confirm('Delete the online copy? Your profile and progress stay on this device and on any other device that has them.') && deleteCloud()}>Delete the online copy</button></div>
    <p class="muted small">Resetting a user on one device does not reset the others: the next sync brings the progress back. Delete the online copy first if you want a fresh start.</p>
  {/if}
  {#if sync.err}<p class="foot" role="alert">{sync.err}</p>{:else if sync.msg}<p class="foot" role="status">{sync.msg}</p>{/if}
  </section>
{:else if section === 'feedback'}
  <section class="panel"><h2>Report a bug or suggest something</h2>
    <p class="muted">Found something broken, or have an idea? Tell me. I read every message.</p>
    <form onsubmit={sendFeedback} class="fbform">
      <div class="row"><span>Type</span><Seg label="Feedback type" items={[['idea', 'Idea'], ['bug', 'Bug']]} value={fbKind} onpick={v => fbKind = v as 'bug' | 'idea'} /></div>
      <label class="pick">What happened, or what would you like?<textarea class="txt area" bind:value={fbText} rows="5" maxlength="2000" placeholder={fbKind === 'bug' ? 'What did you do, what did you expect, what happened instead?' : 'What would make this app better for you?'}></textarea></label>
      <label class="pick">Contact (optional, if you want a reply)<input class="txt" bind:value={fbContact} maxlength="200" placeholder="Email or Discord name" autocomplete="off"></label>
      <p class="muted small">Sent with your message: the app version ({VERSION}) and your device type. Nothing about your progress or name.</p>
      <div class="row"><button class="btn primary" type="submit" disabled={fbBusy}>{fbBusy ? 'Sending…' : SYNC_URL ? 'Send' : 'Open a GitHub issue'}</button></div>
    </form>
    {#if fbMsg}<p class="foot" role={fbOk ? 'status' : 'alert'}>{fbMsg}</p>{/if}
  </section>
{:else}
  <section class="panel"><h2>App</h2>
    <div class="row"><span>Version</span><span class="muted">{VERSION}</span></div>
    <div class="row"><span>Updates</span><button class="link" onclick={checkUpdate} disabled={upd.checking}>{upd.checking ? 'Checking…' : 'Check for updates'}</button></div>
    {#if upd.msg}<p class="foot" role="status">{upd.msg}</p>{/if}
    {#if upd.downloading}<progress class="dl" max="100" value={upd.progress} aria-label="Downloading version {upd.version}"></progress>{/if}
    {#if upd.ready}<button class="btn primary block" onclick={applyUpdate} disabled={upd.installing}>{upd.installing ? 'Installing…' : isDesktop ? `Restart and update to ${upd.version}` : 'Install update and reload'}</button>{/if}
    {#if isDesktop}<p class="muted small">New versions download by themselves and are signed. Nothing changes until you restart.</p>{/if}
    <details class="more"><summary>What's new</summary>
      {#each CHANGES as [v, items]}<div class="chg"><b>{v}</b><ul>{#each items as it}<li>{it}</li>{/each}</ul></div>{/each}
    </details>
  </section>
{/if}
  </div>
</div>

{#if scanning}<Scan onclose={() => scanning = false} onkey={k => { scanning = false; joinSync(k); }} />{/if}
