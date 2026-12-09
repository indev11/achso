<script lang="ts">
  import qrcode from 'qrcode-generator';

  // The sync key as a QR code. Black on white in every theme, with the quiet border cameras need.
  let { text }: { text: string } = $props();
  const code = $derived.by(() => {
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return { size: n + 8, d };
  });
  const show = (n: Element) => n.scrollIntoView({ block: 'center' });     // whole code on screen, clear of the tab bar
</script>

<svg class="qr" use:show viewBox="0 0 {code.size} {code.size}" shape-rendering="crispEdges" role="img" aria-label="Pairing code for your phone">
  <rect width={code.size} height={code.size} fill="#fff" />
  <path d={code.d} fill="#000" />
</svg>

<style>
  .qr { display: block; width: min(260px, 100%); aspect-ratio: 1; border-radius: 12px; margin: 4px auto 12px; }
</style>
