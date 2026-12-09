// The caption window and the lens window. They load none of the app's data: the main window sends them what to show.
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/source-serif-4/latin-600.css';
import '@fontsource/source-serif-4/latin-700.css';
import { mount } from 'svelte';
import Overlay from './components/Overlay.svelte';
import Lens from './components/Lens.svelte';

export function open(which: 'overlay' | 'lens') {
  document.documentElement.style.background = 'transparent';
  document.body.style.cssText = 'margin:0;background:transparent';
  document.title = which === 'overlay' ? 'Captions' : 'Lens';
  mount(which === 'overlay' ? Overlay : Lens, { target: document.getElementById('app')! });
}
