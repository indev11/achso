<script lang="ts">
  import { CARDS, DECKS, LV, type Card, type Deck } from '../lib/data';
  import { S, ui } from '../lib/store.svelte';
  import { speak, speakForm, sayBoth, speakSeq } from '../lib/audio';
  import { cleanDe } from '../lib/data';
  import { isStarred, toggleStar } from '../lib/study';
  import { wordsOf } from '../lib/reader';
  import { artOf, norm } from '../lib/view';
  import { langOf } from '../lib/langs';
  import Seg from './Seg.svelte';
  import Term from './Term.svelte';
  import Forms from './Forms.svelte';

  let { embed = false }: { embed?: boolean } = $props();
  type Section = Deck | 'all';
  const SECTIONS: [Section, string][] = [['all', 'All'], ...DECKS];
  const STEP = 60;
  // svelte-ignore state_referenced_locally
  let section = $state<Section>('all'), q = $state(''), lvl = $state('all'), view = $state('glossary'), cover = $state('none'), onlyStarred = $state(false);
  let open = $state<Record<string, boolean>>({});     // rows you uncovered while a column is covered
  let limit = $state(STEP), sel = $state<string | null>(null);
  const L = $derived(langOf(S.set.lang));
  $effect(() => { if (ui.query) { q = ui.query; section = 'all'; ui.query = undefined; } });   // a search typed in the title bar

  const items = $derived.by(() => {
    const k = norm(q);
    return CARDS.filter(c => (section === 'all' || c.deck === section) && (lvl === 'all' || c.deck === 'c' || c.lvl === lvl) && (!onlyStarred || isStarred(c)) &&
      (!k || norm(c.say).includes(k) || norm(c.en).includes(k)));
  });
  const shownItems = $derived(items.slice(0, limit));
  const count = (d: Section) => d === 'all' ? CARDS.length : CARDS.filter(c => c.deck === d).length;
  const verbTable = $derived(section === 'v');
  const covering = $derived(cover !== 'none');
  $effect(() => { items; limit = STEP; sel = null; });      // new search or filter: back to the top of the list
  const hideT = (c: Card) => cover === 'target' && !open[c.id];
  const hideEn = (c: Card) => cover === 'en' && !open[c.id];
  const toggle = (c: Card) => open[c.id] = !open[c.id];      // tap again to cover it back
  const setCover = (v: string) => { cover = v; open = {}; };
  const pick = (c: Card, what: 'target' | 'en' | number) => {   // a tap uncovers when covering, otherwise it speaks
    if (covering) return toggle(c);
    if (what === 'en') speak(c, 'en'); else if (what === 'target') speak(c, 'target'); else speakForm(c, what);
  };

  // example sentences from the course that contain the word
  const keyOf = (c: Card) => c.say.replace(/^(der|die|das)\s+/i, '').toLowerCase();
  const examples = (c: Card) => {
    const ks = new Set(c.deck === 'v' ? [keyOf(c), ...c.forms.map(f => f.split(' ').pop()!.toLowerCase())] : [keyOf(c)]);
    return CARDS.filter(x => (x.deck === 's' || x.deck === 'p') && wordsOf(x.say).some(w => ks.has(w.toLowerCase()))).slice(0, 3);
  };
</script>

{#snippet star(c: Card)}
  <button class="star" aria-pressed={isStarred(c)} aria-label={isStarred(c) ? 'Remove star' : 'Star this card'} onclick={() => toggleStar(c)}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/></svg>
  </button>
{/snippet}

{#snippet play(c: Card)}
  <button class="fplay" onclick={() => sayBoth(c)} aria-label="Hear {L.name}, then English: {c.say}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg></button>
{/snippet}

{#snippet more(c: Card)}
  <button class="fplay" aria-expanded={sel === c.id} aria-label="Details for {c.say}" onclick={() => sel = sel === c.id ? null : c.id}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={sel === c.id ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}/></svg>
  </button>
{/snippet}

{#snippet detail(c: Card)}
  <div class="wdet paper {artOf(c)}">
    <div class="wd1">
      {#if c.deck === 'v'}<Forms {c} big />{:else}<div class="term"><Term {c} /></div>{#if c.pl}<div class="pl">Plural <span class="pn">{c.pl}</span></div>{/if}{/if}
      <div class="mean">{c.en}</div>
      <div class="wdm">{#if c.lvl !== 'All'}<span class="note">{c.lvl}</span>{/if}{#if c.note}<span class="note">{c.note}</span>{/if}</div>
    </div>
    <div class="wd2">
      <b class="gl2">Examples</b>
      {#each examples(c) as x}
        <div class="ex"><button class="fplay" aria-label="Hear example: {x.say}" onclick={() => speakSeq([{ text: cleanDe(x.say), lang: 'target' }])}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg></button>
          <span><span lang={S.set.lang}>{x.say}</span><br><span class="muted">{x.en}</span></span></div>
      {:else}<p class="muted small">No example sentence for this word yet.</p>{/each}
    </div>
  </div>
{/snippet}

{#snippet row(c: Card)}
  <div class="gr" class:v={verbTable}>
    {#if verbTable}
      <div>
        <button class="say de" onclick={() => pick(c, 0)} lang={S.set.lang} aria-label="{covering ? 'Cover again' : 'Hear Infinitiv'}: {c.say}">{c.say}</button>
        {#if hideEn(c)}<button class="cov thin" onclick={() => toggle(c)} aria-label="Uncover English"></button>
        {:else}<button class="say en small" onclick={() => pick(c, 'en')} aria-label="{covering ? 'Cover again' : 'Hear English'}: {c.en}">{c.en}</button>{/if}
      </div>
      {#if hideT(c)}
        <button class="cov" onclick={() => toggle(c)} aria-label="Uncover forms"></button><button class="cov" onclick={() => toggle(c)} aria-label="Uncover forms"></button>
      {:else}
        <button class="say de" onclick={() => pick(c, 1)} lang={S.set.lang} aria-label="{covering ? 'Cover again' : 'Hear Präteritum'}: {c.forms[0]}">{c.forms[0]}</button>
        <button class="say de" onclick={() => pick(c, 2)} lang={S.set.lang} aria-label="{covering ? 'Cover again' : 'Hear Perfekt'}: {c.forms[1]}">{c.forms[1]}</button>
      {/if}
    {:else}
      {#if hideT(c)}<button class="cov" onclick={() => toggle(c)} aria-label="Uncover {L.name}"></button>
      {:else}<button class="say de" onclick={() => pick(c, 'target')} aria-label="{covering ? 'Cover again' : 'Hear ' + L.name}: {c.say}"><Term {c} />{#if c.pl} <span class="pl">{c.pl}</span>{/if}{#if c.deck === 'v'} <span class="pl">{c.forms.join(', ')}</span>{/if}</button>{/if}
      {#if hideEn(c)}<button class="cov" onclick={() => toggle(c)} aria-label="Uncover English"></button>
      {:else}<button class="say en" onclick={() => pick(c, 'en')} aria-label="{covering ? 'Cover again' : 'Hear English'}: {c.en}">{c.en}{#if c.note} <span class="note">{c.note}</span>{/if}</button>{/if}
    {/if}
    <div class="a">{@render play(c)}{@render star(c)}{@render more(c)}</div>
  </div>
  {#if sel === c.id}{@render detail(c)}{/if}
{/snippet}

{#snippet tile(c: Card)}
  <div class="paper {artOf(c)} mini">
    <span class="lang">{c.lvl === 'All' ? '' : c.lvl}</span>
    {#if c.deck === 'v'}<Forms {c} />{:else}<div class="term" class:long={c.say.length > 22 || c.deck !== 'w'}><Term {c} /></div>{#if c.pl}<div class="pl">Plural <span class="pn">{c.pl}</span></div>{/if}{/if}
    <div class="mean">{c.en}</div>
    <div class="foot-row">{#if c.note}<span class="note">{c.note}</span>{/if}<span class="grow"></span>{@render play(c)}{@render star(c)}</div>
  </div>
{/snippet}

{#if !embed}<header class="dh">
  <h1>Words</h1>
  <p class="status"><i></i><span>{L.name} · {items.length} entries · most common first</span><i></i></p>
</header>{/if}

<div class="wlayout">
  <aside class="panel wfilters" aria-label="Filters">
    <input class="search" type="search" placeholder="Search words" bind:value={q} aria-label="Search">
    <nav class="decks" aria-label="Section">
      {#each SECTIONS as [id, label]}<button aria-current={section === id ? 'true' : 'false'} onclick={() => { section = id; open = {}; }}>{label}<span class="n" aria-hidden="true">{count(id)}</span></button>{/each}
    </nav>
    <div class="fcol">
      {#if section !== 'c'}<label class="pick">Level<select bind:value={lvl} aria-label="Level"><option value="all">All levels</option>{#each LV as l}<option value={l}>{l}</option>{/each}</select></label>{/if}
      {#if view === 'glossary'}<label class="pick">Test yourself<select value={cover} onchange={e => setCover(e.currentTarget.value)} aria-label="Test yourself">
        <option value="none">Show everything</option><option value="target">Cover {L.name}</option><option value="en">Cover English</option></select></label>{/if}
      <div class="pick"><span>Layout</span><Seg label="Layout" items={[['glossary', 'List'], ['cards', 'Cards']]} value={view} onpick={v => view = v} /></div>
      <button class="chip" aria-pressed={onlyStarred} onclick={() => onlyStarred = !onlyStarred}>Starred</button>
    </div>
  </aside>

  <section class="wlist" aria-label="Entries">
    {#if covering && view === 'glossary'}<p class="hint">Tap a covered box to uncover it, and tap again to cover it back.</p>{/if}
    {#if !items.length}
      <div class="empty">{onlyStarred ? 'No starred cards here yet. Tap the star on a card to save it.' : 'No matches. Try another spelling.'}</div>
    {:else if view === 'glossary'}
      <div class="glossary">
        <div class="gh" class:v={verbTable}>
          {#if verbTable}<span>Infinitiv</span><span>Präteritum</span><span>Perfekt</span>{:else}<span>{L.native}</span><span>English</span>{/if}<span></span>
        </div>
        {#each shownItems as c (c.id)}{@render row(c)}{/each}
      </div>
    {:else}
      <div class="cardpage grid">{#each shownItems as c (c.id)}{@render tile(c)}{/each}</div>
    {/if}
    {#if items.length > limit}
      <button class="btn block" onclick={() => limit += STEP}>Show {Math.min(STEP, items.length - limit)} more</button>
    {/if}
    {#if items.length}<p class="foot" style="text-align:center">{items.length} entries, most common first.</p>{/if}
  </section>
</div>
