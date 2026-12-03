# Spatial HQ

Jack's personal spatial workspace for his apps, built for the Meta Quest 3 and any WebXR headset.
The plan doc (Claude Docs, "Spatial HQ Plan") is the only spec. Check it before changing scope.

## Stack
- Static site, no build step: `index.html` + ES modules in `src/`, three.js 0.160.0 vendored in `vendor/` and loaded through an import map (no CDN scripts).
- Served by GitHub Pages from the `gh-pages` branch at https://mcdermottj639.github.io/Oculus/. Ship the lab = push `realism`, then run `tools/deploy.sh`: it replaces `/lab/` only and aborts if any production file would change. Ship production = push `main`, then `tools/deploy.sh --production`, only with Jack's approval. Never push a branch straight onto `gh-pages`, and never put lab work at the root without Jack's approval. WebXR needs HTTPS, which Pages provides.
- `src/panel.js` draws each panel on a 2D canvas used as a texture; hit tests map ray UVs back to canvas regions.
- `src/rooms.js` builds the four rooms (Operations, Investments, Sports, Study) and says where each room's screens go (`SPOTS`). Shells, skylines and light are drawn in code; furniture is the CC0 KayKit Furniture Bits pack in `assets/furniture/`.
- `src/realroom.js` is the Build 1.4 realism lab: a realistic Investments room in three looks. `?look=a|b|c` opens that look's Investments room; the A/B/C row (page and headset dock) switches in place. CC0 assets in `assets/real/`. `window.__shq.view(yaw, pitch)` fixes the camera for comparison screenshots.
- `src/live.js` reads live data, read only, from files Jack's other apps already publish on the same site. It never requests Portfolio's encrypted `data.json` and never copies data into this repo.
- `src/views.js` draws the Operations, Sports and Study screens. `src/invest.js` draws the Investments room's four screens (hero market wall, Apex, Agentic, research desk) and holds its type-size rules. `src/content.js` holds app links and the FP513 study cards.
- `tools/shots.mjs` is the lab's evidence harness: fixed-camera and Quest-density screenshots, a click-through of every Investments control, renderer counts. Live files are replayed from a folder outside the repo (`--data`).
- `src/main.js` is the scene, input (controllers, hand pinch, mouse), screen placement and focus, modes and the headset test log.

## Records
- `DECISIONS.md` holds architecture and security decisions. Add to it when one is made.
- Bump `BUILD` in `src/main.js` on every release; test rows record it.

## Rules
- Read only. Never write to Jack's other apps or accounts from here.
- No account numbers, balances, sign-ins or secrets in this public repo or on any screen. Apex (paper) and Agentic (real account) stay on separate screens and are always labelled. Agentic shows published targets and weights, plus positions, performance and trade activity only from an encrypted file decrypted in the headset with Jack's passphrase (Jack's OK, Dec 3 2026); never plain text in this repo or on the site.
- Every data screen shows its source's own timestamp and flags stale data. Never fall back to made-up numbers.
- Every control must work with a hand pinch and a controller.
- Keep the desktop preview working: it is the fallback and the quick test.
- Check: `node --check src/*.js`, then load `index.html` over a local server and confirm no console errors.
