<script lang="ts">
  import { onMount } from 'svelte';
  import { live, look, setLook, start, stop, openLens, downloadModels, deleteModels, refresh, hear, KEYS, type CaptionMode } from '../lib/live.svelte';
  import { bridge } from '../lib/bridge';
  import { pieces, wordCard, type WordCard } from '../lib/words';
  import Seg from './Seg.svelte';
  import WordPop from './WordPop.svelte';

  // Live: German you hear or see right now. Captions and the screen lens, apart from the course.
  onMount(() => { void refresh(); });
  const mb = (n: number) => Math.round(n / 1e6);
  const ready = $derived(!!live.info?.ready);
  let sure = $state(false);                 // deleting the models asks twice
  let card = $state<WordCard | null>(null);
  const last = $derived(live.lines.at(-1));

  async function explain(word: string) {
    try { card = await wordCard(word, de => bridge!.translate(de)); } catch (e) { live.error = 'Translation failed: ' + (e instanceof Error ? e.message : e); }
  }
  function saveTranscript() {
    const text = live.lines.map(l => `${l.de}\n${l.en}\n`).join('\n');
    const u = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a'); a.href = u; a.download = `captions-${new Date().toISOString().slice(0, 10)}.txt`; a.click(); URL.revokeObjectURL(u);
  }
</script>

<header class="dh">
  <h1>Live</h1>
  <p class="status"><i></i><span>{live.running ? 'Listening to this PC' : 'German captions and screen lens'}</span><i></i></p>
</header>

<div class="livegrid">
  <div class="main">
    <section class="panel">
      <div class="go">
        <button class="btn primary" data-main disabled={!ready || live.busy} onclick={() => (live.running ? stop() : start())}>
          {live.running ? 'Stop captions' : live.busy ? 'Starting…' : 'Start captions'}
        </button>
        <button class="btn" disabled={!ready} onclick={() => openLens(true)}>Read the screen</button>
      </div>
      <p class="muted small">Captions float over whatever this PC is playing, a YouTube video for one. Point at them for a toolbar; click a word to see what it means. The lens takes one picture of the screen: drag a box around German text.</p>
      {#if live.error}<p class="err" role="alert">{live.error}</p>{/if}
    </section>

    {#if live.info && !ready}
      <section class="panel">
        <h2>Language models</h2>
        <p class="muted small">Speech recognition and translation run on this PC. They are downloaded once, from GitHub and Mozilla, and each file is checked before use. About 720 MB of disk space.</p>
        {#if live.info.downloading}
          <progress aria-label="Model download" max={live.info.download} value={live.got}></progress>
          <p class="small muted">{mb(live.got)} of {mb(live.info.download)} MB. You can close the app; the download continues where it stopped.</p>
        {:else}
          <button class="btn primary sm" onclick={downloadModels}>Download {mb(live.info.download)} MB</button>
        {/if}
      </section>
    {/if}

    <section class="panel">
      <div class="head"><h2>This session</h2>{#if live.lines.length}<button class="link" onclick={saveTranscript}>Save transcript</button>{/if}</div>
      {#if card}<div class="pop"><WordPop {card} send={a => { if (a.type === 'hear' && card) hear(card); else card = null; }} /></div>{/if}
      {#if live.lines.length}
        <ol class="log" aria-label="This session">
          {#each live.lines.slice(-60) as l (l.id)}
            <li><span lang="de">{#each pieces(l.de) as p}{#if p.word}<button class="w" onclick={() => explain(p.t)}>{p.t}</button>{:else}{p.t}{/if}{/each}</span><small>{l.en || '…'}</small></li>
          {/each}
        </ol>
      {:else}
        <p class="muted small">Sentences appear here as they are spoken. Click any German word for its meaning.</p>
      {/if}
    </section>
  </div>

  <div class="side">
    <section class="panel">
      <h2>Captions</h2>
      <div class="preview" style="--size:{look.size * 0.6}px;--bg:{look.bg}" aria-hidden="true">
        <p class="pde" lang="de">{last?.de ?? 'Das ist ein Beispiel.'}</p>
        {#if look.mode !== 'de'}<p class="pen">{last ? last.en || '…' : 'This is an example.'}</p>{/if}
      </div>
      <Seg label="What the captions show" items={[['both', 'German and English'], ['de', 'German only'], ['reveal', 'English on key']]} value={look.mode} onpick={v => setLook({ mode: v as CaptionMode })} />
      <label class="row"><span>Text size</span><input type="range" min="20" max="48" step="2" value={look.size} oninput={e => setLook({ size: +e.currentTarget.value })} aria-label="Caption text size"></label>
      <label class="row"><span>Background</span><input type="range" min="0.2" max="1" step="0.05" value={look.bg} oninput={e => setLook({ bg: +e.currentTarget.value })} aria-label="Caption background strength"></label>
    </section>

    <section class="panel">
      <h2>Keys, from any program</h2>
      <dl class="keys">
        {#each KEYS as [k, what]}
          <dt><kbd>Ctrl Alt Shift {k}</kbd></dt>
          <dd>{what}{#if live.info?.taken_keys.includes(k)} <b class="err">Taken by another program</b>{/if}</dd>
        {/each}
      </dl>
      <p class="muted small">Drag the captions by their toolbar and they stay where you leave them. The tray icon starts captions without this window. Captions cannot appear over a game in exclusive full screen; use borderless window mode.</p>
    </section>

    <section class="panel">
      <h2>Privacy</h2>
      <p class="muted small">Sound and pictures stay on this PC and are never recorded or uploaded. The transcript is forgotten unless you save it. Machine captions and translations are sometimes wrong. Ask before captioning a private call: the others may have to agree.</p>
      {#if ready}
        {#if sure}<button class="link red" onclick={() => { sure = false; void deleteModels(); }}>Yes, delete the models</button><button class="link muted" onclick={() => (sure = false)}>Keep them</button>
        {:else}<button class="link muted" disabled={live.running} onclick={() => (sure = true)}>Delete language models</button>{/if}
      {/if}
    </section>
  </div>
</div>

<style>
  .livegrid { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(280px, 1fr); gap: 14px; align-items: start; max-width: 1100px; }
  .main, .side { display: grid; gap: 14px; min-width: 0; }
  @media (max-width: 860px) { .livegrid { grid-template-columns: minmax(0, 1fr); } }
  .main h2, .side h2 { margin-bottom: 12px; }
  .go { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
  p { margin: 0 0 10px; }
  p:last-child { margin-bottom: 0; }
  .err { color: var(--bad); }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .head h2 { margin-bottom: 0; }
  .pop { margin: 12px 0 0; }
  .log { list-style: none; margin: 0; padding: 0; max-height: 52vh; overflow-y: auto; }
  .log li { display: grid; gap: 2px; padding: 10px 0; border-top: 1px solid var(--line); justify-items: start; }
  .log li:first-child { border-top: 0; }
  .log span { font-family: var(--serif); font-size: 18px; }
  .log small { color: var(--ink2); font-size: 14px; }
  .w { font: inherit; color: inherit; background: none; border: 0; padding: 0; border-radius: 4px; cursor: pointer; }
  .w:hover, .w:focus-visible { background: var(--line); outline: 0; }
  .preview { margin-bottom: 14px; padding: 10px 16px; border-radius: 12px; text-align: center; background: rgb(6 9 20 / var(--bg)); color: #fff; }
  .preview p { margin: 0; }
  .pde { font: 600 var(--size)/1.3 var(--serif); }
  .pen { font: 500 calc(var(--size) * .62)/1.35 system-ui, sans-serif; color: #c3cdec; }
  .row input { width: min(260px, 55%); min-height: 44px; }
  .keys { display: grid; grid-template-columns: auto 1fr; gap: 10px 16px; margin: 0 0 14px; align-items: center; }
  .keys dd { margin: 0; }
  progress { width: 100%; height: 10px; accent-color: var(--accent); }
</style>
