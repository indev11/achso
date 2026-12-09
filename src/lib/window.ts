import { isDesktop } from './kv';

/** Full screen on or off. In the desktop app this hides the title bar and the taskbar. In a browser it uses the Fullscreen API. */
export async function toggleFullscreen() {
  try {
    if (isDesktop) {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const w = getCurrentWindow();
      await w.setFullscreen(!(await w.isFullscreen()));
    } else if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { /* the browser or window refused: nothing to do */ }
}
