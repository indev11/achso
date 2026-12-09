/** Count a number up from its previous value (Svelte action). Respects reduced motion. */
export function count(node: HTMLElement, v: number) {
  let shown = 0, raf = 0;
  const run = (to: number) => {
    cancelAnimationFrame(raf);
    if (matchMedia('(prefers-reduced-motion:reduce)').matches || shown === to) { node.textContent = String(to); shown = to; return; }
    const from = shown, t0 = performance.now(), dur = 650;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / dur), e = 1 - (1 - k) ** 3; shown = Math.round(from + (to - from) * e); node.textContent = String(shown); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  };
  run(v);
  return { update: run, destroy: () => cancelAnimationFrame(raf) };
}
