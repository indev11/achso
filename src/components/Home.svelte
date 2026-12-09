<script lang="ts">
  import { CARDS } from '../lib/data';
  import { S, ui, prefs } from '../lib/store.svelte';
  import { dueCards, levelValue, LEVEL_OPTIONS, moreNew, newCards, setLevel, resume, discard, startSession, status, streak, today } from '../lib/study';
  import { UNITS } from '../lib/syllabus';
  import { plural } from '../lib/view';
  import { langOf } from '../lib/langs';
  import { syncOn } from '../lib/sync.svelte';
  import { downloadBackup } from '../lib/backup';
  import Progress from './Progress.svelte';

  const L = $derived(langOf(S.set.lang));
  const hi = $derived(L.greeting(new Date().getHours()));
  const due = $derived(dueCards()), fresh = $derived(newCards());
  const st = $derived(streak());
  const day = $derived(S.log[today()] ?? { n: 0 });
  const goalPct = $derived(S.set.goal ? Math.min(100, Math.round(100 * day.n / S.set.goal)) : 0);
  const knownAll = $derived(CARDS.filter(c => status(c) === 'Known').length);
  const activeDays = $derived(Object.values(S.log).filter(x => x.n > 0).length);
  let nudgeHidden = $state(false);
  const needsBackup = $derived(!nudgeHidden && !syncOn() && activeDays >= 3 && (!prefs.lastBackup || Date.now() - prefs.lastBackup > 14 * 864e5));
  const next = $derived(UNITS.find(u => !S.path[u.id]?.passed));
  const passed = $derived(UNITS.filter(u => S.path[u.id]?.passed).length);
  const left = $derived(ui.sess ? ui.sess.q.length : 0);

  // last 20 weeks of activity, one column per week, oldest first
  const heat = $derived.by(() => {
    const t = today(), cols: { n: number; d: number }[][] = [];
    for (let w = 19; w >= 0; w--) cols.push(Array.from({ length: 7 }, (_, r) => { const d = t - w * 7 - (6 - r); return { n: S.log[d]?.n ?? 0, d }; }));
    return cols;
  });
  const level = (n: number) => (n === 0 ? 0 : n < 5 ? 1 : n < 15 ? 2 : 3);

  const go = (mode: typeof ui.mode) => { ui.tab = 'study'; ui.study = 'practice'; ui.mode = mode; scrollTo(0, 0); };
  const openUnit = (lvl: string) => { ui.pathLvl = lvl; ui.tab = 'study'; ui.study = 'course'; scrollTo(0, 0); };
  const sessionIds = () => [...due.slice(0, 40), ...fresh].map(c => c.id);
  const todo = $derived(due.length + fresh.length);
  let allProgress = $state(false);
</script>

<div class="home1">
  <header class="dh">
    <h1>{hi}.</h1>
    <p class="status" aria-label="Course status"><i></i><span>{L.name} · {levelValue()} · {passed} of {UNITS.length} units · {knownAll} cards known{st ? ` · ${st} day streak` : ''}</span><i></i></p>
    <div class="learning" role="group" aria-label="Course settings">
      <label class="pick">Level
        <select value={levelValue()} onchange={e => setLevel(e.currentTarget.value)} aria-label="Level">
          {#each LEVEL_OPTIONS as [v, l]}<option value={v}>{l}</option>{/each}
        </select>
      </label>
    </div>
  </header>

  {#if needsBackup}
    <div class="note-bar" role="note">
      <span>Your progress lives only on this device. Save a backup file so you can restore it anywhere.</span>
      <span class="acts"><button class="link" onclick={downloadBackup}>Download backup</button><button class="link muted" onclick={() => nudgeHidden = true}>Later</button></span>
    </div>
  {/if}

  <div class="hcols">
    <div class="hmain">
      <section class="panel hero2" data-tour="continue" aria-label="Continue">
        {#if ui.sess}
          <div class="h2l">
            <span class="eyebrow">Continue where you left off</span>
            <h2>{plural(left, 'card')} left in your session</h2>
          </div>
          <div class="acts"><button class="btn primary" data-main onclick={resume}>Resume</button><button class="link red" onclick={discard}>Discard</button></div>
        {:else if todo}
          <div class="h2l">
            <span class="eyebrow">Today's session</span>
            <h2>{due.length ? plural(due.length, 'card') + ' to review' : ''}{due.length && fresh.length ? ' and ' : ''}{fresh.length ? (due.length ? `${fresh.length} new` : plural(fresh.length, 'new card')) : ''}</h2>
            {#if next}<button class="link" style="justify-self:start;padding:0" onclick={() => openUnit(next.lvl)}>Or continue {next.lvl} · Unit {next.n}</button>{/if}
          </div>
          <div class="acts"><button class="btn primary" data-main onclick={() => startSession(sessionIds(), { daily: true })}>Start</button></div>
        {:else if next}
          <div class="h2l">
            <span class="eyebrow">Done for today</span>
            <h2>Nothing is due. Next in the course: {next.lvl} · Unit {next.n}</h2>
            <p class="muted">{next.title}: {next.sub}</p>
          </div>
          <div class="acts"><button class="btn primary" data-main onclick={() => openUnit(next.lvl)}>Open the unit</button><button class="link" onclick={() => startSession(moreNew().map(c => c.id), { daily: true })}>Learn {moreNew().length} more new cards</button></div>
        {:else}
          <div class="h2l"><span class="eyebrow">Course complete</span><h2>You passed every unit.</h2></div>
          <div class="acts"><button class="btn primary" data-main onclick={() => go('translate')}>Keep practising</button></div>
        {/if}
      </section>
    </div>
  </div>

  <section class="panel overall" aria-labelledby="td">
    <div class="ovl">
      <h2 id="td">Today</h2>
      <div class="muted small">{plural(day.n, 'card')} studied{day.nw ? `, ${day.nw} new` : ''}</div>
      {#if S.set.goal}
        <div class="goal" role="img" aria-label="Daily goal: {day.n} of {S.set.goal} cards"><i style="transform:scaleX({goalPct / 100})"></i></div>
        <div class="muted small">{day.n >= S.set.goal ? 'Daily goal reached.' : `Goal: ${S.set.goal} cards`}</div>
      {/if}
      <button class="link" style="justify-self:start;padding:0" aria-expanded={allProgress} onclick={() => allProgress = !allProgress}>All progress</button>
    </div>
    <div class="heat" role="img" aria-label="Activity over the last 20 weeks">
      {#each heat as col}<div>{#each col as c}<i class="l{level(c.n)}" class:now={c.d === today()}></i>{/each}</div>{/each}
    </div>
  </section>

  {#if allProgress}<Progress />{/if}

</div>
