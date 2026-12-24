# Spatial HQ decisions

Dated record of choices that are easy to forget. Newest first.

## 2026-12-23 · Launcher and preview without a headset (review branch, not released)

- The launcher answers at once when the browser has no WebXR or says no headset, and after 5 seconds when it never answers. It then says "No headset found" and puts the preview first. Enter stays on while a browser is still silent, so a slow headset is never locked out. A link that names a room still opens the preview by itself.
- Under 600 px wide the preview shows one panel at a time as a page. `src/reading.js` runs the panel's own draw code against a recorder and lays the same words, buttons and charts out in one column, 14 px or larger. There is no second layout to keep up. Panels may give it hints with `p.keep?.()` and `p.breakAt?.()`. In the headset those calls do nothing.
- A browser that cannot draw 3D gets the launcher and the same panels (`src/flatstage.js`).
- Sample mode is on only with `?sample=1`, or `<html data-sample="1">` in a packaged test copy. It is never remembered and never stands in for a feed that failed. Every screen then says "Sample", not "live", and no feed, account file or saved record is read.
- Hands, controllers, the frame loop and the room build are unchanged. `node tools/previewcheck.mjs` covers the launcher and the preview.

## 2026-12-10 · Auto-merge claude branches to production

Jack asked for every push to a `claude/**` branch to merge into main automatically and reach the live site. `.github/workflows/automerge-claude.yml` merges the pushed commit into main (fast-forward when possible, otherwise a merge commit, never forced), runs the syntax checks and tests, pushes main, runs `tools/deploy.sh --production` and deletes the branch. Deploy is a script, not a push-triggered workflow, so the workflow calls it directly. A conflict or failed test fails the run and leaves main and the branch untouched. A `GITHUB_TOKEN` push cannot change `.github/workflows/`, so a branch that edits the workflow must be merged by a person. Lab work stays on `realism` and ships with `tools/deploy.sh`; do not put lab experiments on a `claude/` branch.

## 2026-12-07 · All rooms and paired reading · 2.3.0

Jack requested the improvements across all four rooms on the live Quest site. Preserve Skyline and the Top 25 rule. The dock now offers Room, Pair and single-panel focus. Pair temporarily arranges two related screens near the wearer. Room restores the saved layout. Browser previews use a wider viewpoint. Headsets use the tracked pose.

- Investments opens on Agentic planned allocations. Sector totals describe targets. The separate Apex comparison averages graded five-session paper picks against their matched SPY windows. Neither is an account return. Open Account results for protected performance and check the selected account there. Keep private files and credentials outside Spatial HQ.
- Operations pins and review marks stay in the browser. A changed revision needs another review. Local review is independent of verified execution. Project notes and the automation ledger have independent dates. No scheduler or external app writes.
- Sports compares up to five prior qualifying finals per team using the event season. Keep only verified Top 25 college matchups, even for form charts. Fantasy from the local Sports Hub cache is opt-in and cleared from view on departure. Never persist copies of team or player records.
- Study loads the public FP511–513 bank on request, parses known literals and never runs remote scripts. Keep grades and the current round on this device. Only the built-in 20 quick cards work without fetching the course bank. Do not represent fixed practice questions as a full certification exam.

## 2026-12-07 · Sports across five leagues · 2.2.0

Jack requested the expanded Sports room in live Skyline. The standing rule for college games is Top 25 only. A game qualifies if ESPN supplies a rank from 1 through 25 for either participant at that event. An unranked opponent is fine. Hide games without a qualifying rank, including future games whose ranks are unknown. Apply this rule to the daily wall, ticker, date browsing, schedules and individual forecasts. Full standings remain available for context. Label broader model statistics explicitly and keep individual unverified college games out of those views.

The default Sports link opens Today. Add `&league=nfl`, `nba`, `mlb`, `cfb` or `cbb` to `?room=sports` for a specific board. Use `&team=PHI` or `&team=BOS` for a favorite. The old NFL comparison is available under NFL archive.

The room checks today's ESPN boards roughly once per minute while active. A check time describes the request. Scores may lag. Mark stale or unavailable sources. Sports Hub predictions are saved pregame estimates, with separate grading and research labels. Missing markets stay empty. This is a display filter in Spatial HQ. It does not change source apps, model training or pool entries.

Nectars standings use the dated public table and season archive. Reading a saved matchup or Pick’em summary requires a tap and the same browser profile as Sports Hub. Clear displayed private copies on departure. Do not sign into accounts, upload local records or infer Survivor eligibility. Use the source app for entries and private pool state.

## 2026-12-07 · All four rooms · 2.1.0

Jack wants the improvements live across Spatial HQ. Give all four rooms the same attention going forward. Keep Skyline as the sole environment. One shared shell supports a separate workspace, lighting and screen arrangement for each activity. Keep the market ticker in Investments only.

On entry the room picker and dock offer the same destinations. A link ending in `?room=ops`, `?room=invest`, `?room=sports` or `?room=study` opens that workspace. Existing look links still work. Study progress is device-local. The three redesigned rooms have fresh panel positions with earlier placements retained in storage. Investments keeps its placements. Per-device graphics choices apply on the next headset entry and default to the original sharp setting.

Operations distinguishes evidence from job status. Sports reads the public NFL archive and reports scores with the dates available. Personal league actions still open the source apps. No sign-in, account writes or private feeds are added. New experiments continue in the lab.

## 2026-12-07 · Production 2.0.0

Jack approved promoting the full Skyline build to the regular Quest link. The release uses realism d589df7 and retains the independent lab. New experiments still require separate approval for promotion. The previous production revision was a41dfc8. The original layout data stays in place. The new dock and screens start with a fresh layout because their dimensions and placement changed. Existing headset test history stays available.

## 2026-12-07 · Skyline only, lab 2.0

Jack chose the Skyline penthouse as the only Investments environment. Retire B/C switching and preloading. Existing look URLs resolve to Skyline. Keep the four work areas, with Investments first on a fresh browser. Reopen the last room thereafter.

The panel dock isolates one readable surface at a time. Focus zoom changes only that surface. The room floor stays fixed when recentering. The desk and controls follow eye height. Layout reset, handedness and undo are available inside the headset. Lab storage has its own prefix on the shared origin. This prevents accidental settings changes across builds but provides no security isolation.

Use dated, published research returns for Agentic comparisons. These are individual security returns, separate from account performance and daily quote history. Draw close lines only for recorded closes. Keep gaps in coverage explicit. Show paper tracking separately from execution status. The Operations reader accepts data literals only.

Keep the encrypted account reader out of this public build. Review upstream public field minimization separately before expanding private features. No credentials, portfolio exports or browser captures belong in the repository.

## 2026-12-03 · Real first
- Jack: the Investments room leads with the real account. With nothing selected, the wall and desk show the largest Agentic target; paper stays on its own side.

## 2026-12-03 · Build 1.5.0-lab: Investments screens
- Four screens, not five: hero wall, Apex (amber, left), Agentic (cyan, right), research desk. Drawn in `src/invest.js`.
- One selection drives the room: `state.sel` is a paper candidate, a paper position or an Agentic name; the wall and desk follow it.
- No invented price history. Real stored bars where the paper file has them; otherwise levels, plus for candidates a
  volatility range labelled "not a forecast". Agentic prices are the ones in the published target file, shown with its date.
- Agentic Performance and Activity stay visibly locked until the encrypted, passphrase-decrypted reader exists.
- The ticker shows the newest published scan with its timestamp; no keyless public quote source was found.

## 2026-12-03 · Jack strengthens the lab brief
- Investments room layout set (concept: `docs/investments-layout-target.png`): ticker band, hero market wall in
  the centre, Apex left, Agentic right, research desk in front. Finish it to an impressive standard before other rooms.
- New scorecard: readability 25%, functionality and data accuracy 25%, visual realism 20%, VR usability 20%,
  performance 10%. Every build: before/after screenshots, regression check, scorecard. Headset numbers stay
  "unverified" until measured on the Quest 3.
- The afternoon agent is an independent reviewer that challenges the morning agent. Both keep a cumulative backlog.
- Jack OK'd Agentic positions, performance and trade activity (17:54), shown only through an encrypted, read-only
  file decrypted in the headset with his passphrase; never plain text in the public repo or site. Account numbers,
  dollar balances, sign-ins and secrets stay off every screen.

## 2026-12-03 · Jack: the screens come first, Investments first
- Jack (17:49): the backgrounds look great, but the information has to be visually great. Investments shows no charts,
  several screens repeat the same Apex paper data, card content is weak, and the Sports room has almost nothing.
- New order: (1) Investments screens redesigned for VR until they are excellent, (2) rendering method comparison,
  then lighting. Sports screens come after the Investments standard is set. Other rooms wait.
- Rendering experiments may still run, but no more than one run in three until Jack approves the Investments screens.

## 2026-12-03 · Lab safeguards
- `tools/deploy.sh` now enforces production isolation in code: a lab deploy only replaces `/lab/` and aborts if any file outside it would change. Production needs `--production` and Jack's approval.
- Every experiment is scored with one weighted scorecard (in `LAB-LOG.md`) and compared with the best build so far. Worse experiments are reverted, not accumulated.

## 2026-12-03 · Lab moves to /lab/; production stays on main
- The lab had been pushed straight onto `gh-pages`, which replaced the live site. Fixed: `tools/deploy.sh` publishes `main` at the root and `realism` under `/lab/`.
- Lab URL: https://mcdermottj639.github.io/Oculus/lab/?look=a (also b, c). Nothing from the lab reaches the root without Jack's approval.
- Look A is the lab baseline, not the final standard. The rendering method (modelled 3D, 360° photo, or hybrid) gets compared before any more rooms are polished.
- `LAB-LOG.md` records every experiment, failures included.

## 2026-12-03 · Build 1.4 lab: realism overhaul, Investments room only
- Jack froze new features: the goal is a premium, realistic room. One exceptional room before four.
- Three looks of the Investments room, chosen with `?look=a|b|c` (`src/realroom.js`). Without the parameter the old room shows, so nothing changes until a look is approved.
  A Skyline penthouse (night Shanghai skyline, dark wood, black marble). B Walnut library (warm, enclosed). C Daylight trading floor (white stone, concrete).
- Assets are CC0 only: Poly Haven models and panoramas, ambientCG surfaces (`assets/real/CREDITS.txt`). Nothing bought.
- Rendering is Quest-minded: one photo sphere for the view, image-based light from the same photo, 4 lights, ACES tone mapping in this room only.
  Light pools, wall washes and contact shadows are painted once ("baked"); no real-time shadows or reflections.
- Measured per look (desktop, scene count): about 100 meshes, 155k triangles, 4 lights, 65 textures at 1K. Quest frame rate not yet measured.
- The panorama photos are taken at street level, so the ground half is replaced with a mirrored, darkened river; the room reads as a high floor over the water.
- The two chart screens bend into one curved display bay in the media wall. Screens are now 93% opaque for readability, and the move handle is larger and says "Hold to move".
- Saved screen positions are kept per look.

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

## 2026-12-10 · Every afternoon run delivers an improvement (Jack)
- Jack: "always make improvements." The afternoon run still checks the morning's change first. When the morning made no change, or verification passes, it also ships one improvement from the current priority (Investments screens, then room realism, lighting, Sports), within its budget, with scoped vrcheck before and after, and reverts any regression.
- The stored afternoon prompt still says to end early when there is no morning change. Jack's direction here overrides that until the prompt is updated.

## 2026-12-10 · Apex screen: live book first, research panel second (Jack, 4:30 PM ET)
- The Apex screen's main area is reserved for the live Apex brokerage book: holdings, leverage, cushion, each stop and target, and open Buy tickets. That data may arrive only as an encrypted, read-only file from Portfolio, decrypted in the headset with Jack's passphrase, the same method approved for Agentic. Until that file is published the screen says "Live book: waiting on Portfolio feed" and shows no numbers. Nothing from the account, including its number, goes in this repo or on the site in plain text.
- The v2.9 research scan (apex-paper-v29.json) moves to a compact panel titled "Apex v2.9 research (live)", with its source time and stale flag. The screen's "PAPER" badge is removed. The research results in that file are still simulated; the Results wall and desk keep saying so.
- This replaces "Apex (paper)" in the CLAUDE.md screen rule. Apex and Agentic still stay on separate, labelled screens.

## 2026-12-10 · Headset comfort: steady screens and reading views at 1.8–2.0 m (Jack, evening)
- Jack's headset report: the screens blink and jump, and the cards are too close.
- Steady screens: a hover highlight is drawn only after the pointed-at control has held for 120 ms (`HOVER_SETTLE_MS`). In a session, screen repaints wait in a queue and the frame loop paints one screen per frame. The desktop preview paints at once. A session that asks for 90 Hz and then runs two consecutive seconds under 90% of it (after the first 3 s) moves to 72 Hz once, and the test-log row records `hzDropped`.
- Spacing: Focus sits 1.8 m from the recentered eye (`FOCUS_DISTANCE`), Pair views 1.8–1.9 m and the mixed-reality arc 1.9–2.0 m. Each width grows by the same ratio as its distance, so angular size and text size on the eye never shrink; a test holds this. The physical desk consoles and the room wall screens stay where they were.
- A mixed-reality screen the wearer already moved keeps its saved place, and keeps the angular size it had there.
