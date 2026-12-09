<script lang="ts">
  import { ui, S, type Mode, type StudySub } from '../lib/store.svelte';
  import { langOf } from '../lib/langs';
  import { UNITS } from '../lib/syllabus';
  import Path from './Path.svelte';
  import Flash from './Flash.svelte';
  import Drill from './Drill.svelte';
  import Seg from './Seg.svelte';

  // Study: the course teaches in order, review goes back over cards, practice makes you produce the answer.
  const SUBS: [StudySub, string, string][] = [
    ['course', 'Course', 'Units in order: grammar, words, writing, a test'],
    ['review', 'Review', 'Flashcards, missed and starred first'],
    ['practice', 'Practice', 'Translate, fill the blanks, dictation'],
  ];
  const MODES: [Mode, string][] = [['translate', 'Translate'], ['cloze', 'Fill the blanks'], ['dictation', 'Dictation']];
  const L = $derived(langOf(S.set.lang));
  const cur = $derived(SUBS.find(s => s[0] === ui.study)!);
  const passed = $derived(UNITS.filter(u => S.path[u.id]?.passed).length);
  const line = $derived(ui.study === 'course' ? `${passed} of ${UNITS.length} units passed` : cur[2]);
</script>

<header class="dh">
  <h1>Study</h1>
  <p class="status"><i></i><span>{L.name} · {cur[1]} · {line}</span><i></i></p>
</header>

<div class="pathtop"><Seg label="Study section" items={SUBS.map(s => [s[0], s[1]] as [string, string])} value={ui.study} onpick={v => ui.study = v as StudySub} /></div>

{#key ui.study}
  <div class="modebody">
    {#if ui.study === 'course'}<Path embed />
    {:else if ui.study === 'review'}<Flash />
    {:else}
      <div class="pathtop"><Seg label="Practice mode" items={MODES} value={ui.mode} onpick={v => ui.mode = v as Mode} /></div>
      {#key ui.mode}<Drill kind={ui.mode} />{/key}
    {/if}
  </div>
{/key}
