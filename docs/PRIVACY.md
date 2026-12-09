# Privacy

Achso has no account, no analytics and no ads. Your profile and progress are not sent anywhere unless you turn on sync, and then only as a locked copy. A message is sent to the author only when you send feedback.

## What is stored, and where

| Data | Windows app | Browser, iPhone and Android apps |
|---|---|---|
| Progress, streaks, settings, starred words, profile | SQLite file `lrq.db` in `%APPDATA%\com.learnrealquick.app\` | the browser's or the app's own localStorage |
| Books you add to the reader | the app window's IndexedDB | the browser's IndexedDB |
| Audio cache | the app's own files | the browser's cache, filled the first time a clip plays |

Unless you turn on sync, your data stays on your device. Settings has a button to save a backup file and one to restore it. Backups are manual. If you clear your browser data, uninstall, or Safari evicts the storage of a site that is not added to the Home Screen, the data is gone unless you saved a backup.

## Live captions and screen lens (Windows)

- **Captions** listen to what the PC is playing, not to the microphone. The sound is turned into text on your PC and thrown away. It is never recorded or uploaded.
- **The transcript** lives in memory until you close the app or start again. It is written to disk only if you press *Save transcript*.
- **The lens** takes one picture of your main screen when you open it, keeps it in memory, and forgets it when you close the lens.
- **Separate from the course.** Live translation does not read or change your study progress, and nothing from it is synced.
- **Language models** are kept in `%APPDATA%\com.learnrealquick.app\models\`. The Live page can delete them.
- Captioning a call or a stream may need the other people's agreement where you live. Ask first.

## What goes over the network

- The browser version downloads the app and the audio from wherever it is hosted. The host sees an ordinary web request, including your IP address, as with any website.
- The Windows app asks GitHub for `latest.json` at start and every few hours to look for a newer version. No data about you is included. Update files are signed and only installed if the signature matches.
- When you press *Download* on the Live page, the Windows app fetches the language models from GitHub (speech) and Mozilla (translation) and checks every file against a fixed fingerprint. Like any download, those hosts see your IP address. Nothing else is sent.
- Links in the reader's free-sources list open external sites in your browser, only when you click them.
- Optional: **sync between your devices.** If you turn it on, your name, profile picture, study settings and progress are locked on your device with a key only you have, and the locked copy is stored on a small server (Cloudflare). The server cannot read it and there is no account or email. You can delete the online copy any time in Settings, Sync.
- Optional: **feedback.** If you send a bug report or idea from Settings, your message, the optional contact you type, the app version and your device type go to the same Cloudflare server and are copied into the developer's private Discord channel. Nothing about your progress or name. Reports are kept until the developer deletes them; ask through the feedback form to have yours removed.
- To limit abuse, the server keeps a hash of your connection (not the address itself) with a counter, and removes it after the hour has passed.
- The iPhone and Android apps contain the course audio, so studying needs no network at all.
- Optional: you can serve the app from your own PC and open it on your phone over Tailscale. That traffic goes between your own devices.

When an audio clip is missing, the app falls back to your system's voice. That runs on your device.

## Future

Optional accounts and friends or groups are planned. If they are built they will be opt-in, offline use will keep working without them, and this page will say exactly what would be sent before any release that includes them.

## Questions

Open an issue at <https://github.com/indev11/achso/issues>. Security problems: see [SECURITY.md](../SECURITY.md).

Last changed: 8 December 2026.
