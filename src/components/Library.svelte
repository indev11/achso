<script lang="ts">
  import { ui, S, type LibrarySub } from '../lib/store.svelte';
  import { langOf } from '../lib/langs';
  import Reader from './Reader.svelte';
  import Words from './Words.svelte';
  import Seg from './Seg.svelte';

  // Library: things to look up and read. "Test yourself" on the word list covers one side.
  const SUBS: [LibrarySub, string, string][] = [
    ['words', 'Words', 'Every card, searchable, with example sentences'],
    ['read', 'Reader', 'Stories and your own books, with translations'],
  ];
  const L = $derived(langOf(S.set.lang));
  const cur = $derived(SUBS.find(s => s[0] === ui.library)!);
</script>

<header class="dh">
  <h1>Library</h1>
  <p class="status"><i></i><span>{L.name} · {cur[1]} · {cur[2]}</span><i></i></p>
</header>

<div class="pathtop"><Seg label="Library section" items={SUBS.map(s => [s[0], s[1]] as [string, string])} value={ui.library} onpick={v => ui.library = v as LibrarySub} /></div>

{#key ui.library}
  <div class="modebody">
    {#if ui.library === 'words'}<Words embed />
    {:else}<Reader embed />{/if}
  </div>
{/key}
