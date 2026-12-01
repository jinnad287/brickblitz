# Local audio assets

The app looks for these optional looping music files at runtime:

- `brickblitz-menu.mp3` — main menu music
- `brickblitz-background.mp3` — in-game background music

Place files with those names in this directory. These MP3s are intentionally excluded from Git until their redistribution permissions are confirmed. Without them, gameplay remains available but the corresponding background music will not play. Short sound effects are synthesized in `src/main.js` and do not need separate audio files.
