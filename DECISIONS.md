# Spatial HQ decisions

Dated record of choices that are easy to forget. Newest first.

## 2026-12-03 · Build 1.3: chart wall and glass screens
- Jack's headset review: 1.2 looked cartoony and Investments needed real charts.
- Every screen is now dark glass (see-through, lit edge, light text) instead of a white tablet. Main buttons are blue.
- Investments gets a chart wall facing the seat: Apex (paper) and Agentic (real targets, weights only) each have their own chart screen, labelled, next to their own table. The tables moved to the side walls.
- Charts use only fields already loaded. No price history yet: candle charts need a published read-only price file, with no API key on this public site.
- Mixed reality spaces screens by width along the arc, so five screens never overlap.

## 2026-12-03 · Build 1.2: rooms and live data
- Jack asked for real rooms and real data ahead of the headset review, so V2's data work started early.
- Live data is fetched at run time from files his apps already publish publicly: Portfolio's Apex paper scan and Agentic target file, Operations HQ's page data, Sports Hub's NFL file. Nothing is copied into this repo, so this site redistributes nothing new.
- Agentic's file includes a dollar "book" figure. It is dropped on load and never shown. Portfolio's encrypted account file is never requested.
- Furniture: KayKit Furniture Bits 1.0 by Kay Lousberg, CC0, recoloured. Room shells, skylines and lighting are drawn in code.
- Not photoreal. The look is stylised 3D; a panoramic photo backdrop per room is the next step if Jack wants it closer to the concept art.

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
