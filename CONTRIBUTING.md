# Contributing

Thanks for helping improve BrickBlitz.

## Local setup

1. Install Node.js, npm, and (for native app builds) Rust and the platform's Tauri prerequisites.
2. Run `npm ci` to install the locked dependencies.
3. Run `npm run build` to prepare the web frontend.
4. Run `npx tauri dev` to launch the native development app.

## Change guidelines

- Keep game rules and rendering in `src/main.js`; keep online service code in `src/community.js`.
- Keep the UI responsive and preserve keyboard, pointer, and touch input behavior.
- Avoid committing generated bundles, platform build caches, local configuration, or audio files without redistribution permission.
- Describe user-visible changes and the platforms you checked in pull requests.

## Pull requests

Open a focused pull request with a clear summary and steps to reproduce or review the change. If a build or platform check could not be run, state that in the pull request description.
