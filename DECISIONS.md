# Spatial HQ decisions

Dated record of choices that are easy to forget. Newest first.

## 2026-12-03 · Real data waits for a hosting and storage review
- The site is public, and every app under `mcdermottj639.github.io` shares one browser origin. Browser storage (localStorage, IndexedDB) is shared across all of them, so a script on any one page can read what the others saved.
- V1 stores only panel layout and test results, both non-sensitive.
- Before any real portfolio or account data is shown: decide on sign-in, a separate origin (own domain or another host), and where the data lives. Nothing sensitive goes in this public repo.
- three.js is now served from this repo (`vendor/`) instead of a CDN, so no third-party script runs on the shared origin.

## 2026-12-03 · Plain three.js and WebXR, not Meta's Immersive Web SDK
- Why: no build step, one static site on GitHub Pages, and a small codebase that any coding agent can read end to end.
- Cost: we write our own input, panels and layout code instead of using the SDK's.
- Revisit when V2 or V3 needs what the SDK already provides: pinned panels (anchors), desk and wall detection, or its on-headset agent testing tools. The SDK is built on three.js, so the scene code can carry over.

## 2026-12-03 · Test results are labelled by device
- Each test row records the device from its graphics chip: `Quest (...)`, `Emulator` or `Desktop`.
- Only `Quest` rows count as headset results. Emulator and desktop rows prove the code runs, not comfort, readability or real frame rate.
