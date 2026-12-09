import { existsSync } from 'node:fs';
import { test, expect } from './fixtures';

const models = 'src-tauri/vendor/models/deen/';

test.describe('translation inside the app', () => {
  // the translator and its model are fetched for the Windows app only (tools/fetch_voice.py)
  test.skip(!existsSync('public/bergamot/translator.js') || !existsSync(models + 'model.deen.intgemm.alphas.bin'), 'translator files not present');

  test('German sentences come out in English, without the network', async ({ app }) => {
    test.setTimeout(120_000);
    await app.route('http://models.test/**', r => r.fulfill({ path: models + new URL(r.request().url()).pathname.slice(1), headers: { 'access-control-allow-origin': '*' } }));
    const out = await app.evaluate(async () => {
      const m = await import(/* @vite-ignore */ '/src/lib/translate.ts' as string);
      const t = await m.createTranslator((name: string) => fetch('http://models.test/' + name).then(r => r.arrayBuffer()));
      const result = [await t.translate('Ich habe den Termin leider vergessen.'), await t.translate('Können wir das auf nächste Woche verschieben?')];
      t.close();
      return result;
    });
    expect(out[0].toLowerCase()).toContain('forgot');
    expect(out[1].toLowerCase()).toContain('next week');
  });
});
