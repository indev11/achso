<script lang="ts">
  import { DECKS, type Deck } from '../lib/data';
  import { S } from '../lib/store.svelte';
  import { FILTERS, LEVEL_OPTIONS, dueCards, levelValue, newCards, nSel, setLevel, startSession, todaysSession } from '../lib/study';
  import { plural } from '../lib/view';
  import { langOf } from '../lib/langs';
  import Seg from './Seg.svelte';

  const L = $derived(langOf(S.set.lang)), CODE = $derived(L.code.toUpperCase());
  const n = $derived(nSel());
  const due = $derived(dueCards().length), fresh = $derived(newCards().length), todo = $derived(todaysSession());
  const quick: (number | 'all')[] = [10, 20, 50, 'all'];
</script>

<div class="flashgrid">
  <section class="panel cmd today" aria-label="Today's session">
    <h2>Today's session</h2>
    {#if todo.length}
      <p class="muted">{due ? `${plural(due, 'card')} to review` : ''}{due && fresh ? ' and ' : ''}{fresh ? (due ? `${fresh} new` : plural(fresh, 'new card')) : ''}. Cards you miss come back a few cards later, and cards you know come back less and less often.</p>
      <button class="btn primary block go" onclick={() => startSession(todo.map(c => c.id), { daily: true })}>Start {todo.length} card{todo.length > 1 ? 's' : ''}</button>
    {:else}
      <p class="muted">Nothing is due and today's new cards are done. Come back tomorrow, or choose your own cards below.</p>
    {/if}
  </section>

  <details class="panel more" aria-label="Choose your own cards">
    <summary>Choose your own cards</summary>
    <div class="cmd">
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
      <button class="btn block go" onclick={() => startSession()}>Start {n} card{n > 1 ? 's' : ''}</button>
    {:else}
      <p class="muted">No cards match. Try another level or set Cards to All.</p>
    {/if}
    </div>
  </details>
</div>
