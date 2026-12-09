<script lang="ts">
  import { S, setOnboarded, currentProfile, renameProfile } from '../lib/store.svelte';
  import { randomName } from '../lib/names';
  import { setLevel, levelValue } from '../lib/study';
  import { langOf } from '../lib/langs';
  import { sync, joinSync, canScan } from '../lib/sync.svelte';
  import { setToured } from '../lib/store.svelte';
  import Scan from './Scan.svelte';

  let scanning = $state(false);
  // joining brings the name, level and progress from the other device, so there is nothing left to ask
  async function join(key: string) { scanning = false; if (await joinSync(key)) { setToured(true); setOnboarded(true); } }

  const L = $derived(langOf(S.set.lang));
  const LEVELS: [string, string, string][] = [
    ['A1', 'A1 · Beginner', 'I am starting from zero'],
    ['A2', 'A2 · Basics', 'I know simple words and phrases'],
    ['B1', 'B1 · Conversation', 'I can manage everyday talk'],
    ['B2', 'B2 · Confident', 'I want to polish and widen my range'],
    ['C1', 'C1 · Advanced', 'I want rare words and nuance'],
  ];
  let step = $state(0), name = $state(currentProfile().name === 'Me' ? randomName() : currentProfile().name), level = $state(levelValue().split('-')[0]);
  const last = 1, me = currentProfile();
  function done() { if (name.trim()) renameProfile(currentProfile().id, name); setOnboarded(true); scrollTo(0, 0); }
  function finish() { setLevel(level); done(); }
  const focus = (n: HTMLElement) => n.focus();
</script>

<svelte:window onkeydown={e => { if (e.key === 'Escape' && !scanning) done(); }} />

<div class="scrim">
  <div class="welcome glassy" role="dialog" aria-modal="true" aria-labelledby="wt">
    <div class="wtop">
      <span class="wdots" role="img" aria-label="Step {step + 1} of {last + 1}">{#each [0, 1] as i}<i class:on={i <= step}></i>{/each}</span>
      <button class="link muted" onclick={done}>Skip</button>
    </div>

    {#if step === 0}
      <h1 id="wt" use:focus tabindex="-1">Learn {L.name} from A1 to C1</h1>
      <p class="sub">Flip cards, hear every word, study as much as you like. No account needed. Add a profile picture later in Settings.</p>
      <label class="fld">What should we call you?
        <span class="namerow"><input class="txt" bind:value={name} placeholder="Your name" maxlength="24" autocomplete="off"><button class="btn sm" type="button" onclick={() => name = randomName()} aria-label="Suggest another name">Shuffle</button></span>
      </label>
      {#if canScan}
        <button class="link scanlink" onclick={() => scanning = true} disabled={sync.busy}>{sync.busy ? 'Connecting…' : 'Already use Achso? Scan its QR code'}</button>
        {#if sync.err}<p class="foot" role="alert">{sync.err}</p>{/if}
      {/if}
    {:else if step === 1}
      <h1 id="wt" use:focus tabindex="-1">Where are you starting?</h1>
      <p class="sub">You can change it any time.</p>
      <div class="lvls" role="radiogroup" aria-label="Your level">
        {#each LEVELS as [v, t, d]}
          <button class="lvl" role="radio" aria-checked={level === v} onclick={() => level = v}><b>{t}</b><span>{d}</span></button>
        {/each}
      </div>
      <div class="row"><span id="gl">Daily goal</span>
        <div class="chips" role="group" aria-labelledby="gl">
          {#each [10, 20, 50] as g}<button class="chip" aria-pressed={S.set.goal === g} onclick={() => S.set.goal = g}>{g} cards</button>{/each}
        </div></div>
    {/if}

    <div class="wacts">
      {#if step > 0}<button class="btn" onclick={() => step--}>Back</button>{:else}<span></span>{/if}
      {#if step < last}<button class="btn primary" onclick={() => step++}>Next</button>
      {:else}<button class="btn primary" onclick={finish}>Show me around</button>{/if}
    </div>
  </div>
</div>

{#if scanning}<Scan onclose={() => scanning = false} onkey={join} />{/if}
