/** Address of the sync and feedback server (see server/README.md). Empty means this build has none: sync is hidden and feedback opens a GitHub issue. */
export const SYNC_URL: string = ((import.meta.env.VITE_SYNC_URL as string | undefined) ?? '').replace(/\/+$/, '');
export const ISSUES_URL = 'https://github.com/indev11/achso/issues/new';
