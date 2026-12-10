# Privacy

Achso has no account, no analytics and no ads. Your profile and progress are not sent anywhere unless you turn on sync, and then only as a locked copy. A message is sent to the author only when you send feedback.

## What is stored, and where

| Data | Windows app | Browser, iPhone and Android apps |
|---|---|---|
| Progress, streaks, settings, starred words, profile | SQLite file `lrq.db` in `%APPDATA%\com.learnrealquick.app\` | the browser's or the app's own localStorage |
| Books you add to the reader | the app window's IndexedDB | the browser's IndexedDB |
| Audio cache | the app's own files | the browser's cache, filled the first time a clip plays |

Unless you turn on sync, your data stays on your device. Settings has a button to save a backup file and one to restore it. Backups are manual. If you clear your browser data, uninstall, or Safari evicts the storage of a site that is not added to the Home Screen, the data is gone unless you saved a backup.

## Microphone and camera

- **Say it** (the button on a card) opens the microphone only while you hold a recording of up to 6 seconds. The recording stays in memory, plays back once next to the German clip, and is dropped when the card changes. It is never saved or uploaded. If you refuse the permission, nothing is recorded and the rest of the app works as before.
- **Scan QR code** (sync pairing, phone) opens the camera only on that screen. Frames are read on the device and not kept. The code is also an `achso://` link, so the phone's own camera can open it; the app always asks before pairing from a link.

## What goes over the network

- The browser version downloads the app and the audio from wherever it is hosted. The host sees an ordinary web request, including your IP address, as with any website.
- The Windows app asks GitHub for `latest.json` at start and every few hours to look for a newer version. No data about you is included. Update files are signed and only installed if the signature matches.
- Links in the reader's free-sources list open external sites in your browser, only when you click them.
- Optional: **sync between your devices.** If you turn it on, your name, profile picture, study settings and progress are locked on your device with a key only you have, and the locked copy is stored on a small server (Cloudflare). The server cannot read it and there is no account or email. You can delete the online copy any time in Settings, Sync. To pair a phone you can scan a QR code that holds your key; the camera picture is read on the phone and never saved or sent, and anyone who scans your code can read your synced data.
- Optional: **feedback.** If you send a bug report or idea from Settings, your message, the optional contact you type, the app version and your device type go to the same Cloudflare server and are copied into the developer's private Discord channel. Nothing about your progress or name. Reports are kept until the developer deletes them; ask through the feedback form to have yours removed.
- To limit abuse, the server keeps a hash of your connection (not the address itself) with a counter, and removes it after the hour has passed.
- The iPhone and Android apps contain the course audio, so studying needs no network at all.
- Optional: you can serve the app from your own PC and open it on your phone over Tailscale. That traffic goes between your own devices.

When an audio clip is missing, the app falls back to your system's voice. That runs on your device.

## Future

Optional accounts and friends or groups are planned. If they are built they will be opt-in, offline use will keep working without them, and this page will say exactly what would be sent before any release that includes them.

## Questions

Open an issue at <https://github.com/indev11/achso/issues>. Security problems: see [SECURITY.md](../SECURITY.md).

Last changed: 9 December 2026.
