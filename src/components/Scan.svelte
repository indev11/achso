<script lang="ts">
  import { onMount } from 'svelte';
  import { keyFromPair } from '../lib/synccrypto';

  // Camera window that reads the pairing code shown by another device. Frames are looked at on this device and dropped.
  let { onkey, onclose }: { onkey: (key: string) => void; onclose: () => void } = $props();
  let jsQR: typeof import('jsqr').default;
  let video: HTMLVideoElement, msg = $state('Point the camera at the code on your other device.');

  onMount(() => {
    let stream: MediaStream | undefined, timer: ReturnType<typeof setInterval> | undefined, gone = false;
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true })!;
    const look = () => {
      const w = video.videoWidth, h = video.videoHeight;
      if (!w || !h) return;
      const s = Math.min(1, 800 / Math.max(w, h));
      canvas.width = Math.round(w * s); canvas.height = Math.round(h * s);
      g.drawImage(video, 0, 0, canvas.width, canvas.height);
      const hit = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
      if (!hit) return;
      const key = keyFromPair(hit.data);
      if (key) { clearInterval(timer); onkey(key); }
      else msg = 'That is another kind of code. Use the one in Achso: Settings, Sync, Show QR code.';
    };
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(async s => {
      if (gone) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; video.srcObject = s; await video.play();
      jsQR = (await import('jsqr')).default;                       // loaded only when someone scans
      if (!gone) timer = setInterval(look, 200);
    }).catch((e: DOMException) => {
      msg = e.name === 'NotAllowedError' ? 'Camera access was refused. Allow it in your phone settings, or type the key instead.' : 'No camera could be opened. Type the key instead.';
    });
    return () => { gone = true; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); };
  });
  const modal = (n: HTMLDialogElement) => n.showModal();
</script>

<dialog class="scan" aria-label="Scan pairing code" use:modal {onclose}>
  <!-- svelte-ignore a11y_media_has_caption -->
  <video bind:this={video} muted playsinline></video>
  <p role="status">{msg}</p>
  <button class="btn block" onclick={onclose}>Cancel</button>
</dialog>

<style>
  .scan { width: min(420px, calc(100% - 24px)); margin: auto; padding: 16px; border: 1px solid var(--line); border-radius: 24px; background: var(--raised); color: var(--ink); }
  .scan::backdrop { background: rgb(0 0 0 / .8); }
  video { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 16px; background: #000; }
  p { margin: 14px 2px; font-size: 15px; line-height: 1.5; }
</style>
