import { exportAll } from './store.svelte';
import { saveFile } from './native';

/** Save one file with every user's progress. */
export const downloadBackup = () => saveFile(`lrq-backup-${new Date().toISOString().slice(0, 10)}.json`, exportAll(), 'application/json');
