// The app has three kinds of window. Captions and lens are small screens of their own and must not open the data store.
import { initKv } from './lib/kv';
import { bridge } from './lib/bridge';

const which = location.hash.slice(1);
if (bridge && (which === 'overlay' || which === 'lens')) import('./windows').then(w => w.open(which));
// Open the data store first (the desktop app reads its SQLite file here), then load the app.
else initKv().catch(e => console.warn('data store unavailable, using browser storage', e)).finally(() => import('./boot'));
