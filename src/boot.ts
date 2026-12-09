import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/source-serif-4/latin-600.css';
import '@fontsource/source-serif-4/latin-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './app.css';
import { mount } from 'svelte';
import { startUpdates } from './lib/update.svelte';
import App from './App.svelte';
import { startTimeTracking } from './lib/study';

startUpdates();
startTimeTracking();
mount(App, { target: document.getElementById('app')! });
