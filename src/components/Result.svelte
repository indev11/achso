<script lang="ts">
  import { BY } from '../lib/data';
  import { ui } from '../lib/store.svelte';
  import { startSession } from '../lib/study';
  import { nSel } from '../lib/study';
  import Term from './Term.svelte';
  const n = $derived(nSel());
  const acc = $derived(ui.sum ? Math.round(100 * ui.sum.got / ui.sum.total) : 0);
  const sumTime = $derived(ui.sum ? (ui.sum.sec < 60 ? `${ui.sum.sec} sec` : `${Math.round(ui.sum.sec / 60)} min`) : '');
</script>

{#if ui.sum}
    <div class="panel result" role="status">
      <b>You got {ui.sum.got} of {ui.sum.total}{ui.sum.missed.length ? '' : ', all of them'}.</b>
      <span class="muted">{acc}% right{ui.sum.sec ? `, ${sumTime}` : ''}</span>
      {#if ui.sum.unit}<p class="unitres" class:ok={ui.sum.unit.passed}>{ui.sum.unit.passed ? `Unit passed with ${ui.sum.unit.pct}%.` : `${ui.sum.unit.pct}%. You need 80% to pass this unit. Try again.`} <button class="link" onclick={() => { ui.sum = null; ui.tab = 'study'; ui.study = 'course'; }}>Back to the course path</button></p>{/if}
      {#if ui.sum.missed.length}
        <div class="mlist">
          {#each ui.sum.missed.slice(0, 6) as id}<div><Term c={BY[id]} /> <span class="muted">{BY[id].en}</span></div>{/each}
          {#if ui.sum.missed.length > 6}<span class="muted">and {ui.sum.missed.length - 6} more</span>{/if}
        </div>
        <div><button class="btn primary" onclick={() => startSession(ui.sum!.missed)}>Practise the {ui.sum.missed.length} you missed</button></div>
      {/if}
      <div class="acts">
        {#if n}<button class="btn" onclick={() => { ui.sum = null; startSession(); }}>Study {n} more</button>{/if}
        <button class="link" onclick={() => ui.sum = null}>Done</button>
      </div>
    </div>
  {/if}
