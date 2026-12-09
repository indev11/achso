// Open the data store first (the desktop app reads its SQLite file here), then load the app.
import { initKv } from './lib/kv';

initKv().catch(e => console.warn('data store unavailable, using browser storage', e)).finally(() => import('./boot'));
