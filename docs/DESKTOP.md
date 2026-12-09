# Achso desktop app (Windows tested; Linux and macOS built but not tested yet)

The desktop app is the same web app in a native window (Tauri 2). Rust is a thin shell (window, SQLite database, signed self-updates, restart) plus the Windows-only live features in `src-tauri/src/live/`: sound capture, speech recognition, screen reading, model download and global keys.
Your progress lives in a SQLite file (`%APPDATA%\com.learnrealquick.app\lrq.db`). The browser/PWA version keeps using localStorage; `src/lib/kv.ts` hides the difference.

## One-time setup (Windows)
1. **Rust:** install from <https://rustup.rs> (or `winget install Rustlang.Rustup`).
2. **C++ build tools:** Visual Studio Installer → *Desktop development with C++* (MSVC + Windows 11 SDK). WebView2 is already part of Windows 11.
3. `npm install`
4. **Speech runtime** (live captions): `python tools/fetch_voice.py` downloads it into `src-tauri/vendor/` and checks its SHA-256. Without it the Windows build fails.

Rust tests: `cargo test` in `src-tauri/`; add `-- --ignored` to also open the real sound device.

## Everyday commands
| | |
|---|---|
| `npm run desktop:dev` | the app in a window with live reload |
| `npm run desktop:build` | the installer, in `src-tauri/target/release/bundle/nsis/` |
| `npm run dev` / `npm test` / `npx playwright test` | the web app and its tests, as before |

## How updates work
1. At launch (after 5 s) and every 4 hours the app asks `…/releases/latest/download/latest.json` for a newer version.
2. If there is one, it downloads it in the background and shows **"Version X is ready. Update now"**.
3. *Update now* runs the installer silently (per-user install, so no admin prompt) and restarts the app.
Every update file is signed. The app only installs files signed with your private key; its public half is in `src-tauri/tauri.conf.json`.

## Releasing
1. Put the real GitHub user name in `src-tauri/tauri.conf.json` → `plugins.updater.endpoints`.
2. Add two repository secrets (Settings → Secrets → Actions):
   - `TAURI_SIGNING_PRIVATE_KEY`: the contents of `C:\Users\<you>\.tauri\lrq.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: leave empty if you created the key without a password
3. Bump `version` in `package.json`, add a line to `CHANGES` in `src/lib/update.svelte.ts`, commit.
4. `git tag v1.2.1 && git push --tags`. The *Release* workflow builds, signs and publishes. Installed apps pick it up.

**Never commit the private key. Back it up somewhere safe: if you lose it, installed apps can no longer be updated.**

## Unsigned first
The installer is not code-signed yet, so Windows SmartScreen says "unknown publisher" the first time: *More info → Run anyway*.
Updates after that install quietly. Free signing for open source: SignPath Foundation (apply on their site); alternatives: Azure Trusted Signing, Microsoft Store.

## Linux and macOS (built, not tested yet)
The release workflow already builds a Linux `.deb` and `.AppImage` (Ubuntu 22.04) and a universal macOS `.dmg` and `.app`. None of these have been run by anyone yet. Expect to fix things: the window uses a custom title bar, and the Linux build uses the system WebKit.
Without an Apple Developer ID ($99/year) and notarization, macOS shows a warning on first open. Test on a real Mac before promising anything.

## Not done yet / known gaps
- No Content-Security-Policy is set in `tauri.conf.json`.
- Books you import still live in the web view's IndexedDB, not in SQLite. Profile pictures are small and are stored in SQLite.
- The desktop build has not been compiled in CI yet.
