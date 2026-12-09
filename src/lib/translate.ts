// German to English on this machine (Mozilla's translation model in the Bergamot engine, running in a web worker).
// The engine files live in public/bergamot (desktop builds only); the model bytes come from whoever calls.

export interface Translator { translate(german: string): Promise<string>; close(): void }

export async function createTranslator(read: (file: string) => Promise<ArrayBuffer>): Promise<Translator> {
  // loaded at run time from the app's own files, so the web build does not need it at all
  const url = new URL('bergamot/translator.js', document.baseURI).href;
  type Engine = { translate(r: object): Promise<unknown>; delete(): Promise<unknown> };
  const lib: { TranslatorBacking: new (options: object) => { onerror: (e: unknown) => void }; BatchTranslator: new (options: object, backing: object) => Engine } = await import(/* @vite-ignore */ url);
  class Local extends lib.TranslatorBacking {
    async loadModelRegistery() {
      const file = (name: string) => ({ name });
      return [{ from: 'de', to: 'en', files: { model: file('model.deen.intgemm.alphas.bin'), lex: file('lex.50.50.deen.s2t.bin'), vocab: file('vocab.deen.spm'), config: { 'gemm-precision': 'int8shiftAlphaAll' } } }];
    }
    async fetch(name: string) { return read(name); }
  }
  let failed: (e: unknown) => void = () => {};
  const broken = new Promise<never>((_, reject) => { failed = reject; });
  broken.catch(() => {});
  const backing = new Local({ downloadTimeout: 0 });
  backing.onerror = failed;                        // not an option: options are copied into the worker, and functions cannot be
  const engine = new lib.BatchTranslator({}, backing);
  const translate = async (german: string): Promise<string> => {
    const r = await Promise.race([engine.translate({ from: 'de', to: 'en', text: german, html: false, qualityScores: false }), broken]);
    return (r as { target: { text: string } }).target.text;
  };
  return { translate, close: () => void engine.delete() };
}
