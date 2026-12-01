# BrickBlitz

BrickBlitz is a colorful arcade block puzzle with timed Blitz and endless Marathon modes. It runs as a web app and can be packaged for desktop and mobile with Tauri 2.

## Features

- Seven-piece bag randomizer, piece hold, ghost preview, rotation, mirror flip, and soft/hard drops
- Combo scoring and a chargeable Frenzy meter
- Keyboard, pointer, and touch controls with configurable settings
- Separate menu and gameplay music, adjustable sound effects, and local high scores
- Optional Firebase accounts, leaderboard, profiles, and community features
- Tauri packaging for supported desktop and mobile targets

## Project layout

```text
.
├── index.html                  # UI, styles, responsive layout, overlays
├── src/
│   ├── main.js                 # Game engine, input, rendering, audio, menus
│   ├── community.js            # Firebase-backed online features
│   ├── firebase-config.js      # Firebase web configuration
│   └── assets/                 # Local audio files (see src/assets/README.md)
├── src-tauri/                  # Tauri 2 configuration and Rust application shell
├── docs/                       # Architecture and project information guide
├── firestore.rules             # Firestore access rules
└── .github/workflows/          # Continuous integration
```

## Requirements

- Node.js and npm
- Rust toolchain for native Tauri builds
- Platform build tools for the target: Xcode tools on macOS, Android Studio SDK/NDK for Android, and the corresponding Windows toolchain for Windows builds

## Get started

```sh
npm ci
npm run build
```

`npm run build` copies the frontend into `dist/`. For the desktop development app, run:

```sh
npx tauri dev
```

Add the two local soundtrack files described in [src/assets/README.md](src/assets/README.md) to enable menu and gameplay music. They are not included in this repository while redistribution rights are unconfirmed; the game still runs without them.

## Package the app

```sh
# macOS DMG
npm run build:dmg

# Android package (after Android setup)
npx tauri android build
```

Tauri uses the native target toolchain for each platform. Signing and store submission are separate release steps.

## Online features

Core gameplay and high scores work locally. Online community features use Firebase Authentication and Cloud Firestore. The current web configuration is in `src/firebase-config.js`; it is client-side configuration, not a private credential. Restrict data access with the included Firestore rules and Firebase Console settings. Deploy rules with the Firebase CLI after reviewing them for your project:

```sh
firebase deploy --only firestore:rules
```

## Documentation

- [Game architecture and code guide (PDF)](docs/BrickBlitz-Game-Guide.pdf)
- [Editable game architecture and code guide (DOCX)](docs/BrickBlitz-Game-Guide.docx)
- [Original project notes (archive)](docs/archive/BrickBlitz-Original-Notes.md)

## Development notes

The frontend is plain HTML, CSS, and JavaScript. Game rendering uses Canvas 2D, while audio effects are synthesized with the Web Audio API. The Rust side is the Tauri shell; game rules and most UI behavior live in `src/main.js`.

The project currently has no automated gameplay test suite. CI checks that the frontend build completes.

## License

No reuse license is included. All rights remain with their respective owners unless a license is added by the project owner.
