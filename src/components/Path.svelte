<script lang="ts">
  import { BY, LV } from '../lib/data';
  import { S, ui } from '../lib/store.svelte';
  import { UNITS, STAGES, unitsOf, PASS, type Unit } from '../lib/syllabus';
  import { startSession, shuf } from '../lib/study';
  import { langOf } from '../lib/langs';
  import { CHECK } from '../lib/view';
  import Seg from './Seg.svelte';
  import Term from './Term.svelte';

  let { embed = false }: { embed?: boolean } = $props();
  const L = $derived(langOf(S.set.lang));
  const done = (id: string) => !!S.path[id]?.passed;
  const stepDone = (u: Unit, k: string) => done(u.id) || !!S.path[u.id]?.steps?.[k];   // passing the test counts as every step
  const firstOpen = LV.find(l => unitsOf(l).some(u => !S.path[u.id]?.passed)) ?? 'A1';
  const startLvl = ui.pathLvl ?? firstOpen;          // the home screen can open a particular level
  let lvl = $state(startLvl);
  let open = $state<string | null>(unitsOf(startLvl).find(u => !S.path[u.id]?.passed)?.id ?? null);
  let openStages = $state<Record<string, boolean>>({});
  const stageOpen = (name: string, units: Unit[]) => openStages[`${lvl}:${name}`] ?? units.some(u => u.id === open || u.id === nextUp);
  $effect(() => { ui.pathLvl = undefined; });
  const list = $derived(unitsOf(lvl));
  const nextUp = $derived(list.find(u => !done(u.id))?.id);
  const passedIn = (l: string) => unitsOf(l).filter(u => done(u.id)).length;
  const passedAll = $derived(UNITS.filter(u => done(u.id)).length);
  const stages = $derived((STAGES[lvl] ?? []).map(name => ({ name, units: list.filter(u => u.stage === name) })).filter(s => s.units.length));

  const learn = (u: Unit) => { startSession(u.ids, { unit: u.id, step: 'learn' }); scrollTo(0, 0); };
  const write = (u: Unit) => { startSession(shuf([...u.ids]).slice(0, 20), { unit: u.id, step: 'write', write: true }); scrollTo(0, 0); };
  const test = (u: Unit) => { startSession(shuf([...u.ids]).slice(0, 15), { unit: u.id, test: true }); scrollTo(0, 0); };
  function markRead(u: Unit) { const r = S.path[u.id] ??= { best: 0, passed: false }; (r.steps ??= {}).read = 1; }
  const stepsDone = (u: Unit) => ['read', 'learn', 'write'].filter(k => stepDone(u, k)).length;
</script>

{#if !embed}<header class="dh">
  <h1>Course path</h1>
  <p class="status"><i></i><span>{L.name} · {passedAll} of {UNITS.length} units passed</span><i></i></p>
</header>{/if}

<div class="pathtop">
  <Seg label="Level" items={LV.map(l => [l, `${l} · ${passedIn(l)}/${unitsOf(l).length}`] as [string, string])} value={lvl} onpick={v => { lvl = v; open = unitsOf(v).find(u => !done(u.id))?.id ?? null; }} />
</div>
<div class="pbar" role="img" aria-label="{passedIn(lvl)} of {list.length} units passed in {lvl}"><i style="transform:scaleX({list.length ? passedIn(lvl) / list.length : 0})"></i></div>
<p class="muted small phint">Each unit: read the note, learn the words, write them, then pass the test ({PASS}% or more). Passing the test alone marks the unit done, so you can skip ahead.</p>

{#each stages as st, si}
  {@const so = stageOpen(st.name, st.units)}
  <section class="stage2" aria-labelledby="stg{si}">
    <h2 id="stg{si}"><button class="sth" aria-expanded={so} onclick={() => openStages[`${lvl}:${st.name}`] = !so}>
      <span class="sn">{si + 1}</span><span class="stn">{st.name}</span><span class="sc">{st.units.filter(u => done(u.id)).length}/{st.units.length}</span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>
    </button></h2>
    {#if so}
    <ol class="units">
      {#each st.units as u (u.id)}
        {@const r = S.path[u.id]}
        <li class="unit" class:next={u.id === nextUp} class:passed={done(u.id)}>
          <button class="uh" aria-expanded={open === u.id} onclick={() => open = open === u.id ? null : u.id}>
            <span class="badge" aria-hidden="true">{#if done(u.id)}{@html CHECK}{:else}{u.n}{/if}</span>
            <span class="ut"><b>Unit {u.n}: {u.title}</b>{#if open === u.id}<span class="muted">{u.sub}</span>{/if}</span>
            <span class="um">{#if r?.best}Best {r.best}%{:else if u.id === nextUp}Next up{:else if stepsDone(u)}{stepsDone(u)}/3 steps{:else}{u.words} cards{/if}</span>
          </button>
          {#if open === u.id}
            <div class="ubody">
              <div class="readbox" class:ok={stepDone(u, 'read')}>
                {#if u.note}
                  <div class="gnote">
                    <h3>{u.note.title}</h3>
                    <p>{u.note.body}</p>
                    <ul>{#each u.note.ex as [de, en]}<li><span lang={S.set.lang}>{de}</span> <span class="muted">{en}</span></li>{/each}</ul>
                  </div>
                {:else}<p class="muted small">No new grammar here. Look through the words below.</p>{/if}
                {#if !stepDone(u, 'read')}<button class="btn sm" onclick={() => markRead(u)}>Mark as read</button>{:else}<span class="muted small">Read</span>{/if}
              </div>
              <div class="stepgrid">
                <div class="stepc" class:ok={stepDone(u, 'learn')}>
                  <b>Learn</b>
                  <details class="more"><summary>See the {u.ids.length} words</summary>
                    <div class="uwords">{#each u.ids as id}<span class="uw"><Term c={BY[id]} /> <span class="muted">{BY[id].en}</span></span>{/each}</div>
                  </details>
                  <button class="btn sm" onclick={() => learn(u)}>Learn {u.ids.length} cards</button>
                </div>
                <div class="stepc" class:ok={stepDone(u, 'write')}>
                  <b>Write</b><p class="muted small">See the English, type the {L.name}.</p>
                  <button class="btn sm" onclick={() => write(u)}>Write {Math.min(20, u.ids.length)} words</button>
                </div>
                <div class="stepc" class:ok={done(u.id)}>
                  <b>Test</b><p class="muted small">{Math.min(15, u.ids.length)} questions, {PASS}% passes.</p>
                  <button class="btn primary sm" onclick={() => test(u)}>Take the test</button>
                </div>
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ol>
    {/if}
  </section>
{/each}
