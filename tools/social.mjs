// Renders tools/art/social.html to docs/img/social.png (the 1280x640 GitHub social preview).  node tools/social.mjs
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
await p.goto('file:///' + root.replace(/\\/g, '/') + 'tools/art/social.html'); await p.waitForTimeout(800);
await p.screenshot({ path: root + 'docs/img/social.png' }); await b.close();
