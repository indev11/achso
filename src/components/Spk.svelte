<script lang="ts">
  import type { Card } from '../lib/data';
  import { speak } from '../lib/audio';
  import { S } from '../lib/store.svelte';
  import { langOf } from '../lib/langs';
  import Flag from './Flag.svelte';
  let { c, lang }: { c: Card; lang: 'target' | 'en' } = $props();
  const L = $derived(langOf(S.set.lang));
  const name = $derived(lang === 'en' ? 'English' : L.name);
  const code = $derived(lang === 'en' ? 'en' : L.code);
</script>

<button class="spk" onclick={() => speak(c, lang)} aria-label="Hear {lang === 'target' && c.deck === 'v' ? name + ', all three forms' : name}: {lang === 'en' ? c.en : c.say}">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg><Flag {code} size={20} />
</button>
