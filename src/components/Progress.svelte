<script lang="ts">
  import { onMount } from 'svelte';
  import { CARDS, LV } from '../lib/data';
  import { S } from '../lib/store.svelte';
  import { status, streak, today } from '../lib/study';
  import Seg from './Seg.svelte';

  type Metric = 'n' | 'nw' | 'sec';
  let metric = $state<Metric>('n');
  const METRICS: [string, string][] = [['n', 'Cards'], ['nw', 'New words'], ['sec', 'Time']];
  const unit = (m: Metric, v = 2) => ({ n: v === 1 ? 'card' : 'cards', nw: v === 1 ? 'new word' : 'new words', sec: 'time' }[m]);

  const fmtTime = (sec: number) => { const m = Math.round(sec / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  const fmt = (m: Metric, v: number) => m === 'sec' ? fmtTime(v) : String(v);
  const val = (d: number, m: Metric) => S.log[d]?.[m] ?? 0;

  const t = today(), weeks = 53;
  const monday = t - ((t + 3) % 7);               // day 0 of the epoch was a Thursday; weeks start on Monday
  const start = monday - (weeks - 1) * 7;
  const cells = $derived.by(() => {
    const vals = Array.from({ length: weeks * 7 }, (_, i) => start + i).map(d => ({ d, v: d > t ? -1 : val(d, metric) }));
    const mx = Math.max(1, ...vals.map(x => x.v));
    return vals.map(x => ({ ...x, lv: x.v <= 0 ? 0 : Math.min(4, Math.ceil(4 * x.v / mx)) }));
  });
  const months = Array.from({ length: weeks }, (_, w) => {
    const dt = new Date((start + w * 7) * 864e5), prev = new Date((start + (w - 1) * 7) * 864e5);
    return w === 0 || dt.getUTCMonth() !== prev.getUTCMonth() ? dt.toLocaleDateString('en', { month: 'short', timeZone: 'UTC' }) : '';
  });
  { const next = months.findIndex((m, i) => i > 0 && m); if (next > 0 && next < 3) months[0] = ''; }   // avoid two labels on top of each other
  const label = (d: number) => new Date(d * 864e5).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });

  const total = $derived(cells.reduce((a, c) => a + Math.max(0, c.v), 0));
  const activeDays = $derived(Object.values(S.log).filter(x => x.n > 0).length);
  const longest = $derived.by(() => {
    const days = Object.keys(S.log).map(Number).filter(d => S.log[d].n > 0).sort((a, b) => a - b);
    let best = 0, run = 0, prev = -9;
    for (const d of days) { run = d === prev + 1 ? run + 1 : 1; prev = d; best = Math.max(best, run); }
    return best;
  });
  const known = $derived(CARDS.filter(c => status(c) === 'Known').length);
  const timeAll = $derived(Object.values(S.log).reduce((a, x) => a + (x.sec ?? 0), 0));
  const rows = $derived([
    ...LV.map(l => ['Words ' + l, CARDS.filter(c => c.deck === 'w' && c.lvl === l)] as const),
    ['Verbs', CARDS.filter(c => c.deck === 'v')] as const,
    ['Phrases', CARDS.filter(c => c.deck === 'p')] as const,
    ['Slang', CARDS.filter(c => c.deck === 'c')] as const,
    ['Sentences', CARDS.filter(c => c.deck === 's')] as const,
  ].map(([name, list]) => ({ name, tot: list.length, k: list.filter(c => status(c) === 'Known').length, l: list.filter(c => status(c) === 'Learning').length })));
  const st = $derived(streak());
  let scroller: HTMLElement;
  onMount(() => { scroller.scrollLeft = scroller.scrollWidth; });
</script>

<h2 class="sl">All progress</h2>

<section class="panel" style="margin-bottom:32px">
  <div class="tools" style="margin-bottom:20px;justify-content:space-between">
    <h2 style="margin:0">{fmt(metric, total)} {metric === 'sec' ? '' : unit(metric, total)} in the last year</h2>
    <Seg items={METRICS} value={metric} onpick={v => metric = v as Metric} />
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (scrollable region must be keyboard reachable) -->
  <div class="tracker" bind:this={scroller} tabindex="0" role="group" aria-label="Activity chart, scrollable">
    <div class="trk">
      <div class="months" aria-hidden="true">{#each months as m}<span>{m}</span>{/each}</div>
      <div class="dow" aria-hidden="true"><span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span></div>
      <div class="heat" role="img" aria-label="Activity over the last year">
        {#each cells as c}
          {#if c.v < 0}<i style="visibility:hidden"></i>
          {:else}<i class={c.lv ? 'h' + c.lv : ''} class:today={c.d === t} title="{label(c.d)}: {metric === 'sec' ? fmtTime(c.v) : c.v + ' ' + unit(metric, c.v)}"></i>{/if}
        {/each}
      </div>
    </div>
  </div>
  <div class="legend">Less <i></i><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i> More</div>
</section>

<div class="stats">
  <div class="stat"><b>{st}</b><span>current streak (days)</span></div>
  <div class="stat"><b>{longest}</b><span>longest streak</span></div>
  <div class="stat"><b>{activeDays}</b><span>days studied</span></div>
  <div class="stat"><b>{fmtTime(timeAll)}</b><span>total time</span></div>
  <div class="stat"><b>{known}</b><span>cards known</span></div>
</div>

<section class="panel"><h2>Coverage</h2>
  <div class="cols" style="gap:0 48px">
    {#each rows as r}
      <div class="lv" style="grid-template-columns:110px 1fr auto">
        <span>{r.name}</span>
        <div class="bar" role="img" aria-label="{r.k} known, {r.l} learning of {r.tot}"><i class="k" style="width:{100 * r.k / r.tot}%"></i><i class="l" style="width:{100 * r.l / r.tot}%"></i></div>
        <span class="muted small">{r.k}/{r.tot}</span>
      </div>
    {/each}
  </div>
  <p class="foot">Known = right twice or more, latest try right.</p>
</section>
