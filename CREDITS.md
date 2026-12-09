# Credits and third-party licences

Achso's own source code is MIT (see [LICENSE](LICENSE)). Everything below keeps its own licence. This list was checked against `package.json`, `src-tauri/Cargo.toml` and the installed packages' licence fields on 2026-11-24. It is not legal advice.

## Fonts (bundled)

Served from the `@fontsource` npm packages and `landing/fonts/`. All three are SIL Open Font License 1.1, which allows bundling and redistribution with software. The fonts may not be sold on their own.

| Font | Copyright holders | Licence |
|---|---|---|
| Inter | The Inter Project Authors (Rasmus Andersson) | [OFL-1.1](https://github.com/rsms/inter/blob/master/LICENSE.txt) |
| JetBrains Mono | The JetBrains Mono Project Authors (JetBrains s.r.o.) | [OFL-1.1](https://github.com/JetBrains/JetBrainsMono/blob/master/OFL.txt) |
| Source Serif 4 | Adobe (Source Serif Project Authors) | [OFL-1.1](https://github.com/adobe-fonts/source-serif/blob/main/LICENSE.md) |

Full text of the OFL: <https://openfontlicense.org/open-font-license-official-text/>. The `@fontsource` packaging itself is MIT.

## Runtime libraries (shipped in the app)

Confirmed with `npm ls --omit=dev --all` and each package's licence field.

| Package | Licence | Notes |
|---|---|---|
| [Svelte](https://svelte.dev/) 5 | MIT | compiled into the app |
| [Capacitor](https://capacitorjs.com/) 9 with its App, Filesystem and Share plugins | MIT | Android and iPhone apps |
| [@tauri-apps/api](https://tauri.app/), plugin-sql, plugin-updater, plugin-process | MIT or Apache-2.0 | JS side of the desktop shell |
| [pdfjs-dist](https://github.com/mozilla/pdf.js) | Apache-2.0 | reads text from PDFs in the reader. Its optional `@napi-rs/canvas` is a Node-only dependency and is not part of the browser or desktop bundle |
| [fflate](https://github.com/101arrowz/fflate) | MIT | opens .epub files |
| [Workbox](https://developers.google.com/web/tools/workbox) (via vite-plugin-pwa) | MIT | offline cache and service worker |

## Desktop app (Rust)

[Tauri](https://tauri.app/) 2, `tauri-plugin-sql` (SQLite through sqlx), `tauri-plugin-process`, `tauri-plugin-updater`, `serde`, `serde_json`. Tauri and its official plugins are MIT or Apache-2.0. The Windows installer also contains many transitive Rust crates. Their licences can be listed with `cargo about` or `cargo license` in `src-tauri/`; the full list is in [docs/RUST_LICENSES.md](docs/RUST_LICENSES.md).

## Live captions and screen lens (Windows)

| What | By | Licence | How it reaches you |
|---|---|---|---|
| [Nemotron 3.5 ASR streaming 0.6B](https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b), speech to German text (int8 export from the [sherpa-onnx model releases](https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models)) | NVIDIA | [OpenMDW-1.1](https://openmdw.ai/license/1-1/) | downloaded when you ask for it |
| [Firefox Translations German to English model](https://github.com/mozilla/translations) | Mozilla | MPL-2.0 | downloaded when you ask for it |
| [Bergamot translator](https://github.com/browsermt/bergamot-translator) (WASM engine, unchanged) | Bergamot project | MPL-2.0 | in the Windows installer |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), runs the speech model | k2-fsa | Apache-2.0 | in the Windows installer |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | Microsoft | MIT | in the Windows installer |
| [Silero VAD](https://github.com/snakers4/silero-vad), finds the speech | Silero Team | MIT | in the Windows installer |
| Windows OCR (`Windows.Media.Ocr`), reads text for the lens | Microsoft | part of Windows | already on your PC |

The Rust crates behind these features: `wasapi`, `windows`, `ureq`, `tar`, `bzip2`, `sha2`, `sherpa-onnx` (MIT or Apache-2.0).

The test recording `src-tauri/tests/fixtures/speech_de.wav` is from FLEURS (CC BY 4.0).

## Build tools (not shipped)

Vite, vite-plugin-pwa, TypeScript, svelte-check, Vitest, jsdom, Playwright, @axe-core/playwright, Tauri CLI. Open source under MIT, Apache-2.0 or MPL-2.0. None of them ends up in the app.

## Audio

Every spoken clip in `public/audio/` was generated ahead of time with `tools/gen_audio.py`. No recording of a human is included.

| Language | Engine and voice | Licence | Status |
|---|---|---|---|
| German | [Piper](https://github.com/OHF-Voice/piper1-gpl) (`piper-tts` 1.8.0, GPL-3.0-or-later), voice `de_DE-thorsten-medium`, trained on the [Thorsten-Voice](https://github.com/thorstenMueller/Thorsten-Voice) dataset by Thorsten Mueller (CC0) | dataset CC0; this model descends from a CC0 base and is on Piper's list of voices cleared for commercial use | No known restriction. Re-check the model card before release |
| English | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0), voice `af_heart`, run through [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT) | Apache-2.0 | no requirements found |

The Thorsten-Voice author asks, but does not require, to be credited. Credit: Thorsten Mueller, Thorsten-Voice, <https://github.com/thorstenMueller/Thorsten-Voice>.

**German voice.** The shipped German audio was generated with `de_DE-thorsten-medium`, which Piper's commercial-use notes list as having a clean chain (CC0 base). The earlier `thorsten-high` voice was fine-tuned from the `en_US-lessac` voice (Blizzard 2013 corpus, research-only), so it was replaced. This is our reading of Piper's notes, not legal advice; the model card may change, so re-read it before release. Sources: [Piper licensing notes](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md), [commercial use notes](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md).

**espeak-ng.** Piper and kokoro-onnx use [espeak-ng](https://github.com/espeak-ng/espeak-ng) (GPL-3.0) to turn text into phonemes. The app does not contain or call espeak-ng; only the generated mp3 files ship. The GPL covers a program's output only when the output is itself a work based on the program, and a spoken sentence is not. `tools/gen_audio.py` only imports these packages and does not include them. If anyone bundles Piper or espeak-ng into the app itself, the GPL would apply to that bundle.

**Chatterbox mode.** `gen_audio.py de-chatterbox` can use [Chatterbox](https://github.com/resemble-ai/chatterbox) (MIT). It was only used to make test samples, not the shipped audio. With a reference clip, the clip must be your own voice or a recording you have the rights to clone. Chatterbox embeds an inaudible Resemble AI "Perth" watermark in what it generates.

## Icon

The app icon (an o with two dots, a surprised little face) is original artwork for this project, drawn entirely by `tools/make_icons.py` (`public/icon*`, `public/apple-touch-icon.png`, `landing/icon.svg`, `src-tauri/icons/*`). No third-party image is used. Same MIT licence as the code.


## Profile pictures

The ready-made pictures in `public/pfps/` are original artwork drawn by `tools/make_pfps.py`. Same MIT licence as the code.

## Flags

The German and US flags in the app are small SVGs drawn for this project (`src/components/Flag.svelte`). Plain geometric flags, no third-party artwork.

## Course content

Written for this project with AI assistance. Not copied from a textbook or dictionary. See [docs/CONTENT.md](docs/CONTENT.md).

- **Stories** (`src/data/stories/`) are original text written for this project. They are not from Project Gutenberg or any book.
- **Tatoeba.** The repository has no note saying any sentence came from Tatoeba, and the sentence files carry no source markers. If you recognise a sentence from there or anywhere else, please report it so it can be credited or replaced.
- **Project Gutenberg, Wikisource, LibriVox, Tatoeba** appear only as links in the reader's free-sources panel. Nothing from them is bundled. Check each text's licence before sharing it.

## Ideas and inspiration

I built Achso for my own German learning journey, and I hope others can use it too. I used these apps and websites while learning and drew inspiration from them: [Anki](https://apps.ankiweb.net/), [Terminal Lingo](https://terminal-lingo.com/), [INDEX 0](https://www.index-0.in/), Twin Text and [Speechling](https://speechling.com/). No code or assets were copied, and I am not affiliated with any of them.
