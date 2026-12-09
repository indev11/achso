<script lang="ts">
  import { onMount } from 'svelte';
  import { setToured } from '../lib/store.svelte';

  // A short, skippable walk through the real screen. Steps whose element is not on screen are dropped.
  const ALL = [
    ['nav', 'Find your way', 'Study has the course, review and practice. Library has the word list and the reader.'],
    ['continue', 'Your next step', 'Today always shows what to do next: your paused session, cards to review or the next unit.'],
    ['quick', 'Practise now', 'Quick starts: ten random cards, the ones you missed, or your starred ones.'],
  ] as const;
  let steps = $state<(typeof ALL)[number][]>([]), i = $state(0), box = $state({ x: 0, y: 0, w: 0, h: 0 }), W = $state(innerWidth), H = $state(innerHeight);
  const el = (k: string) => [...document.querySelectorAll<HTMLElement>(`[data-tour=${k}]`)].find(e => e.getBoundingClientRect().width > 0);
  const cur = $derived(steps[i]);
  function place() {
    W = innerWidth; H = innerHeight;
    const t = cur && el(cur[0]); if (!t) return;
    const r = t.getBoundingClientRect(); box = { x: r.left - 8, y: r.top - 8, w: r.width + 16, h: r.height + 16 };
  }
  onMount(() => { steps = ALL.filter(s => el(s[0])); if (!steps.length) setToured(true); });
  $effect(() => { if (cur) { el(cur[0])?.scrollIntoView({ block: 'center' }); requestAnimationFrame(place); } });
  const end = () => setToured(true);
  const next = () => (i < steps.length - 1 ? i++ : end());
  const pw = $derived(Math.min(340, W - 24));
  const left = $derived(Math.max(12, Math.min(box.x, W - pw - 12)));
  const below = $derived(box.y + box.h + 190 < H);
  const focus = (n: HTMLElement) => n.focus();
</script>

<svelte:window onresize={place} onscroll={place} onkeydown={e => { if (e.key === 'Escape') end(); else if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft' && i) i--; }} />

{#if cur}
  <div class="veil" aria-hidden="true"></div>
  <div class="spot" aria-hidden="true" style="left:{box.x}px;top:{box.y}px;width:{box.w}px;height:{box.h}px"></div>
  <div class="tip" role="dialog" aria-label="Quick tour" style="left:{left}px;width:{pw}px;{below ? `top:${box.y + box.h + 12}px` : `bottom:${H - box.y + 12}px`}">
    <b>{cur[1]}</b>
    <p>{cur[2]}</p>
    <div class="tacts">
      <span class="muted">{i + 1} / {steps.length}</span>
      <span><button class="link muted" onclick={end}>Skip</button><button class="btn primary sm" use:focus onclick={next}>{i < steps.length - 1 ? 'Next' : 'Got it'}</button></span>
    </div>
  </div>
{/if}
