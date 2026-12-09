import { isDesktop } from './kv';

// Phones and computers each have their own interface (the phone one is phone.css). Sync and data are the same.
// The desktop app is always the computer one, however small its window.
export function startUiMode() {
  const q = matchMedia('(max-width: 759px), (pointer: coarse) and (max-height: 520px)');
  const set = () => { document.documentElement.dataset.ui = !isDesktop && q.matches ? 'phone' : 'pc'; };
  set();
  q.addEventListener('change', set);
}
