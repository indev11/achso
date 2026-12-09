import { kvGet, kvSet, kvRemove } from './kv';
import type { Profile } from './store.svelte';

// Profile pictures: ready-made ones in public/pfps (p1.svg ...), or your own image or GIF. With none, the avatar shows your initial.
export const PRESETS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
export const MAX_GIF = 600_000;
const custom = $state<Record<string, string>>({});
const key = (id: string) => `deutsch.av.${id}`;

// versions up to 1.5 had 22 pictures: a saved p7 or later shows one of the six
export const presetSrc = (name: string) => `${import.meta.env.BASE_URL}pfps/p${((Number(name.slice(1)) || 1) - 1) % PRESETS.length + 1}.svg`;

export function avatarSrc(p: Profile): string | undefined {
  if (p.avatar?.startsWith('preset:')) return presetSrc(p.avatar.slice(7));
  if (p.avatar === 'custom') {
    // runs while the screen is drawn, so it may only read: writing state here blanks the whole app
    try { return (custom[p.id] ?? kvGet(key(p.id))) || undefined; } catch { return undefined; }
  }
  return undefined;
}
/** The picture as one value sync can carry: '' (initial), 'preset:p3', or your own image as a data URL. */
export function pictureOf(p: Profile): string {
  return p.avatar === 'custom' ? avatarSrc(p) ?? '' : p.avatar ?? '';
}
/** Take a picture that came from another device. Anything unexpected is ignored. */
export function usePicture(p: Profile, v: string) {
  if (v === '') p.avatar = undefined;
  else if (/^preset:p\d+$/.test(v)) p.avatar = v;
  else if (/^data:image\/(jpeg|png|gif|webp);base64,/.test(v)) {
    try { kvSet(key(p.id), v); custom[p.id] = v; p.avatar = 'custom'; } catch { /* storage full */ }
  }
}
export function forgetAvatar(id: string) { try { kvRemove(key(id)); } catch { /* ignore */ } delete custom[id]; }

const read = (f: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
/** Returns an error message, or null when the picture was saved. */
export async function saveCustom(p: Profile, f: Blob): Promise<string | null> {
  if (!/^image\//.test(f.type)) return 'Choose an image or a GIF.';
  try {
    let url: string;
    if (f.type === 'image/gif') {
      if (f.size > MAX_GIF) return 'That GIF is bigger than 600 KB. Pick a smaller one.';
      url = await read(f);                                     // keep the animation as it is
    } else {
      const bmp = await createImageBitmap(f), s = Math.min(bmp.width, bmp.height), c = document.createElement('canvas');
      c.width = c.height = 256;
      c.getContext('2d')!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 256, 256);
      url = c.toDataURL('image/jpeg', 0.86);
    }
    kvSet(key(p.id), url); custom[p.id] = url; p.avatar = 'custom';
    window.dispatchEvent(new Event('lrq-saved'));              // a new picture over an old one changes nothing else the sync code watches
    return null;
  } catch { return 'Could not use that file.'; }
}
