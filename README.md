<div align="center">

<img src="docs/img/social.png?v=1.7.0" alt="Achso: learn German from A1 to C1. Free, private, offline." width="100%">

**Learn German from what you read and hear.** <sub>Formerly LearnRealQuick and Klartext.</sub>

[![Release](https://img.shields.io/github/v/release/indev11/achso?style=flat-square&color=1e48d6)](https://github.com/indev11/achso/releases/latest)
![Platforms](https://img.shields.io/badge/Windows%20%7C%20Android%20%7C%20iPhone%20%7C%20Web-111111?style=flat-square)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-111111?style=flat-square)](LICENSE)

[![Open the web app](https://img.shields.io/badge/Open%20the%20web%20app-1e48d6?style=for-the-badge)](https://indev11.github.io/achso/app/)
[![Download](https://img.shields.io/badge/Download-111111?style=for-the-badge&logo=github)](https://github.com/indev11/achso/releases/latest)

[Landing page](https://indev11.github.io/achso/) · [Releases](https://github.com/indev11/achso/releases) · [Credits](CREDITS.md) · [Privacy](docs/PRIVACY.md) · [Content notes](docs/CONTENT.md)

</div>

A free German study app I built for my own learning: A1 to C1 vocabulary, grammar notes and a daily session that spaces your reviews. It is not a full course. It runs on your own device, works offline after setup, and keeps everything private. No account needed. Optional sync between your devices uses a key only you hold: show its QR code on the computer and scan it with your phone. The phone and the computer have their own interfaces and the same progress.

I built this for my own German learning journey. I'm sharing it in the hope that other learners find it useful too.

<p align="center"><img src="docs/img/home-desktop.png?v=1.7.0" alt="Home screen on desktop" width="100%"></p>

<p align="center">
  <img src="docs/img/learn-path.png?v=1.7.0" alt="Course path with a unit open" width="32%">
  <img src="docs/img/reader.png?v=1.7.0" alt="Reader with the translation below the paragraph" width="32%">
  <img src="docs/img/practice.png?v=1.7.0" alt="Practice: translating a sentence" width="32%">
</p>

<p align="center">
  <img src="docs/img/phone-home.png?v=1.7.0" alt="Home screen on a phone" width="220">
  <img src="docs/img/phone-reader.png?v=1.7.0" alt="Reader on a phone" width="220">
</p>

> [!IMPORTANT]
> Early beta. The course text has not been reviewed by a native speaker or teacher. Read [Status and limitations](#status-warnings-and-limitations) before relying on it.

## Features

<table>
<tr>
<td width="50%" valign="top">

### Today's session

- One button on Today. It plays what is due first, then ten new cards. You can still choose your own cards from Study, Review.
- Reviews space themselves: a card you get right comes back after 1, 3, 7, 15 and 33 days. A card you miss comes back a few cards later in the same session.
- **Known** means you got it right again after three weeks.
- On cards you have already met you type the answer instead of marking yourself. The article counts: leaving out or mixing up der, die and das gives a hint instead of a pass. Any of several English meanings is accepted.
- **Say it:** record yourself for up to six seconds and hear it right after the German clip. The recording stays in memory and is never saved or sent.

</td>
<td width="50%" valign="top">

### Learn

- A 105-unit study path, A1 to C1. About half the units start with a short grammar note; each has about 25 cards, a typing round and a test.
- 3,765 cards with audio: words with their plurals, irregular verbs (Präteritum and Perfekt), phrases, slang and sentences. The first A1 cards teach the words you need first.
- A word list you can browse, with example sentences and plurals.
- A reader for stories and your own books (.txt, .epub, .pdf with real text), with the translation under each sentence, below the paragraph, or as small meanings above words. Tap a word to see what it means and star it. *Sentences for you* is a short reader built from the course sentences, with the words you already know first.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Revise

- Flashcards in both directions, or mixed, in your own selection (level, starred, missed).
- A cover-and-test word list.

### Practice

- Translate a sentence with a word bank, fill in the blank, and dictation. Sessions have no set length; you end them.
- Daily streak, minutes studied and a year-long activity grid.

</td>
<td width="50%" valign="top">

### Everywhere

- Offline after the first load. Backup and restore your data to a file.
- Five profile pictures drawn from the logo. Pair a phone by scanning a QR code from the computer.
- Three looks: Bauhaus (paper and ink, light or dark), Schwarzwald (forest and brass) and Nordlicht (midnight and aurora).
- Pre-generated audio, with your system voice as a fallback.

</td>
</tr>
</table>

## Install

| Platform | How |
|---|---|
| **Windows** | Download the installer from [Releases](https://github.com/indev11/achso/releases/latest). It is not code-signed, so SmartScreen will say "unknown publisher": choose More info, then Run anyway. |
| **Android** | 8 or newer. Download the `.apk` from [Releases](https://github.com/indev11/achso/releases/latest) and open it on the phone. Android asks you to allow installs from your browser first. |
| **iPhone / iPad** | iOS 16 or newer. With [AltStore](https://altstore.io) set up, add the source `https://indev11.github.io/achso/altstore.json`, or download the `.ipa` from [Releases](https://github.com/indev11/achso/releases/latest) and open it in AltStore. With a free Apple ID, AltStore has to refresh the app every 7 days. |
| **Browser (PWA)** | Open <https://indev11.github.io/achso/app/>. On iPhone, use Share, then Add to Home Screen. Installed web apps are exempt from Safari's 7-day clean-up of site storage. |

<details>
<summary><b>Build from source</b> (Node 22)</summary>

```
npm install
npm run dev           # dev server with hot reload
npm start             # build, then serve on http://localhost:4173 and your LAN
npm run build         # production build into dist/
npm test              # unit tests (Vitest)
npm run test:e2e      # browser tests (Playwright)
npm run check         # type and Svelte checks
```

Desktop app (needs Rust and the C++ build tools, see [docs/DESKTOP.md](docs/DESKTOP.md)):

```
npm run desktop:dev   # the app in a window
npm run desktop:build # builds the installer
```

To use the app on your phone from your own PC without hosting it anywhere, `npm start` and open the PC's address on the phone, for example over Tailscale.

</details>

## Privacy

No account, no analytics, no ads. Progress and settings are stored in your browser (web) or in a SQLite file in your user folder (Windows).

- **Sync is off by default.** If you turn it on, a copy of your name, picture, study settings and progress, encrypted with your key, is stored on a small online server that cannot read it. You can delete that copy in Settings. See [server/README.md](server/README.md).
- **Feedback is sent only when you send it.** A bug report or idea from Settings goes to the same server.
- **Updates.** The Windows app asks GitHub whether a newer version exists.
- **Camera and microphone.** Only when you tap Scan QR code or Say it, and nothing is saved or sent.

Details: [docs/PRIVACY.md](docs/PRIVACY.md).

## Status, warnings and limitations

- **Early beta.** Expect rough edges.
- **Spacing is simple.** Five fixed gaps (1, 3, 7, 15, 33 days), not a learned model. Anki users will find it plain. Known counts from earlier versions fell because Known now means remembered for three weeks.
- **Course content is unreviewed.** Written with AI assistance, not taken from a textbook, and not checked by a native speaker or teacher. It may contain mistakes. See [docs/CONTENT.md](docs/CONTENT.md).
- **Windows installer is unsigned.** SmartScreen will warn you the first time. Automatic updates are signed with the project's own key.
- **Linux and macOS builds exist but are not tested yet.** The release workflow builds a Linux `.deb` and `.AppImage` and a macOS `.dmg`, but nobody has run them. They are unsigned, so macOS will warn on first open. Windows is the tested desktop app.
- **No app store.** The phone apps are installed by hand (APK) or through AltStore. They have been started on an emulator and a simulator, not yet on a real phone. Scanning a pairing QR code and recording with Say it were only tried with simulated camera and microphone, not on a real phone. The computer shows the code; it cannot scan one.
- **Back up your progress.** Unless you turn sync on, it exists only on your device. Sync does not carry your own books. Backups are manual JSON files from Settings. If you use the web version and do not add it to the Home Screen, Safari can clear its storage.
- **Audio is machine-generated**, made ahead of time (Piper for German, Kokoro for English). The system voice is used where a clip is missing. Voices and their licences are listed in [CREDITS.md](CREDITS.md).
- **Reader.** .txt, .epub and .pdf files that contain real text. Scanned PDFs without a text layer will not work. A translation file next to your book is optional; without one you still get word meanings. Rewriting a book at an easier level and translating it for you are not built.
- **No accounts or community yet.**

## Tech stack

Svelte 5, TypeScript and Vite. PWA through vite-plugin-pwa (Workbox). Windows desktop app with Tauri 2 (a thin Rust shell: SQLite through `tauri-plugin-sql`, signed self-updates). Android and iPhone apps with Capacitor, built by `.github/workflows/mobile.yml`. PDF text with pdf.js, EPUB with fflate. Tests with Vitest and Playwright. Type: Archivo, Inter, Source Serif 4, JetBrains Mono, Fraunces, Bricolage Grotesque.

<details>
<summary><b>Project structure</b></summary>

```
src/components/   Svelte screens and widgets
src/lib/          logic: storage (kv.ts), spacing (srs.ts), answer checking, reader, audio, course
src/data/         course text: words, verbs, phrases, slang, sentences, stories (plain .txt)
public/           icons and pre-generated audio (public/audio/{de,en})
src-tauri/        desktop shell (Rust): window, SQLite, updater
tools/            gen_audio.py (audio), make_icons.py, mobile.py, altstore.py, shots.mjs (screenshots)
landing/          static landing page (GitHub Pages)
docs/             desktop, privacy and content notes
tests/            unit and end-to-end tests
```

Course data format: `german|english|note` per line. Nouns: `der Tag, -e|day`. After adding lines, regenerate audio with `tools/gen_audio.py` (see its header; it needs Piper or Kokoro model files and ffmpeg).

</details>

## Contributing

Corrections to the course content are the most useful contribution: wrong or unnatural German, wrong meanings, wrong levels. Open an issue with the card or unit and the fix, or send a pull request against the files in `src/data/`. Bug reports and small fixes are welcome too. Run `npm run check`, `npm test` and `npm run test:e2e` before sending code.

## Roadmap

- Gentler spacing that learns from how hard each card is for you.
- Content review by a native speaker or teacher.
- Optional accounts, friends or groups. Offline use stays fully supported, and nothing will be on by default.
- Testing the Linux and macOS builds.
- Rewriting books at an easier level.
- Live captions and a screen lens moved out of Achso. They will come back as a separate app.

No dates.

## Licence and credits

The source code and the course text are [MIT](LICENSE) (c) 2026 indev11. Fonts, libraries and the voice models have their own licences, listed in [CREDITS.md](CREDITS.md).
