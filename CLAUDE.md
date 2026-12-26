# Spatial HQ

Jack's personal spatial workspace for his apps, built for the Meta Quest 3 and any WebXR headset.
See DECISIONS.md for Jack’s latest direction. Skyline is the shared environment for all four rooms. Keep future experiments in the lab until Jack approves production.

## Stack
- Static site, no build step: `index.html` + ES modules in `src/`, three.js 0.160.0 vendored in `vendor/` and loaded through an import map (no CDN scripts).
- Served by GitHub Pages from the `gh-pages` branch at https://mcdermottj639.github.io/Oculus/. Keep `realism` as source for the private Office under Test apps → Spatial HQ. Never publish a second playable copy. After approval, `tools/deploy.sh --retire-lab` replaces only the old public lab with a bookmark notice. Production deploys also keep that notice. Ship production = push `main`, then `tools/deploy.sh --production`, only with Jack's approval. Pushing a `claude/**` branch is that approval (Jack, Dec 10 2026): `.github/workflows/automerge-claude.yml` merges it into main, deploys production and deletes the branch. Never push a branch straight onto `gh-pages`, and never put lab work at the root without Jack's approval. WebXR needs HTTPS, which Pages provides.
- `src/panel.js` draws each panel on a 2D canvas used as a texture; hit tests map ray UVs back to canvas regions.
- `src/rooms.js` builds the four rooms (Operations, Investments, Sports, Study) and says where each room's screens go (`SPOTS`). All rooms share one shell and environment map. Each has its own furnishings, lighting and panel arrangement. The older low-poly furniture files are unused.
- `src/realroom.js` builds Skyline with CC0 assets in `assets/real/`. Old look links open Skyline. Use `window.__shq.view(yaw, pitch)` for matched desktop views.
- `src/live.js` reads live data, read only, from files Jack's other apps already publish on the same site. It never requests Portfolio's encrypted `data.json` and never copies data into this repo.
- Sports opens on Today. Keep **only games with at least one verified Top 25 team** in college football and men's college basketball everywhere in Spatial HQ. Use the ESPN rank attached to each event, including team schedules. Never substitute standings or today's poll for past ranks. NFL, NBA and MLB are unrestricted.
- `scorefeed.js` provides the read-only ESPN boards, standings and schedules. `slate.js` feeds Today and the ticker. `scoreboard.js` handles games and teams. `modeldesk.js` shows published Sports Hub forecasts and graded samples. `clubhouse.js` separates public history from opt-in summaries already on this device. Never copy private scores or picks into fixtures, logs or URLs.
- `src/invest.js` draws the Investments room's four screens (hero market wall, Apex, Agentic, research desk); one selection (`state.sel`) drives the wall and desk.
- `src/views.js` connects the panels. See `operations.js`, `sports.js`, `football.js` and `study.js` for room behavior. `src/content.js` holds app links and the FP513 study cards.
- `src/main.js` is the scene, input (controllers, hand pinch, mouse), screen placement and focus, modes and the headset test log.

## Reading views and sources
- `src/framing.js` defines Pair and the browser preview. Test both dock sides, focus, Pair and Room. A temporary reading layout never overwrites a moved panel.
- `investsummary.js` separates planned allocation from graded paper comparisons. Private account performance opens in Portfolio. `opstracking.js` keeps review marks separate from published job status.
- `studybank.js` reads the public Study Lab on demand. Preserve the original quick deck, missed review, practice progress and timer when changing storage.
- Never upload device fantasy data, marks, grades or account records. Existing source apps remain responsible for edits, submissions, sign-in and scheduler changes.

## Records
- `DECISIONS.md` holds architecture and security decisions. Add to it when one is made.
- Bump `BUILD_BASE` in `src/main.js` on every release; test rows record it.

## Rules
- Read only. Never write to Jack's other apps or accounts from here.
- No account numbers, balances, sign-ins or secrets in this public repo or on any screen. Apex and Agentic stay on separate screens and are always labelled. Apex's live book, like Agentic's account data, comes only from an encrypted file decrypted in the headset; its v2.9 research scan is labelled as research (Jack, Dec 10 2026). Agentic shows published targets and weights, plus positions, performance and trade activity only from an encrypted file decrypted in the headset with Jack's passphrase (Jack's OK, Dec 3 2026); never plain text in this repo or on the site.
- Every data screen shows its source's own timestamp and flags stale data. Never fall back to made-up numbers.
- Every control must work with a hand pinch and a controller.
- Keep the desktop preview working: it is the fallback and the quick test.
- Run `for f in src/*.js; do node --check "$f" || exit 1; done` and `node --test tools/*.test.mjs` from the root with Node 22.
- Install the optional Quest emulator checks with `npm ci --prefix tools` and `(cd tools && npx playwright install chromium)`. Run `node tools/vrcheck.mjs`. After publishing use `node tools/vrcheck.mjs --published production` to check the live site. Check experiments locally and in the private Office. Use `CHROMIUM_PATH` to select an existing Chromium. If network access is unavailable, pass `--feeds /absolute/private/directory` containing the six published feeds by basename. Keep those files and screenshots outside the repository.
- For a focused Sports check run `node tools/vrcheck.mjs --sports-only`. With `--feeds`, add `--espn /outside/repo/espn` for local score replay. See the script header for filenames.
- Test the affected views on each change. Run full emulation on Mondays and after shared input, layout or renderer changes. Record which data and device were used. Keep hardware results separate.
- A successful scheduled run records its starting revision, tests, end revision or reason for no change, and the verified Office test revision if available. If blocked, report the actual error and avoid claiming a deployment. Preserve the morning build and independent afternoon review cadence and the owner's cost limits.
