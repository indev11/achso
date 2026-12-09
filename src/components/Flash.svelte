<script lang="ts">
  import { DECKS, type Deck } from '../lib/data';
  import { S } from '../lib/store.svelte';
  import { FILTERS, LEVEL_OPTIONS, basePool, isMissed, isStarred, levelValue, nSel, setLevel, shuf, startSession, status } from '../lib/study';
  import { langOf } from '../lib/langs';
  import Seg from './Seg.svelte';

  const L = $derived(langOf(S.set.lang)), CODE = $derived(L.code.toUpperCase());
  const base = $derived(basePool()), n = $derived(nSel());
  const missed = $derived(base.filter(isMissed));
  const unseen = $derived(base.filter(c => status(c) === 'New'));
  const starred = $derived(base.filter(isStarred));
  const quick: (number | 'all')[] = [10, 20, 50, 'all'];
</script>

<div class="flashgrid">
  <section class="panel cmd" aria-label="Flashcard setup">
    <div class="cmdrow">
      <label class="pick">Level
        <select value={levelValue()} onchange={e => setLevel(e.currentTarget.value)} aria-label="Level">
          {#each LEVEL_OPTIONS as [v, l]}<option value={v}>{l}</option>{/each}
        </select>
      </label>
      <label class="pick">Cards
        <select id="flt" bind:value={S.set.filter} aria-label="Cards">{#each FILTERS as [v, l]}<option value={v}>{l}</option>{/each}</select>
      </label>
      <div class="pick"><span>Shuffle</span><input class="sw" type="checkbox" role="switch" aria-label="Shuffle" bind:checked={S.set.shuffle}></div>
    </div>
    <div class="cmdrow">
      <div class="pick"><span>Deck</span><Seg label="Deck" items={DECKS} value={S.set.deck} onpick={v => S.set.deck = v as Deck} /></div>
    </div>
    <div class="cmdrow">
      <div class="pick"><span>Direction</span>
        <Seg flags label="Direction" items={[['mixed', 'Both ways'], ['target-en', `${CODE} → EN`], ['en-target', `EN → ${CODE}`]]} value={S.set.dir} onpick={v => S.set.dir = v as typeof S.set.dir} /></div>
      <div class="pick"><span>Mode</span>
        <Seg label="Mode" items={[['flip', 'Flip'], ['type', 'Type']]} value={S.set.mode} onpick={v => S.set.mode = v as 'flip' | 'type'} /></div>
      <div class="pick"><span id="hm">How many</span>
        <div class="chips" role="group" aria-labelledby="hm">
          {#each quick as v}<button class="chip" aria-pressed={S.set.count === v} onclick={() => S.set.count = v}>{v === 'all' ? 'All' : v}</button>{/each}
          <input class="num" id="cnt" type="number" min="1" max="9999" inputmode="numeric" placeholder="Any" aria-label="Custom amount" value={quick.includes(S.set.count) ? '' : S.set.count}
            onchange={e => { const v = e.currentTarget.value; if (v) S.set.count = Math.max(1, +v); }}>
        </div></div>
    </div>
    {#if n}
      <button class="btn primary block go" onclick={() => startSession()}>Start {n} card{n > 1 ? 's' : ''}</button>
    {:else}
      <p class="muted">No cards match. Try another level or set Cards to All.</p>
    {/if}
  </section>

  <aside class="panel quickp" aria-label="Quick start">
    <h2>Quick start</h2>
    <div class="qrow">
      <button class="qs" onclick={() => startSession(shuf([...base]).slice(0, 10).map(c => c.id))} disabled={!base.length}>Random 10</button>
      <button class="qs" onclick={() => startSession(missed.map(c => c.id))} disabled={!missed.length}>Missed <span>{missed.length}</span></button>
      <button class="qs" onclick={() => startSession(unseen.slice(0, 10).map(c => c.id))} disabled={!unseen.length}>Next 10 new</button>
      <button class="qs" onclick={() => startSession(starred.map(c => c.id))} disabled={!starred.length}>Starred <span>{starred.length}</span></button>
    </div>
    <p class="muted small">{S.set.shuffle ? 'Random pick' : 'Most common first'} from {base.length} {DECKS.find(d => d[0] === S.set.deck)?.[1].toLowerCase()} at your level.</p>
  </aside>
</div>
