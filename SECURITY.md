# Security

## Reporting a problem

Please do not open a public issue for a security problem. Use **Security → Report a vulnerability** on this repository (GitHub private reporting). You can also use Settings → Feedback in the app and ask to be contacted, without describing the problem in detail.

This is a free project kept by one person. Expect an answer within about two weeks.

## What the app is allowed to do

- **Windows:** the web view runs under a content security policy that only allows the app's own scripts.
- **Phones and web:** no contacts or location. The camera is asked for only when you tap Scan QR code to pair sync, and the microphone only when you tap Say it on a card. Frames and recordings stay on the device in memory and are not saved or sent. Network is used for audio files, optional sync and optional feedback.
- **Sync:** progress is encrypted on your device. The server stores a locked copy it cannot read, limits how many new copies one connection can create, and keeps only an hourly hash of your address for that limit.
- **Updates (desktop):** update files are signed; the app refuses a file whose signature does not match.

## Known limits

- The Windows installer and the macOS build are not code signed, so the system warns before the first run.
- The Android APK is signed with this project's own key, not through an app store. The iPhone IPA is unsigned and is signed on your device by AltStore.
