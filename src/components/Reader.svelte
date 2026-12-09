<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { LV, cleanDe, pluralOf, spokenEn } from '../lib/data';
  import { S } from '../lib/store.svelte';
  import { gradedBook, GRADED_SIZE } from '../lib/graded';
  import { STARTERS, FREE_SOURCES, twin, epubText, pdfText, mainContent, lookup, coverage, isKnown, type Book, type Sent } from '../lib/reader';
  import { listBooks, saveBook, removeBook } from '../lib/bookdb';
  import { kvGet, kvSet } from '../lib/kv';
  import { speak, speakSeq, stop } from '../lib/audio';
  import { toggleStar, isStarred, levelValue } from '../lib/study';
  import { langOf } from '../lib/langs';
  import Seg from './Seg.svelte';

  let { embed = false }: { embed?: boolean } = $props();
  const L = $derived(langOf(S.set.lang));
  type Tr = 'off' | 'sentence' | 'cluster' | 'words';
  interface Pref { tr: Tr; size: number; font: 'serif' | 'sans'; hl: boolean; panel: boolean }
  const KEY = 'deutsch.rset';
  const loadPref = (): Pref => { try { return { tr: 'cluster', size: 3, font: 'serif', hl: false, panel: innerWidth >= 1100, ...JSON.parse(kvGet(KEY) ?? '{}') }; } catch { return { tr: 'cluster', size: 3, font: 'serif', hl: false, panel: false }; } };
  const pref = $state<Pref>(loadPref());
  $effect(() => { try { kvSet(KEY, JSON.stringify($state.snapshot(pref))); } catch { /* ignore */ } });

  let mine = $state<Book[]>([]), book = $state<Book | null>(null), page = $state(0);
  let lvl = $state(levelValue().split('-').pop()!);
  let gloss = $state<{ word: string; card?: ReturnType<typeof lookup> } | null>(null);
  let playing = $state(false), shown = $state<Record<string, boolean>>({}), addOpen = $state(false);
  onMount(async () => { mine = await listBooks(); if (!mine.length) addOpen = true; });
  onDestroy(stop);

  // ---- pages of about a dozen sentences, ending at a paragraph break when possible ----
  const pages = $derived.by(() => {
    if (!book) return [] as { p: number; s: Sent[] }[][][];
    const out: { p: number; s: Sent[] }[][][] = []; let cur: { p: number; s: Sent[] }[][] = [], n = 0;
    book.paras.forEach((p, pi) => {
      for (let i = 0; i < p.length; i += 10) {
        const chunk = p.slice(i, i + 10); cur.push([{ p: pi * 1000 + i, s: chunk }]); n += chunk.length;
        if (n >= 10) { out.push(cur); cur = []; n = 0; }
      }
    });
    if (cur.length) out.push(cur);
    return out;
  });
  const cov = $derived(book ? coverage(book.paras, lvl) : null);
  const lastPage = $derived(Math.max(0, pages.length - 1));
  const hasTr = $derived(!!book?.twin);

  function openBook(b: Book) { stop(); book = b; page = S.read[b.id] ?? 0; gloss = null; shown = {}; scrollTo(0, 0); }
  $effect(() => { if (book) { if (page > lastPage) page = lastPage; S.read[book.id] = page; } });
  const go = (n: number) => { page = Math.min(lastPage, Math.max(0, n)); gloss = null; shown = {}; stop(); playing = false; scrollTo(0, 0); };
  const close = () => { stop(); playing = false; book = null; gloss = null; };

  // ---- audio ----
  const playSent = (s: Sent) => speakSeq([{ text: cleanDe(s.de), lang: 'target' }, ...(pref.tr === 'sentence' && s.en ? [{ text: spokenEn(s.en), lang: 'en' as const, gap: 900 }] : [])]);
  async function playPage() {
    if (playing) { stop(); playing = false; return; }
    playing = true;
    await speakSeq((pages[page] ?? []).flatMap(g => g.flatMap(x => x.s)).map(s => ({ text: cleanDe(s.de), lang: 'target' as const, gap: 700 })));
    playing = false;
  }
  const hear = (w: string, card?: ReturnType<typeof lookup>) => card ? speak(card, 'target') : speakSeq([{ text: w, lang: 'target' }]);
  const SPEEDS = [0.6, 0.8, 1, 1.2];

  // ---- words ----
  const tokens = (s: string) => s.split(/([\p{L}][\p{L}'’-]*)/u).map((t, i) => ({ t, w: i % 2 === 1 }));
  const short = (w: string) => { const c = lookup(w); return c ? c.en.split(/[;,(]/)[0].trim() : ''; };
  function tap(e: MouseEvent) {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-w]'); if (!el) return;
    const word = el.dataset.w!; gloss = { word, card: lookup(word) };
  }

  // ---- importing ----
  let fileEl = $state<HTMLInputElement>(), transEl = $state<HTMLInputElement>();
  let mainOnly = $state(true);
  let file = $state<File | null>(null), tfile = $state<File | null>(null), title = $state(''), busy = $state(false), msg = $state('');
  async function importBook() {
    if (!file) return; busy = true; msg = '';
    try {
      if (file.size > 30_000_000) throw new Error('That file is bigger than 30 MB.');
      const bytes = () => file!.arrayBuffer().then(b => new Uint8Array(b));
      const trim = mainOnly && !tfile;                              // with a translation file the paragraphs must stay as they are, or they stop lining up
      let txt = /\.epub$/i.test(file.name) ? epubText(await bytes(), trim) : /\.pdf$/i.test(file.name) ? await pdfText(await bytes()) : await file.text();
      let skipped = 0;
      if (trim) { const r = mainContent(txt); txt = r.text; skipped = r.skipped; }
      const paras = twin(txt, tfile ? await tfile.text() : '');
      if (!paras.length) throw new Error('No text found in that file.');
      const est = LV.find(l => coverage(paras, l).pct >= 90) ?? 'C1+';
      const b: Book = { id: 'u' + Date.now().toString(36), title: title.trim() || file.name.replace(/\.[^.]+$/, ''), level: est, group: '', source: 'upload', paras, twin: paras.some(p => p.some(s => s.en)), added: Date.now() };
      await saveBook(b); mine = await listBooks(); file = null; tfile = null; title = ''; msg = `Added "${b.title}".${skipped ? ` Left out ${skipped} block${skipped === 1 ? '' : 's'} of front and back matter.` : ''}`;
      if (fileEl) fileEl.value = ''; if (transEl) transEl.value = '';
    } catch (e) { const m = e instanceof Error ? e.message : ''; msg = /^(That|No text)/.test(m) ? m : 'Could not read that file. Use a .txt, .epub or .pdf with real text (a scan has none) and no copy protection.'; }
    busy = false;
  }
  async function del(b: Book) { if (confirm(`Delete "${b.title}" from this device?`)) { await removeBook(b.id); mine = await listBooks(); delete S.read[b.id]; } }

  const groups = $derived.by(() => { const m = new Map<string, Book[]>(); for (const b of STARTERS) m.set(b.group, [...(m.get(b.group) ?? []), b]); return [...m.values()]; });
  const count = (b: Book) => b.paras.reduce((n, p) => n + p.length, 0);

  function onkey(e: KeyboardEvent) {
    if (!book || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).matches('input,select,textarea')) return;
    if (e.key === 'ArrowRight') go(page + 1); else if (e.key === 'ArrowLeft') go(page - 1); else if (e.key === 'Escape') { if (gloss) gloss = null; else close(); }
  }
</script>

<svelte:window onkeydown={onkey} />

{#snippet flow(ss: Sent[], key: number)}
  {#each ss as s, i}
    {@const k = `${key}-${i}`}
    <span class="snt">
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <span class="de" lang={S.set.lang} onclick={tap}>{#each tokens(s.de) as t}{#if t.w}{@const g = pref.tr === 'words' ? short(t.t) : ''}<span class="w" class:iw={!!g} class:hl={pref.hl && !isKnown(t.t, lvl)} data-w={t.t}>{#if g}<small>{g}</small>{/if}{t.t}</span>{:else}{t.t}{/if}{/each}</span>
      <button class="mini-btn" aria-label="Play this sentence" onclick={() => playSent(s)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg></button>
      {#if hasTr && s.en}<button class="mini-btn" aria-pressed={!!shown[k]} aria-label="Translate this sentence" onclick={() => shown[k] = !shown[k]}>EN</button>{/if}
      {#if shown[k] && s.en}<span class="inl" lang="en">{s.en}</span>{/if}
    </span>{' '}
  {/each}
{/snippet}

{#if !book}
  {#if !embed}<header class="dh">
    <h1>Read</h1>
    <p class="status"><i></i><span>{L.name} · stories with translations · your own books</span><i></i></p>
  </header>{/if}

  <section class="panel lib" aria-labelledby="gr">
    <h2 id="gr">Sentences for you</h2>
    <p class="muted small">{GRADED_SIZE} sentences from the course at your level. The ones made of words you have already studied come first, with a translation under each.</p>
    <button class="btn primary" onclick={() => openBook(gradedBook())}>Read them</button>
  </section>

  <section class="panel lib" aria-labelledby="st">
    <h2 id="st">Starter stories</h2>
    <div class="shelf">
      {#each groups as g}
        <div class="bk">
          <b lang={S.set.lang}>{g[0].title}</b>
          <span class="muted small">{count(g[0])} sentences · pick a level</span>
          <span class="lvs">{#each g as v}<button class="chip" onclick={() => openBook(v)} aria-label="{v.title}, {v.level}">{v.level}{#if S.read[v.id]} · p.{S.read[v.id] + 1}{/if}</button>{/each}</span>
        </div>
      {/each}
    </div>
  </section>

  <section class="panel lib" aria-labelledby="yb">
    <h2 id="yb">Your books</h2>
    {#each mine as b (b.id)}
      <div class="row">
        <span class="bt"><b lang={S.set.lang}>{b.title}</b><span class="muted small">{count(b)} sentences · about {b.level}{b.twin ? ' · with translation' : ''}</span></span>
        <span class="acts"><button class="btn sm" onclick={() => openBook(b)}>Open</button><button class="link red" onclick={() => del(b)} aria-label="Delete {b.title}">Delete</button></span>
      </div>
    {/each}
    {#if !mine.length}<p class="muted">Nothing here yet. Add a .txt, .epub or .pdf below. It stays on this device.</p>{/if}
    <details class="more" bind:open={addOpen}><summary>Add a book</summary>
      <div class="imp">
        <label class="pick">Book file (.txt, .epub or .pdf)<input bind:this={fileEl} id="bf" type="file" accept=".txt,.epub,.pdf,text/plain,application/epub+zip,application/pdf" onchange={e => file = e.currentTarget.files?.[0] ?? null}></label>
        <label class="pick">Translation (optional .txt, same paragraphs)<input bind:this={transEl} id="tf" type="file" accept=".txt,text/plain" onchange={e => tfile = e.currentTarget.files?.[0] ?? null}></label>
        <label class="pick"><span>Only the main text (skip copyright, contents, introduction, afterword)</span><input class="sw" type="checkbox" role="switch" aria-label="Only the main text" bind:checked={mainOnly}></label>
        <label class="pick">Title (optional)<input class="txt" bind:value={title} maxlength="80" placeholder="Title"></label>
        <button class="btn primary" onclick={importBook} disabled={!file || busy}>{busy ? 'Reading…' : 'Add to my books'}</button>
        {#if msg}<p class="foot" role="status">{msg}</p>{/if}
        <p class="muted small">With a translation file, each sentence can show its translation, and the main-text filter is skipped so the paragraphs keep lining up. Without one you still get tap-a-word meanings and a difficulty estimate. Rewriting a book to an easier level needs a language model and is planned for the desktop app.</p>
      </div>
    </details>
  </section>

  <section class="panel lib" aria-labelledby="fb">
    <h2 id="fb">Free books to download</h2>
    {#each FREE_SOURCES as s}
      <div class="row src">
        <span class="bt"><a href={s.url} target="_blank" rel="noopener noreferrer"><b>{s.name}</b></a><span class="muted small">{s.what}</span><span class="muted small">{s.licence}</span></span>
      </div>
    {/each}
    <p class="muted small">Download a book as .txt, .epub or .pdf, then add it above. Check the licence of each text before sharing it.</p>
  </section>
{:else}
  <div class="rwrap" class:withpanel={pref.panel} data-esc>
    <div class="rmain">
      <div class="rtop">
        <button class="link back2" onclick={close}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>All books</button>
        <h2 class="bt1" lang={S.set.lang}>{book.title} <span class="muted lv">{book.level}</span></h2>
        <span class="rpct muted small" aria-hidden="true">{Math.round(100 * (page + 1) / pages.length)}%</span>
      </div>
      <div class="rprog" role="progressbar" aria-label="Reading progress" aria-valuemin="1" aria-valuemax={pages.length} aria-valuenow={page + 1}><i style="transform:scaleX({(page + 1) / pages.length})"></i></div>

      <article class="book2 {pref.font}" style="--rs:{pref.size}" aria-label="Page {page + 1} of {pages.length}">
        {#key page}
          {#each pages[page] ?? [] as grp}
            {#each grp as g}
              <div class="para">
                {#if pref.tr === 'sentence'}
                  {#each g.s as s}
                    <div class="sent">
                      <button class="sp" aria-label="Play this sentence" onclick={() => playSent(s)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg></button>
                      <div class="sx">
                        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions, a11y_no_noninteractive_element_interactions -->
                        <p class="de" lang={S.set.lang} onclick={tap}>{#each tokens(s.de) as t}{#if t.w}<span class="w" class:hl={pref.hl && !isKnown(t.t, lvl)} data-w={t.t}>{t.t}</span>{:else}{t.t}{/if}{/each}</p>
                        {#if s.en}<p class="en" lang="en">{s.en}</p>{/if}
                      </div>
                    </div>
                  {/each}
                {:else}
                  <p class="flow">{@render flow(g.s, g.p)}</p>
                  {#if pref.tr === 'cluster' && g.s.some(s => s.en)}
                    <div class="trbox"><span class="trl">Translation</span><p lang="en">{g.s.map(s => s.en).filter(Boolean).join(' ')}</p></div>
                  {/if}
                {/if}
              </div>
            {/each}
          {/each}
        {/key}
      </article>

      <div class="pager">
        <button class="btn" onclick={() => go(page - 1)} disabled={page === 0} aria-label="Previous page">‹ Previous</button>
        <span class="where" aria-live="polite">Page {page + 1} of {pages.length}</span>
        <button class="btn primary" onclick={() => go(page + 1)} disabled={page >= lastPage} aria-label="Next page">Next ›</button>
      </div>
    </div>

    <button class="rtab" aria-expanded={pref.panel} aria-controls="rpanel" onclick={() => pref.panel = !pref.panel}><span>Aa</span>Reading settings</button>

    {#if pref.panel}
      <aside class="rpanel" id="rpanel" aria-label="Reading settings">
        <button class="btn sm rdone" onclick={() => pref.panel = false}>Done</button>
        <h2>Translation</h2>
        {#if hasTr}
          <Seg label="Translation" items={[['off', 'Off'], ['sentence', 'Sentences'], ['cluster', 'Paragraph'], ['words', 'Words']]} value={pref.tr} onpick={v => pref.tr = v as Tr} />
          <p class="muted small">{pref.tr === 'off' ? 'Only the original. Tap a word for its meaning.' : pref.tr === 'sentence' ? 'Each sentence with its translation underneath.' : pref.tr === 'cluster' ? 'Flowing text, the paragraph translation clustered below. EN buttons reveal single sentences.' : 'Small meanings above the words I know.'}</p>
        {:else}
          <Seg label="Translation" items={[['off', 'Off'], ['words', 'Words']]} value={pref.tr === 'words' ? 'words' : 'off'} onpick={v => pref.tr = v as Tr} />
          <p class="muted small">This book has no translation file. Word meanings still work.</p>
        {/if}

        <h2>Listening</h2>
        <div class="rate"><span>Speed</span><input class="rng" type="range" min="0.5" max="1.25" step="0.05" bind:value={S.set.rate} aria-label="Listening speed" aria-valuetext="{+S.set.rate.toFixed(2)}×"><output>{+S.set.rate.toFixed(2)}×</output></div>
        <div class="chips" role="group" aria-label="Speed presets">{#each SPEEDS as v}<button class="chip" aria-pressed={Math.abs(S.set.rate - v) < .01} onclick={() => S.set.rate = v}>{v}×</button>{/each}</div>
        <button class="btn sm" onclick={playPage}>{playing ? 'Stop' : 'Listen to this page'}</button>

        <h2>Text</h2>
        <div class="rate"><span>Size</span><button class="chip" onclick={() => pref.size = Math.max(1, pref.size - 1)} aria-label="Smaller text">A−</button><button class="chip" onclick={() => pref.size = Math.min(5, pref.size + 1)} aria-label="Larger text">A+</button></div>
        <Seg label="Font" items={[['serif', 'Serif'], ['sans', 'Sans']]} value={pref.font} onpick={v => pref.font = v as 'serif' | 'sans'} />

        <h2>Difficulty</h2>
        {#if cov}
          <p class="small">{cov.pct}% of the words are in the A1 to {lvl} lists{cov.unknown.length ? `, ${cov.unknown.length} unfamiliar` : ''}.</p>
          <label class="pick">Count words up to <select bind:value={lvl} aria-label="Reading level">{#each LV as l}<option value={l}>{l}</option>{/each}</select></label>
          <label class="pick"><span>Highlight unfamiliar words</span><input class="sw" type="checkbox" role="switch" aria-label="Highlight unfamiliar words" bind:checked={pref.hl}></label>
          {#if cov.unknown.length}<p class="small muted">Most frequent unfamiliar: <span lang={S.set.lang}>{cov.unknown.slice(0, 20).join(', ')}</span></p>{/if}
        {/if}
      </aside>
    {/if}
  </div>

  {#if gloss}
    <div class="gloss" role="dialog" aria-label="Word meaning">
      <div class="gh"><b lang={S.set.lang}>{gloss.card ? gloss.card.say : gloss.word}</b>{#if gloss.card}<span class="note">{gloss.card.lvl}</span>{/if}
        <button class="iconbtn" onclick={() => gloss = null} aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      {#if gloss.card}
        <p class="gm">{gloss.card.en}</p>
        {#if pluralOf(gloss.card)}<p class="small muted">{pluralOf(gloss.card)!.head} {pluralOf(gloss.card)!.end}</p>{/if}
        {#if gloss.card.deck === 'v'}<p class="small muted" lang={S.set.lang}>{gloss.card.forms.join(' · ')}</p>{/if}
      {:else}<p class="gm muted">"{gloss.word}" is not in the course lists yet.</p>{/if}
      <div class="acts">
        <button class="btn sm" onclick={() => hear(gloss!.word, gloss!.card)}>Hear it</button>
        {#if gloss.card}{@const c = gloss.card}<button class="btn sm" aria-pressed={isStarred(c)} onclick={() => toggleStar(c)}>{isStarred(c) ? 'Starred' : 'Star to study'}</button>{/if}
      </div>
    </div>
  {/if}
{/if}
