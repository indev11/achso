<script lang="ts">
  import { onDestroy } from 'svelte';
  import { speakFront, stop } from '../lib/audio';
  import type { Card } from '../lib/data';

  // Say the word, then hear the voice and yours one after the other. The recording stays in this window's memory and is never saved or sent.
  let { c }: { c: Card } = $props();
  const can = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  let phase = $state<'idle' | 'rec' | 'done'>('idle'), msg = $state(''), url = $state('');
  let rec: MediaRecorder | undefined, stream: MediaStream | undefined, timer: ReturnType<typeof setTimeout> | undefined, mine: HTMLAudioElement | undefined;

  const release = () => { clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); stream = undefined; };
  const forget = () => { mine?.pause(); if (url) URL.revokeObjectURL(url); url = ''; };
  async function start() {
    stop(); forget(); msg = '';
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { msg = (e as DOMException).name === 'NotAllowedError' ? 'Microphone access was refused. Allow it in your settings to use this.' : 'No microphone could be opened.'; return; }
    const parts: Blob[] = [];
    rec = new MediaRecorder(stream);
    rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    rec.onstop = () => { release(); if (parts.length) { url = URL.createObjectURL(new Blob(parts, { type: rec!.mimeType })); phase = 'done'; void compare(); } else phase = 'idle'; };
    rec.start(); phase = 'rec';
    timer = setTimeout(end, 6000);
  }
  const end = () => { if (rec?.state === 'recording') rec.stop(); };
  async function compare() {
    await speakFront(c);
    if (!url) return;
    mine = new Audio(url); await mine.play().catch(() => { msg = 'Could not play your recording.'; });
  }
  onDestroy(() => { stop(); release(); forget(); if (rec?.state === 'recording') { rec.onstop = null; rec.stop(); } });
</script>

{#if can}
  <div class="shadow">
    {#if phase === 'rec'}
      <button class="btn sm primary" onclick={end}>Stop</button><span class="muted small" role="status">Listening. Say it now.</span>
    {:else}
      <button class="btn sm" onclick={start}>{phase === 'done' ? 'Say it again' : 'Say it'}</button>
      {#if phase === 'done'}<button class="btn sm" onclick={compare}>Hear both</button>{/if}
    {/if}
    {#if msg}<span class="muted small" role="alert">{msg}</span>{/if}
  </div>
{/if}
