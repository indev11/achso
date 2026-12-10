// The iPhone and Android apps (Capacitor): the same web app in a native shell. Plain browser behaviour is the default.
import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();
export const nativeName = Capacitor.getPlatform() === 'ios' ? 'iPhone app' : 'Android app';

/** Links that open the app (achso://...), including the one that started it: the plugin keeps that until someone listens. */
export async function onLink(cb: (url: string) => void) {
  if (!isNative) return;
  const { App } = await import('@capacitor/app');
  await App.addListener('appUrlOpen', e => cb(e.url));
}

/** Give the person a text file. A phone app's web view cannot "download", so it opens the share sheet instead. */
export async function saveFile(name: string, text: string, type: string) {
  if (!isNative) {
    const u = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a'); a.href = u; a.download = name; a.click(); URL.revokeObjectURL(u);
    return;
  }
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  // closing the share sheet without choosing is not an error worth showing
  await Share.share({ files: [uri], dialogTitle: 'Save ' + name }).catch(e => { if (!/cancel/i.test(String(e?.message ?? e))) throw e; });
}
