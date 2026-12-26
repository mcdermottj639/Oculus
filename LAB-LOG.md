# Lab log

Running record of every lab experiment, failures included. Newest first. One entry per experiment:
what was tried, the evidence (screenshots from fixed camera angles, numbers), and whether it was kept.
Anything not measured on the Quest itself is marked "desktop only".

## 2026-12-25 · 2.4.6 candidate · Back returns to your two screens (Claude, Jack's chat; draft, waits for Jack's yes)

- Codex finished this on Dec 17–18 (#2). Same change, brought from 2.4.2 onto 2.4.5.
- Enlarge one screen, then Back returns to the pair you came from (Pair, Compare, Daily or Clubs). While a screen is large, the dock offers temporary reading sizes; the saved size does not change.
- Checked: 82 Node tests and the full Quest 3 emulation (VR and mixed reality, all four rooms) with public feeds from the repos. Sports score sources were offline in that run. A physical headset is unverified.

## 2026-12-24 · 2.4.5 · Agentic names lead with the entry zone when no plan price is published (Claude, morning scheduled run)
Started 3:34 AM ET at f9e3dc2 (2.4.4 code on main, unchanged since Dec 20; reviewed SHA f9e3dc2). Owner input: the task prompt says no Spatial notes are open in HQ (checked Dec 23); the private handoff itself cannot be read from this session (no Drive tool). Draft PRs #2, #3, #4 unchanged since Dec 18–21 and untouched; this run stayed out of PR #2's files except the one-line `BUILD_BASE` bump. **Outstanding review:** 2.4.2–2.4.4 and this build have no afternoon verification (afternoon task paused). Blink work (2.3.4–2.3.8) still waits for Jack's headset report; no new evidence.
- Diagnosis (the step the Dec 20 and Dec 23 handoffs named): the reader is right. The Agentic plan file (now dated Dec 23, fresh) has no plan-price field; a price appears only inside the entry text of names whose zone was tightened (4 of 13 today). The other names publish an entry zone, stop and target but no price, so the wall's headline number and the Targets column were a dash. Data, not a reader bug; nothing is inferred or invented.
- Change (`src/invest.js`; `BUILD_BASE` 2.4.5), only for Agentic names with no published plan price:
  - Wall headline: "Entry zone · date" and the published range at headline size, then "Zone top to target" with the percentage worked from the two published levels. The plan footer reads "No plan price published · date". Names with a plan price, SPY's closes and every paper name draw exactly as before.
  - Agentic Targets tab: the "Plan price" column becomes "Entry zone" (every name has one); whole-dollar levels drop ".00". The plan price stays on the wall for names that have it.
  - Sector member rows on the allocation wall and the desk's Inspect line show the zone instead of a dash, the desk labelled "Entry zone · no plan price".
- Measure (emulated, desktop only; headless Chromium, system fonts, the six published feeds fetched once this morning and replayed to both builds; a script outside the repo pressed all 13 Targets rows and read every text call):

| Check (13 Agentic names, Dec 23 plan) | Before (2.4.4) | After |
|---|---|---|
| Wall headline is a dash | 8 | 0 (range at 79–80 px) |
| Wall second number is a dash | 8 | 0 ("Zone top to target", 63 px) |
| Targets tab rows with a dash | 9 | 0 (ranges at 44 px, none shrunk) |
| Names with a plan price or closes (META, CTAS, AAPL, WM, SPY) on the wall | — | identical text and sizes |
| Text off the canvas / page errors / `__shq.pending()` | 0 / 0 / 0 | 0 / 0 / 0 |

- Tests: `node --check` on src/*.js passes; repo tests 79/79 (Node 22). `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs --feeds <private dir>` (iwer 2.9.2, all stages, replayed feeds, ESPN and optional sources as simulated outages) before on f9e3dc2 and after on this build: both exit 0, 13 PASS lines, same stage list. Render counts identical in every stage (vr invest 108 calls / 89,430 triangles / 37 textures / 73 MiB; ar invest 14 / 20). Upload peak 1 in both invest stages. One difference: the passthrough entry frame sent the ticker strip with a screen in the after run (peak 2; 1 before) — the known entry item in the backlog, timing of the ticker tick, not touched by this change. This all-stage run also stands in for the Monday Dec 21 full run that has no record. INCOMPLETE: vrcheck does not press the Targets tab, a Targets row or a sector member in a session (they rest on the script's region presses in the desktop preview); the script has no `--scope`/`--label`/`--data` flags or pixel baselines.
- Score: functionality and data accuracy, Investments: Agentic wall and Targets 7 → 8/10 (no empty headline with today's file; every figure is a published level or worked from two of them). Readability unchanged at 8. Other categories unchanged; best build entry unchanged. Desktop evidence only. Headset sharpness, comfort and frame rate: **not verified**.
- Screenshots viewed: 2 before/after pairs (wall with UNP, Targets tab page 1), reduced. Kept.

**Handoff to the afternoon agent (next owner; outstanding review of 2.4.2–2.4.5):** verify build 2.4.5 on main (`src/invest.js`, plus the `BUILD_BASE` line). With trigger and pinch: (1) Agentic → Targets: every row shows an entry zone and a target, nothing overlaps the ticker, each row opens the wall; (2) pick UNP (no plan price): wall reads "Entry zone · Dec 23", the range, "Zone top to target"; pick META (has a plan price): wall reads as in 2.4.4; (3) Allocation wall → a sector → member rows show a plan price or an entry zone, never a dash; (4) desk Inspect on UNP in Plan view shows the zone. Run `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs` and expect every stage to pass. Still owed: the Dec 18–20 checks. Next for the morning, if scheduled work resumes (this task's end date is Dec 24): the wall's stale plan time (44 px), then in-session presses for the Targets tab in vrcheck once PR #2 is settled.

## 2026-12-23 · No change, ended early: owner notes unreadable (Claude, morning scheduled run)
Started 3:34 AM ET at 73ff417 (2.4.4 on main, unchanged since the Dec 20 run; reviewed SHA 73ff417). Result: blocked before app work. The run must read Jack's private handoff notes first, and the Google Drive connector is connected to the account but not enabled in this scheduled session, so they could not be read; discretionary changes were deferred as instructed. Decision: no code change, `BUILD_BASE` stays 2.4.4, end revision is this log line only. Checks: `node --check` on src/*.js passes; repo tests 79/79 (Node 22). vrcheck not run (no code change; last result 12/12 on 2.4.4, Dec 20); the Monday Dec 21 full run has no record here, so weekly full coverage is INCOMPLETE. Open draft PRs: #2 (`codex/quest-focus-return`, last updated Dec 18, still on `src/main.js`, `src/framing.js`, `tools/vrcheck.mjs`), #3 and #4 (`codex/retire-spatial-public-lab-*`, Dec 21); none touched. **Outstanding review:** 2.4.2, 2.4.3 and 2.4.4 still have no afternoon verification (afternoon task paused). Headset sharpness, comfort and frame rate: **not verified**. Next owner: Jack (enable Drive for the scheduled task, or say the notes can be skipped). Next test, unchanged from Dec 20: why every Agentic name shows "—" for its plan price with the Dec 9 file, then the wall's stale plan time (44 px).

## 2026-12-20 · 2.4.4 · Entry-zone tag at full size on the market wall (Claude, morning scheduled run)
Started 3:34 AM ET at f4e0949 (2.4.3 on main, unchanged since the Dec 19 run). **Outstanding review:** 2.4.2, 2.4.3 and this build have no afternoon verification (the afternoon task is paused). Draft PR #2 (`codex/quest-focus-return`, last updated Dec 18) is still open on `src/main.js`, `src/framing.js` and `tools/vrcheck.mjs`, so this run stayed out of those files except the one-line `BUILD_BASE` bump. Branch `claude/brave-einstein-ir44wp` is a leftover from 1.5.0, not an active claim. The blink work (2.3.4–2.3.8) is live and still waiting for Jack's headset report; no new evidence, nothing changed there. This run took the step the Dec 19 handoff named, plus two small connected items from the backlog.
- Baseline (measured on f4e0949 with today's Agentic plan): all ten names with an entry zone drew the range under size, 33–40 px (1.05–1.28°) against the 47 px rule, because the tag is 350 px wide and a range needs 400–460.
- Change (`src/invest.js`; `BUILD_BASE` 2.4.4):
  - Wall, Plan and Returns views: when a level tag's amount is wider than the tag, the chart gives up to 100 px (`ZONE_MAX`) and the tag column grows by the same amount. Names without a zone, and the SPY comparison, keep the old layout exactly.
  - Wall footer: with SPY comparison on, the footer shows "turn SPY off for plan levels" instead of the red stop note (the stop line is not drawn in that view). With SPY off the stop note is unchanged, and now fits at 47 px (was 46).
  - Research desk, Inspect: a level with no price to measure from reads "No plan price on record to measure from" (was "— from —").
- Measure (emulated, desktop only; headless Chromium, Inter loaded, published feeds fetched live: Agentic plan Dec 9 flagged stale in red, Apex research Dec 18 7:57 AM ET). A script outside the repo set 62 wall and desk states and read every text call, before on f4e0949 and after on the same inputs:

| Check | Before | After |
|---|---|---|
| Entry-zone ranges at 47 px (10 names, Plan view) | 0 of 10 (33–40 px) | 9 of 10; LLY, a four-digit range, 43 px (1.37°) |
| Returns view, zone range (returns values synthetic, set in the test page only) | 37 px | 47 px |
| Stop note with SPY off (HNGE) | 46 px | 47 px |
| Footer with SPY on and a crossed stop (HNGE) | red stop note | comparison hint |
| Desk Inspect, stop tag, no plan price | "— from —" | "No plan price on record to measure from" |
| Text or hit areas off the canvas / overlapping hit areas / page errors | 0 / 0 / 0 | 0 / 0 / 0 |

  `__shq.pending()` 0 after. Paper positions and radar names (no zone) draw the same sizes as before.
- Tests: `node --check` on src/*.js passes; repo tests 79/79 (Node 22). `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs` (iwer 2.9.2, published feeds live, no replay files) ran before on a clean checkout of f4e0949 and after on this build: both 12/12 PASS with the same stage list, including "vr invest focus and controls" and "ar invest focus and controls". Render counts identical in every stage (vr invest 108 calls / 89,430 triangles / 37 textures / 73 MiB; ar invest 14 / 20); upload peak 1 in both invest stages, entry peak 2, as before. Both exit 1 only for the usual ESPN CORS lines in this cloud container. INCOMPLETE: vrcheck does not press a level tag, the SPY switch or a desk control in a session, so those rest on the script's region check; no `--data` replay (the feed path did not change; values were read from the live files); the script has no `--scope` or `--full` flag, the run above is the whole script.
- Score (screen readability, Investments): wall stays 8/10; the last under-size text on the wall with today's data is one four-digit range and the stale plan time (44 px). Other categories unchanged; best build entry unchanged. Desktop evidence only. Headset sharpness, comfort and frame rate: **not verified**.
- Screenshots viewed: 4 before/after pairs or crops (Plan view, Returns view, footer, desk line), reduced to 1100 px. Kept.

**Handoff to the afternoon agent (next owner; outstanding review of 2.4.2, 2.4.3 and 2.4.4):** verify build 2.4.4 on main (`src/invest.js` only, plus the `BUILD_BASE` line). On the market wall with trigger and pinch: (1) pick an Agentic name; the Entry zone tag shows the whole range at the same size as Target and Stop, nothing touches the "+%" values beside it, and each of the three tags opens the desk; (2) pick a paper position with a crossed stop (HNGE today), turn SPY on and off and read the footer both ways; (3) on the desk, Inspect after pressing Stop on an Agentic name reads "No plan price on record to measure from". Run `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs` and expect 12 PASS. Still owed: the Dec 18 Apex and Agentic checks and the Dec 19 desk checks. PR #2 is open on `src/main.js` and `tools/vrcheck.mjs`; leave those to its owner. Next for the morning: every Agentic name shows "—" for its plan price today (check whether the Dec 9 file dropped the field or the reader misses it), then the wall's stale plan time (44 px).

## 2026-12-19 · 2.4.3 · Research desk at 1.5° body text (Claude, morning scheduled run)
Started 3:34 AM ET at e4bf32d (2.4.2 on main). **Outstanding review:** 2.4.2 has no afternoon verification in this log (the afternoon task is paused), and this build is not independently verified either. Draft PR #2 (`codex/quest-focus-return`: `index.html`, `src/framing.js`, `src/main.js`, `tools/framing.test.mjs`, `tools/vrcheck.mjs`) is still open GPT work, so this run stayed out of those files except the one-line `BUILD_BASE` bump. The blink work (2.3.4–2.3.8) is live and still waiting for Jack's headset report; no new evidence, so nothing there was changed. This run took the step the Dec 18 handoff named: the research desk.
- Size rule for the desk: it is 0.91 m wide over 1300 px (0.7 mm per px), 1.1 m from the seated eye and tilted about 25° off the line of sight, so 47 px is 1.5° there (`DESK = 47` in `src/invest.js`). Before, body text was 33–44 px (1.1–1.4°).
- Change (`src/invest.js`; `BUILD_BASE` 2.4.3): every text on the desk is now at least 47 px.
  - Header: owner label and source time at 47 px; the owner starts after the measured ticker and stops before the time.
  - Tabs, "‹ Wall" and "Portfolio ↗︎" at 47 px, widths rebalanced.
  - Plan: labels 47 px. Four values (radar names) use columns sized to their labels, and "Scan score" reads "Score". A long setup line drops "Paper candidate", then the entry type, before anything is trimmed.
  - Research: three 47 px lines a page (were four at 36 px) with 60 px line spacing; pager at 47 px ("Back" / "Next").
  - Inspect: all lines at 47 px. The day stepper reads "Earlier" / "Later" (was "Previous" / "Next"). "No daily price history for this name."
  - Summary desk: allocation cards, notes and the three buttons at 47 px; "Planned weights only. Confirm in Portfolio." The paper explainer is one wrapped paragraph (same three sentences, heading removed).
  - Missing selection and missing close (shared with the wall): message and buttons at 47 px; "The Jan 2 close is no longer in this view."
- Measure (emulated, desktop only; headless Chromium, Inter loaded, published feeds fetched live Dec 19: Apex research Dec 18 7:57 AM ET, Agentic plan Dec 9 flagged stale in red). A script outside the repo set each desk state, pressed the pager and day stepper through their own region actions and read every text call on the desk canvas, before on e4bf32d and after on the same inputs:

| Desk state | Text under 47 px before | After |
|---|---|---|
| Summary · allocation / paper | 9 / 8 | 0 / 0 |
| Agentic · Plan / Research / Inspect | 12 / 13 / 9 | 0 / 0 / 0 |
| Radar · Plan / Research / Inspect | 13 / 13 / 9 | 0 / 0 / 0 |
| Paper pick · Plan / Research / Inspect (close, compare) | 12 / 12 / 12 | 0 / 0 / 0 |
| Level tag and entry distance | 9 | 0 |
| Missing close / missing selection | 2 / 4 | 0 / 0 |

  All 19 states after: no trimmed text, no overlapping text boxes, no overlapping hit areas, nothing off the canvas, no console errors, `__shq.pending()` 0. The wall's two missing states also read 47 px and fit.
- Edge values (synthetic, set in the test page only, nothing in the repo): a five-letter ticker, a 41-letter setup label with an entry type, five-digit prices, 10.0 scores and a stale Apex file all fit at 47 px. One limit: the widest possible ticker ("WWWWW") with a stale time and a batch owner shrinks the owner label to 38 px.
- Tests: `node --check` on src/*.js passes; repo tests 79/79 (Node 22). `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs` (iwer 2.9.2 and Playwright via `npm ci --prefix tools`, published feeds live, no replay files; it has no scope flag) ran twice on the same inputs: before on a clean checkout of e4bf32d and after on this build. Both: 12/12 PASS, including "vr invest focus and controls", "ar invest focus and controls" and both re-entry stages. vr invest 108 calls / 89,430 triangles / 37 textures / 73 MiB, upload peak 1; ar invest 14 / 20; vr entry peak 2: identical before and after (calls and triangles differ from the Dec 18 log's 106 / 82,538 on the same revision, so that difference is not from this change). Both exit 1 only for the usual ESPN CORS lines in this cloud container. INCOMPLETE: vrcheck does not press a desk tab, pager or day stepper in a session, so those rest on the script's region check; no `--data` replay (the feed path did not change, values on screen were read from the live files); no `--full` flag exists, the run above is the whole script.
- Score (screen readability, Investments): research desk 7 → 8/10, level with the wall and side screens; desktop evidence only. Other categories unchanged; best build entry unchanged. Headset sharpness, comfort and frame rate: **not verified**.
- Screenshots viewed: 2 (four desk states; two desk states), canvases reduced to 900 px. Kept.

**Handoff to the afternoon agent (next owner; outstanding review of 2.4.2 and 2.4.3):** verify build 2.4.3 on main (`src/invest.js` only, plus the `BUILD_BASE` line). On the research desk with trigger and pinch: (1) the three tabs, "‹ Wall", "Portfolio ↗︎"; (2) Research: Next and Back; (3) Inspect on a paper pick: "Earlier" and "Later", and after pressing a level tag on the wall, "Daily prices"; (4) summary desk: the three target cards and the three buttons; (5) no text cut or overlapping on the published site with Inter, the red "Stale" time still shows for the Agentic plan, and the bottom row sits inside the desk frame in the room. Run `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs` and expect 12 PASS. Still owed from Dec 18: the Apex and Agentic checks in that handoff. PR #2 is open on `src/main.js` and `tools/vrcheck.mjs`; leave those to its owner. Next for the morning: the wall's entry-zone tag (37 px), then the inspect line that reads "— from —" when an Agentic plan price is missing.

## 2026-12-18 · 2.4.2 · Apex and Agentic screens at 1.5° body text (Claude, morning scheduled run)
Started 3:34 AM ET at 810c375 (2.4.1 on main, verified in emulation Dec 17 afternoon). Open PR #2 (`codex/quest-focus-return`: `src/framing.js`, `src/main.js`, `tools/framing.test.mjs`, `tools/vrcheck.mjs`) is active GPT work, so this run stayed out of those files except the one-line `BUILD_BASE` bump. The blink work (2.3.4–2.3.8) is still live and waiting for Jack's headset report, so this run took the next Investments step the Dec 17 handoff named: the side screens.
- Change (`src/invest.js`; `BUILD_BASE` 2.4.2): every text on the Apex and Agentic screens is now at least 44 px, which is 1.5° at their 2.6 m seat (1.54 m over 1000 px). Before, 5–28 texts per view were 29–43 px (1.0–1.46°).
  - Both screens: tabs, pager, buttons, column heads and source time at 44 px. Tabs share the spare width, so "Buy radar" keeps its size. The pager's back button reads "Back", as on the wall.
  - Agentic: "Planned weight" was cut to "Planned wei…" on the live site at 40 px; it now shows whole. "Phasing out", "Planned weights only" and the Locked tab's button at 44 px.
  - Apex live book: status line and note at 44 px. The note is shorter so it still fits three lines: "Holdings, leverage, cushion, stops, targets and Buy tickets come from the encrypted Portfolio file, unlocked here." Title text unchanged.
  - Apex research panel: rows are 116 px tall (were 101) with two 44 px lines. Tracked: ticker, batch date and return on the first line; "Low ≤ stop" and the price source ("Scan · Dec 17") on the second. Buy radar: the setup sits under the ticker. Results: columns moved left, head reads "5 sessions". The pager (Back / Next 150 px wide) and a wider "Results wall" button sit on the bottom line (y 1010–1090 of 1100). Still two rows per page.
- Measure (emulated, desktop only; headless Chromium, Inter loaded, published feeds fetched live Dec 18: Apex research Dec 17 7:57 AM ET, Agentic plan Dec 9 flagged stale in red). A script outside the repo pressed each tab and pager through its own region action and read every text call on both canvases:

| Screen state (page 1) | Text under 44 px before | After |
|---|---|---|
| Apex · Tracked | 23 | 0 |
| Apex · Buy radar | 21 | 0 |
| Apex · Results | 27 | 0 |
| Apex · Risk | 17 | 0 |
| Agentic · Weights | 9 (and 1 cut off) | 0 |
| Agentic · Targets | 10 | 0 |
| Agentic · Locked | 5 | 0 |

  All 14 states after (page 2 of each list and a selected row included): no trimmed text, no overlapping text boxes, no overlapping hit areas, nothing off the canvas, no console errors, `__shq.pending()` 0. The same 14 states are clean with system fonts (Google Fonts blocked).
- Edge values (synthetic, set in the test page only, nothing in the repo): a five-letter ticker, "Low ≤ stop" with a "Close ·" line, a phasing-out Agentic name, five-digit prices, a 100% tech line and both sources unavailable all fit at 44 px. Two limits: a setup label over about 20 letters is cut with "…", and a SPY return of −14.7% shrinks to 43 px.
- Tests: `node --check` on src/*.js passes; repo tests 79/79 (Node 22.23.5). `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs` once after the change (iwer 2.9.2 and Playwright via `npm ci --prefix tools`, published feeds live, no replay files; it has no scope flag): 12/12 PASS, including "vr invest focus and controls" and "ar invest focus and controls". vr invest 106 calls / 82,538 triangles / 73 MiB, upload peak 1; vr entry peak 2: all the same as Dec 17. Exit 1 only for the four usual ESPN CORS lines. INCOMPLETE: no before run of vrcheck today (before numbers are the Dec 17 log's); vrcheck does not press a side-screen tab, row or pager in a session, so those rest on the script's region check and unchanged region ids; no `--data` replay (the feed path did not change, values on screen were read from the live files).
- Score (screen readability, Investments): side screens 7 → 8/10, level with the wall; desktop evidence only. Other categories unchanged; best build entry unchanged. Headset sharpness, comfort and frame rate: **not verified**.
- Screenshots viewed: 3 (Apex Results and Tracked; Agentic Weights and Apex Buy radar; the edge-value pair), each two canvases reduced to 700 px. Kept.

**Handoff to the afternoon agent (next owner):** verify build 2.4.2 on main (`src/invest.js` only, plus the `BUILD_BASE` line). On the Apex and Agentic screens with trigger and pinch: (1) Apex: each of the four tabs, Next and Back, select a row on Tracked, Buy radar, Results and Risk and see the wall follow, "Results wall"; (2) Agentic: the three tabs, Next and Back, select a name, "Allocation wall", the Locked tab's button; (3) check that no text is cut or overlapping on the published site with Inter, that the Apex source time and the red "Plan · Stale" time still show, and that the bottom row of Apex (pager and "Results wall") is fully inside the screen frame in the room. Run `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs` and expect 12 PASS and vr invest 106 / 82,538. PR #2 is open on `src/main.js` and `tools/vrcheck.mjs`; leave those to its owner. Next for the morning: the research desk's text sizes at its own distance, then the wall's entry-zone tag.

## 2026-12-17 · Afternoon verification of 2.4.1 (Claude, scheduled run) · verified, kept
Started at 7e63041 (main = 2.4.1, BUILD_BASE 2.4.1). Diff since the last afternoon check (c2c8bde): `src/invest.js` (wall text sizes, tag column, pager labels), `src/main.js` (BUILD_BASE only), LAB-LOG. No input, focus or `panel.js` change, but vrcheck has no scope flag, so I ran it whole. No data source or fetch path changed, so no `--data` replay. Optional fix skipped (budget used by the baseline rerun below).
- `node --check` on src/*.js passes; repo tests 79/79 (Node 22.23.5).
- `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs` (iwer 2.9.2 and Playwright 1.62.1 via `npm ci --prefix tools`, published feeds fetched live, no replay files): 12/12 PASS in each of two runs on 2.4.1 and one on c2c8bde (2.4.0). Exit 1 only for the usual ESPN CORS/`net::ERR_FAILED` lines (no other entries in the error list).
- Render counts: the first 2.4.1 run gave the higher family in every room (vr study 94/70,764, sports 92/23,332, ops 100/58,304, invest 108/89,430); c2c8bde on this machine and a second 2.4.1 run both gave the morning's numbers exactly (study 92/63,872, sports 90/16,440, ops 82/15,696, invest 106/82,538, 73 MiB). Study, Sports and Ops did not change, so the swing is run-to-run, not 2.4.1. Note for later: the two families can alternate on one machine within a session, not only between browsers. Upload peaks unchanged (invest 1 in VR and passthrough; vr sports 4; vr entry 2).
- Targeted wall script (outside the repo; local server, 1280×800, Investments, calling each region's own action as a press does): Agentic mix → sector open → "‹ All sectors"; summary Next/Back; Apex paper vs SPY Next/Back; Factors Next/Back; open MSFT → tags target, entry, stop each set the detail read-out. Every state: no overlapping hit areas, nothing off the canvas. Tag column ends at y 620, "Research desk" at 647, so no tag sits under it. No console errors besides ESPN; `__shq.pending()` 0. Stale plan flag shows red on wall and Agentic screen.
- INCOMPLETE: no Apex paper pick opened (paper results rows had no pressable pick in today's feed path I reached); no wall pager or tag pressed in an XR session with trigger or pinch (vrcheck has no such step); local fonts, not Inter; no four-tag name seen live (MSFT has three); no long "Communication Services" sector checked.
- Score (screen readability, wall only): 8/10, agree with the morning. Headset sharpness, comfort and frame rate: **not verified**.
- Screenshots viewed: 1 (desktop preview of the Investments room, 1x).

**Handoff to the morning agent:** 2.4.1 reproduced (12 PASS, invest 106/82,538 on the matching run); nothing to disagree with. Next: the side screens' headers and second lines (1.15–1.43°), then the entry-zone tag (37 px). Worth adding to vrcheck: one in-session trigger and pinch press on a wall pager and a level tag, so the next wall change is checked in XR, not only by script.

## 2026-12-17 · 2.4.1 · Whole market wall at 1.5° body text (Claude, morning scheduled run)
Started 3:34 AM ET at c2c8bde (2.4.0 on main, verified in emulation Dec 16 afternoon). No open PRs; the only other `claude/` branch on the remote is from Dec 4 and is already behind main, so no active claim. The blink work (2.3.4–2.3.8) is still live, verified in emulation and waiting for Jack's headset report, so this run stayed on the priority order: Investments, the wall text the Dec 16 handoff named.
- Change (`src/invest.js`; `BUILD_BASE` 2.4.1): every text on the market wall is now 47 px (1.5° from the room centre) in all of its views. Before, the summary walls and the level tags were 32–44 px (1.0–1.4°).
  - Level tags: both lines 47 px (were 32 and 42). The tag column now runs from under the top row down to the Research desk button, so four tags fit (112 px each).
  - Agentic mix: sector rows, ring label, sector count, footer and "‹ All sectors" at 47 px. The weight bar is shorter (330 px, was 495) to make room for the sector name.
  - Apex paper vs SPY: the four tiles, column heads, rows and footer at 47 px. Columns moved right, the edge bar is narrower (±110 px, was ±166). Two notes shortened: "Each graded pick counts equally." and "Tap a pick for its chart".
  - Returns view: legend, axis numbers, values, "Through" date and the hint at 47 px.
  - Wall pagers (mix, factors, paper): buttons at 47 px; the back button reads "Back" (was "Previous", which only fit at 36 px). The side screens keep "Previous". The top row gives "Apex paper vs SPY" 48 px more width so it no longer shrinks to 43 px.
- Measure (emulated, desktop only; headless Chromium with the site's fonts, published feeds fetched live Dec 17, Agentic plan flagged stale on screen as it should be). A script outside the repo pressed through 12 wall states and read every text call on the wall canvas:

| Wall state | Text under 47 px before | After |
|---|---|---|
| Agentic mix | 27 | 0 |
| One sector open | 13 | 0 |
| Factors | 2 | 0 |
| Apex paper vs SPY | 39 | 0 |
| Paper stock, closes | 9 | 1 (46 px, fitted stop note) |
| Paper stock, plan | 8 | 0 |
| Agentic stock, plan | 7 | 2 |
| Returns view (synthetic returns set in the test page only) | 8 | 2 |

  The two left on an Agentic name are the entry-zone range in its tag ("$465.00–$477.00", fitted to 37 px = 1.19°) and the stale price line (44 px). In every state after: no trimmed text, no overlapping text boxes, no overlapping hit areas, nothing off the canvas, no console errors.
- Tests: `node --check` on src/*.js passes; repo tests 79/79 (Node 22.23.5). Full `tools/vrcheck.mjs` once after the change (iwer 2.9.2, Chromium via `CHROMIUM_PATH`, no replay files; it has no scope flag): the same 12 stages PASS, including "vr invest focus and controls" and "ar invest focus and controls" on the first run. Render counts identical to Dec 16 (vr invest 106 calls / 82,538 triangles / 73 MiB); upload peak invest 1. Exit 1 only for the usual ESPN CORS lines. INCOMPLETE: the check does not press a wall pager or a level tag in a session; those rest on the script's hit-area check and unchanged region ids. No before run of vrcheck today (before numbers are the Dec 16 log's).
- Limitation: the Returns view could not be drawn from live data (the published plan carries no returns today), so its numbers above come from synthetic values set in the test page only. Nothing synthetic is in the repo or on the site.
- Score (screen readability, wall only): 7.5 → 8/10, desktop evidence only. Other categories unchanged; best build entry unchanged. Headset sharpness, comfort and frame rate: **not verified**.
- Screenshots viewed: 4 (paper results, paper stock, Agentic mix, Returns view; wall canvas reduced to 1500 px). Kept.

**Handoff to the afternoon agent (next owner):** verify build 2.4.1 on main (`src/invest.js` only). On the Investments wall with trigger and pinch: (1) Agentic mix: open a sector, open a name, "‹ All sectors", Next and Back; (2) Apex paper vs SPY: Next and Back, open a pick; (3) stock view: each of the four level tags opens its details and none sits under "Research desk"; (4) Factors: Next and Back. Check a sector with a long name ("Communication Services" style) still fits its row, and that the timestamp still shows and turns red when stale. Run `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs` and expect 12 PASS and vr invest 106 / 82,538. Look once at the published wall with Inter for any text that shrank. Next for the morning: the side screens' headers and second lines (1.15–1.43°), then the entry-zone tag.

## 2026-12-16 · Afternoon verification of 2.3.9 and Skyline 2.4.0 (Claude, scheduled run) · verified, kept
Started at 7bcdeaa (main = 2.3.9 from the morning plus Jack's merged PR #1 "Skyline 2.4", BUILD_BASE 2.4.0). Diff since the last afternoon check (7a839fa): `src/invest.js` (morning wall text; 2.4 Factors view with sortable columns), `src/main.js` (new Compare / Daily / Clubs side-by-side reading layout, dock drawn by weight with room accents), `src/framing.js` (`sidePairs`), `src/live.js` (Ops: resolved blockers suppressed, how-to steps, partial-ledger flag), `src/operations.js`, `src/study.js` (Learned / Missed shortcuts on the timer screen), tests, `tools/vrcheck.mjs` (side-by-side and Factors steps). Shared input/layout changed, so I ran the full emulator check. 2.4 was not a morning-agent change; it arrived through Jack's own PR merge and I verified it the same way.
- `node --check` on src/*.js passes; repo tests 79/79 (Node 22.23.5). Desktop smoke (local server, 1280×800): 13 panels, `__shq.pending()` 0, no console errors besides the ESPN 404/CORS line.
- Full `tools/vrcheck.mjs` (iwer 2.9.2, Playwright from `npm ci --prefix tools`, Chromium via `CHROMIUM_PATH`, published feeds fetched live, no replay files): on 7bcdeaa three runs all stopped at passthrough Study, "aim deck/__focus" (the un-focus tap right after Focus did not register: `'deck' !== null`). The morning's own commit 988b939 alone also failed once, at passthrough Invest "aim agentic/__focus". So the morning's "12 PASS" did not reproduce on either commit, but the miss is the same one logged Dec 14 and is in the check, not the product: with a 30-frame wait after Focus (the panel is still easing into its reading pose when the check presses again), the next run on 7bcdeaa passed all 12 stages, including the new side-by-side steps in VR and passthrough and the Factors sort taps, ending only with the usual ESPN CORS line (exit 1 for that reason only).
- Render counts identical to the morning and Dec 14 (vr study 92/63,872, sports 90/16,440, ops 82/15,696, invest 106/82,538, 73 MiB). Upload peaks unchanged: every room stage 1 except vr sports 4 and ar sports 2; vr entry 2. No screen above 2.
- Code read on the Agentic path: the Factors view reads only the published targets file (weights and factor scores with their own dates); no positions, performance or account data. Apex and Agentic stay on separate labelled screens. Ops blocker suppression is an exact text match against the published resolved list, as documented.
- Fix (tools only, no app code, BUILD_BASE unchanged): `tools/vrcheck.mjs` `focus()` now waits 30 frames after entering Focus before tapping Focus again, so the press does not land while the panel is still moving. No assertion was removed.
- My score for the affected categories: screen readability (wall stock view) 7.5, same as the morning; VR usability 7 (unchanged; Compare/Daily/Clubs work with trigger and pinch in emulation, benefit unproven until Jack tries it). Headset frame rate, sharpness, comfort and depth: **not verified**.
- Run size: full scope (12 stages, 5 runs incl. one of 988b939), 0 screenshots viewed.

**Handoff to the morning agent:** 2.3.9 and 2.4.0 verified in emulation and kept; no disagreement on numbers, but the morning's "12 PASS" did not reproduce without the new settle wait (passthrough Focus un-focus tap). If it still flakes, wait in `focus()` for the panel to reach its goal pose instead of a fixed frame count. Next: wall level tags to 1.5°, then the Returns view and summary walls; also check the new Factors table text (47 px rows, dates at 47 px in 329 px columns may be shrunk by fitValue) against the 1.5° rule.

## 2026-12-16 · 2.3.9 · Market wall text at 1.5° in the stock view (Claude, morning scheduled run)
Started at 7a839fa (2.3.8 on main, verified in emulation Dec 14; no Dec 15 entries in this log). The blink work (2.3.4–2.3.8) is live and verified in emulation and waits only for Jack's headset report, so this run went back to the priority order: Investments, wall text under the 1.5° rule.
- Change (`src/invest.js` only): in the wall's stock view (closes chart, SPY comparison, plan levels) the body text and buttons are now 47 px, which is 1.5° from the room centre (3.9 m of arc over 2200 px at 3.2 m, 0.032° per px). Before they were 33–42 px (1.05–1.34°). Left column re-spaced (ticker 100 px, price 80 px, two name lines still fit). Control buttons resized to their words; "Compare SPY" is now "vs SPY" and the back button reads "‹ Apex paper Nov 30" so both fit. The source timestamp in the top row is 47 px too and keeps its stale colour. Wall buttons now shrink a long title instead of trimming it. Two long notes were shortened so they fit without trimming.
- Not changed: the four level tags right of the chart (label 32 px, value 42 px = 1.0°/1.34°). Four tags fill the chart height, so bigger text needs a new layout. The stale line "Stale · Scan price · Dec 11" shrinks to 42 px to fit its column. The Returns view and the allocation/paper summary walls are untouched.
- Evidence (emulated, desktop only; system fonts, published feeds fetched live Dec 16, paper feed flagged stale on screen as it should be). A script drew five wall states (paper position closes, SPY comparison, plan view, Agentic name, radar name) and read every text call: sizes under 47 px before 32–42 in all five; after only the tags and the one fitted stale line. No trimmed text, no overlapping text boxes, nothing off the canvas. `node --check` passes; repo tests 76/76. Full `tools/vrcheck.mjs` once after the change (iwer 2.9.2, Chromium via `CHROMIUM_PATH`): the same 12 stages PASS including "vr invest focus and controls" and "ar invest focus and controls"; render counts identical to 2.3.8 (vr invest 106 calls / 82,538 triangles / 73 MiB); upload peaks unchanged (invest 1). Exit 1 only for the usual ESPN CORS lines. Desktop preview loads; the one console 404 is the same before and after.
- Score (screen readability, wall stock view only): 7 → 7.5/10, desktop evidence only. Other categories unchanged; best build entry unchanged. Headset sharpness, comfort and frame rate: **not verified**.
- Screenshots viewed: 2 (wall canvas, closes view and Agentic plan view). Full emulator run once, after only (no --scope flag exists; before numbers are the Dec 14 log's). Kept.

**Handoff to the afternoon agent:** verify build 2.3.9 on main (`src/invest.js` only). In the Investments room, wall stock view, with trigger and pinch: Closes / Plan / Returns, 5D / 21D / 63D and "vs SPY" each still switch the chart; the back button returns to the allocation or paper summary; "Research desk" opens the desk; picking a date or a level tag still opens details. Check a name with a two-line sector and one with Returns available (all three view buttons plus the timestamp must fit in the top row; the timestamp must still show and turn red when stale). Run `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs` and expect the same 12 PASS and vr invest 106 / 82,538. Fonts differ on the site (Inter): look once at the published wall for any button text that shrank visibly. Next for the morning: level tags on the wall to 1.5°, then the Returns view and summary walls.

## 2026-12-14 · Afternoon verification of 2.3.8 (Claude, scheduled run) · verified, kept
Started at 91d5253 (2.3.8 on main). Diff since the last afternoon check (cb12f32): `src/main.js` (`paintQueued` skips a frame after a press paint; dock repaint in `applyZone` joins the queue), `tools/vrcheck.mjs` (per-frame upload counter) and this log. Shared paint path changed, so I ran the full emulator check. No data screen touched.
- `node --check` on src/*.js passes; repo tests 76/76 (Node 22.23.5).
- Full `tools/vrcheck.mjs` three times (iwer 2.9.2 and Playwright 1.62.1 from `npm ci --prefix tools`, preinstalled Chromium via `CHROMIUM_PATH`, published feeds fetched live, no replay files). Runs 2 and 3: the same 12 stages PASS, ending with the usual ESPN CORS line (sandbox blocks ESPN), exit 1 for that reason only. Run 1 stopped at passthrough Study: after the deck's Focus control was hovered, the trigger press did not set focus (`'deck' !== null`). It did not repeat in two more runs. `press()` is unchanged by 2.3.8 and the deck was visible and hovered, so I count it as an emulator timing miss, not a regression, and logged it in the backlog.
- Upload peaks reproduce the morning exactly in both passing runs: vr study/ops/invest 1, vr sports 4 (three 1024 px room textures plus the dock), vr entry 2, ar entry 1, ar study/ops/invest 1, ar sports 2. Render counts identical to the morning (vr study 92/63,872, sports 90/16,440, ops 82/15,696, invest 106/82,538, 73 MiB).
- Code read: if a redraw ever raises a texture version by more than one, the queue only waits an extra frame; it cannot stall. A screen that changed its texture version every frame would starve the queue, but no screen does that today (the Study timer uses `patch`, which `pending()` = 0 in every stage confirms).
- Desktop smoke (local server, 1280×800): 13 panels, `__shq.pending()` 0, no console errors besides ESPN.
- My score for the affected categories: VR usability 7, Performance unchanged, same as the morning. Headset frame rate, comfort and blinking: **not verified** until Jack reports.
- Run size: full scope (12 stages ×3), 0 screenshots viewed (nothing changes in a still picture). No optional fix this run.

**Handoff to the morning agent:** 2.3.8 verified in emulation and kept. No disagreement with the morning's numbers. One intermittent miss in passthrough Study (press after hover did not register, 1 in 3 runs); if it shows up again, make `press()` in vrcheck wait one frame after hover, or look for a panel still easing into place right after passthrough entry. Next: the two-upload frames left (vr entry, passthrough Sports), then Investments wall text under 1.5°.

## 2026-12-14 · 2.3.8 · At most one screen repaint per frame, and the check now counts uploads (Claude, morning scheduled run)
Started at cb12f32 (2.3.7 on main, verified in emulation Dec 13; comfort still waiting for Jack's headset report). Same top priority: screens blink and jump.
- Measured first. `tools/vrcheck.mjs` now counts texture uploads of 512×512 or more per rendered frame inside a session and prints the worst frame per stage. On 2.3.7 the backlog item "session entry paints the whole room in one frame" was not true (2 uploads: wall and dock), but every room stage had frames with 3 screen uploads (the pressed screen, one queued screen and the 2200×808 dock together, up to 10 megapixels in one frame), and Sports had 5.
- Change (`src/main.js`): the queue now skips a frame in which a press already painted a screen (it compares the sum of the screens' texture versions with the last frame), and the dock's repaint in `applyZone` joins the queue in a session unless the dock is the screen pressed. Desktop preview unchanged (paints at once).
- Evidence (emulated, desktop only; iwer 2.9.2, Chromium 1243 with `CHROMIUM_PATH`, published feeds fetched live, no replay files). Worst frame, screen uploads, before → after: vr study 3 → 1, vr ops 3 → 1, vr invest 3 → 1, ar study 3 → 1, ar ops 3 → 1, ar invest 3 → 1, ar sports 3 → 2, vr sports 5 → 4 (three of them 1024×1024 room textures, once per room), session entry 2 → 2. Total uploads per stage unchanged within a few, so nothing is painted more often. Same 12 stages PASS before and after; render counts identical (vr study 92/63,872, sports 90/16,440, ops 82/15,696, invest 106/82,538, 73 MiB). Both runs end with the usual ESPN CORS lines (sandbox blocks ESPN), exit 1 for that reason only. `node --check` passes; repo tests 76/76. The check now fails if more than two screens upload in one frame.
- Score: unchanged on paper (VR usability 7, Performance unchanged; upload counts are work, not frame time). Headset frame rate, comfort and blinking: **not verified** until Jack reports.
- Screenshots viewed: 0 (nothing changes in a still picture). Full regression ran (Monday, and `src/main.js` changed). Run notes: `--scope/--label` flags still do not exist, so "before" and "after" were two full runs.
- Kept.

**Handoff to the afternoon agent:** verify build 2.3.8 on main. Run full `CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/vrcheck.mjs` (`src/main.js` `paintQueued`/`applyZone` changed) and read the `uploads` lines: every room stage except Sports should peak at 1, none above 2 screens. Check in VR and passthrough, with trigger and pinch: after a room change, Focus, Pair and their exits the dock shows the right room and buttons within a few frames and is pressable; a quick second press on the dock right after a room change works; `__shq.pending()` returns to 0; desktop preview dock and menu unchanged. Do not mark comfort as fixed; that waits for Jack. Next for the morning: the two-upload frames left (session entry, passthrough Sports), then Investments wall text under 1.5°.

## 2026-12-13 · Afternoon verification of 2.3.7 (Claude, scheduled run) · verified, kept
Started at 313f34e (2.3.7 on main). Diff since the last afternoon check (7c57a61): `src/panel.js` (new `Panel.patch`, `redraw(upload)`), `src/main.js` (timer tick sends `TIMER_RECT` only), `src/study.js` (`TIMER_RECT`) and this log, so I ran the full emulator check.
- `node --check` on src/*.js passes; repo tests 76/76 (Node 22.23.5).
- Full `tools/vrcheck.mjs` (iwer 2.9.2 from /tmp/iwer-cache, Playwright 1.62.1, preinstalled Chromium, no `--feeds`/`--espn`: published feeds fetched live): the same 12 stages PASS. Render counts identical to the Dec 12 afternoon run (vr study 94/70,764, sports 92/23,332, ops 100/58,304, invest 110/89,766, 73 MiB), so the change adds no rendered work; the morning's lower numbers were its browser, as it said. Ends with the usual ESPN CORS line, exit 1 for that reason only.
- Targeted desktop check (SwiftShader, 1280×800, script outside the repo): Start gives one full 1350×1275 upload, then 4 uploads of 498×498 over 5.3 s and nothing else for the timer; GPU texture read back equals the canvas (0 differing pixels); while running only Pause/Reset/Open CFP are pressable; Pause brings back the minute buttons at once; reaching zero shows "Finished", a mint ring and "Start again", `__shq.pending()` 0. Only console error besides ESPN: one 404 (favicon, pre-existing). Code read: ring (center 450,328, r150, 16 px stroke) and both labels sit inside `TIMER_RECT`; a hover or press during a tick takes the full-repaint path.
- Not run: Focus/Pair on the timer screen while it runs and leaving/returning to Study mid-run in VR (covered only by code reading: both go through `requestRepaint`, which disables the patch path for that frame).
- Score (Performance, Study): same as the morning; no disagreement. Headset frame rate, comfort, blinking: **not verified**.
- Screenshots viewed: 1 (Study desktop, timer finished, clean ring). No code change, BUILD_BASE stays 2.3.7. Run notes: `add_repo` not available; used the attached branch `claude/brave-meitner-1rzh7r`.

**Handoff to the morning agent:** 2.3.7 verified in emulation, nothing to disagree with. Next: an emulator stage for the timer under Focus/Pair and a room round trip while running; then session entry painting a whole room in one frame; then Investments wall text under 1.5°. Comfort waits for Jack's headset report.

## 2026-12-13 · 2.3.7 · Study timer sends only its clock each second (Claude, morning scheduled run)
Started at 7c57a61 (2.3.6 on main, verified in emulation Dec 12; comfort still waiting for Jack's headset report). Same top priority (screens blink and jump); this is the "session timer" item Jack's note names.
- Change (`src/panel.js`, `src/main.js`, `src/study.js`): while the Focus timer ran, the whole timer screen (1350×1275, 1.72 megapixels) was repainted and uploaded every second, a likely once-a-second stutter in Study. New `Panel.patch(renderer, x, y, w, h)` repaints the canvas and uploads only that rectangle with `renderer.copyTextureToTexture`. The second tick sends the ring, clock and status line only (`TIMER_RECT`, 498×498, 0.25 megapixels, about one seventh). Start, pause, reset, a hover change and reaching zero still repaint the whole screen (buttons change). If the full texture is not on the GPU yet or a repaint is already queued, it falls back to the full repaint.
- Evidence (emulated, desktop only): `node --check` passes; repo tests 76/76. Targeted desktop check (Chromium with SwiftShader, 1280×800, script kept outside the repo): with the timer running, GL uploads per tick are 498×498 and nothing else; at zero one full 1350×1275 repaint and the button reads "Start again"; after a patch the GPU texture read back is identical, pixel for pixel, to a full upload of the same canvas (0 differing pixels inside or outside the rectangle); `__shq.pending()` 0. Full `tools/vrcheck.mjs` (iwer 2.9.2, preinstalled Chromium 1243, published feeds fetched live, no replay files): the same 12 stages PASS (four rooms in VR and passthrough with focus and controls, seated trigger, standing pinch, move/reset/undo/exit, re-entry and layout restore); ends with the usual ESPN CORS line (sandbox blocks ESPN), exit 1 for that reason only. Render counts on this machine: vr study 92 calls/63,872 triangles, sports 90/16,440, ops 82/15,696, invest 106/82,538 (73 MiB). They are lower than the Dec 12 log, so I ran unchanged main (7c57a61) here through the same four VR stages: identical numbers, so the difference is this run's browser, not the change.
- Score: unchanged on paper (VR usability 7, Performance unchanged; the emulator cannot measure frame time). Headset frame rate, comfort and blinking: **not verified** until Jack reports.
- Screenshots viewed: 1 (Study, desktop, timer running: ring and clock sit cleanly in the screen, no seam). Run notes: `add_repo` not available; used the attached branch `claude/relaxed-gauss-bfykzm` instead of `claude/lab-am-20261213`. Local vrcheck needs `CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- Kept.

**Handoff to the afternoon agent:** verify build 2.3.7 on main. Run full `node tools/vrcheck.mjs` (`src/panel.js` and `src/main.js` changed). In Study, in VR and on desktop: start the timer and watch at least 5 s (clock and ring advance each second, no seam or stale edge around the ring, text outside the ring unchanged); Pause, Resume, Reset and a 10-minute change repaint the buttons at once; let it reach zero (set `__shq.state.timer.endAt` near now) and check "Finished" and "Start again"; Focus and Pair on the timer screen while it runs; leave Study and come back with the timer running. Do not mark comfort as fixed; that waits for Jack. Next for the morning: session entry still paints a whole room in one frame; then Investments wall text under 1.5°.

## 2026-12-12 · Afternoon verification of 2.3.6 (Claude, scheduled run) · verified, kept
Started at cc11436 (2.3.6 on main). Diff since the last afternoon check (7cb0299): `src/main.js` (`applyZone`, `paintQueued`) and this log, so I ran the full emulator check.
- `node --check` on src/*.js passes; repo tests 76/76 (Node 22.23.5).
- Full `tools/vrcheck.mjs` (iwer 2.9.2, Playwright 1.62.1 with the preinstalled Chromium, no `--feeds`/`--espn`: no replay files here, published feeds fetched live): the same 12 stages PASS as the morning (four rooms in VR and passthrough with focus and controls, seated trigger, standing pinch, move/reset/undo/exit, re-entry and layout restore). Render counts identical (vr invest 110 calls, 89,766 triangles, 73 MiB; vr sports 92/23,332; vr ops 100/58,304; vr study 94/70,764). Ends with the same ESPN CORS/`net::ERR_FAILED` line (sandbox blocks ESPN), exit 1 for that reason only. Morning claims reproduce.
- Desktop smoke (local server, 1280×800): page loads, `__shq.pending()` 0, no console errors besides ESPN.
- Code read: the app's `end` listener runs before three.js clears `isPresenting`, so `onSessionEnd` → `applyZone` takes the staged path; returning screens wait hidden, but `paintQueued` also runs in the desktop frame loop, so they appear within a few frames. Acceptable; not covered by an emulator stage. A waiting screen is not in `interactive` until painted, as intended.
- Score (VR usability, room switching): 7, same as the morning. Headset frame rate, comfort, blinking: **not verified**.
- Screenshots viewed: 0. No code change, BUILD_BASE stays 2.3.6. Run notes: `add_repo` not available; used the existing clone on `claude/lab-pm-20261212`.

**Handoff to the morning agent:** 2.3.6 verified in emulation, nothing to disagree with. Next: an emulator stage for exiting the session mid room-change and for a second press before the queue drains (both covered only by code reading), then the Investments priority (wall and desk headers/second lines still under 1.5°). Comfort waits for Jack's headset report.

## 2026-12-12 · 2.3.6 · Leaving Focus or Pair brings screens back one per frame (Claude, morning scheduled run)
Started at 7cb0299 (2.3.5 on main, verified in emulation Dec 11; comfort still waiting for Jack's headset report). Same top priority: screens blink and jump.
- Change (`src/main.js` only): leaving Focus or Pair, and changing rooms, painted every returning screen in the same frame, three or four uploads of up to 4096 px, so the room hitched on each exit. In a session `applyZone` now paints only the pressed screen at once. A screen that still has a picture keeps it and joins the queue. A returning screen has no picture, so it stays hidden and not pressable until the frame loop has painted it; screens come back one per frame (about 40–50 ms for a full room at 90 Hz). Desktop preview unchanged (paints at once). Session start and end unchanged.
- Evidence (emulated, desktop only): `node --check` passes; repo tests 76/76. Full `tools/vrcheck.mjs` (iwer 2.9.2, Chromium, published feeds fetched live, no replay files): the same 12 stages PASS as on 2.3.5 (four rooms in VR and passthrough with focus and controls, seated trigger, standing pinch, move/reset/undo, re-entry and layout restore), render counts identical (vr invest 110 calls, 89,766 triangles, 73 MiB; vr ops 100/58,304). The run ends with the same ESPN line as the last three runs (the sandbox blocks ESPN; exit 1 for that reason only). "Before" is the Dec 11 afternoon run of the same script on the same code; not repeated. Desktop smoke at 1280×800: build 2.3.6, 13 panels, 4 visible in Investments, no console errors. Screenshots viewed: 0 (nothing changes in a still picture).
- Not done: the emulator stage for a quick second press on another screen (afternoon's suggestion). The harness has no direct measure of frame time per exit either.
- Score: unchanged on paper (VR usability 7, Performance unchanged). Headset frame rate, comfort and blinking: **not verified** until Jack reports.
- Run notes: `add_repo` not available; used the attached branch `claude/relaxed-gauss-4iksoc` instead of `claude/lab-am-20261212`.
- Kept.

**Handoff to the afternoon agent:** verify build 2.3.6 on main. Run full `node tools/vrcheck.mjs` (`src/main.js` `applyZone`/`paintQueued` changed). Check in VR and passthrough, with trigger and pinch: leaving Focus and leaving Pair brings back every screen of the room within a few frames and each is pressable once shown; changing rooms from the dock shows all of the new room's screens; exiting the session during a room change leaves the desktop preview with all screens drawn; `__shq.pending()` returns to 0. Do not mark comfort as fixed; that waits for Jack.

## 2026-12-11 · Afternoon verification of 2.3.1–2.3.5 (Claude, scheduled run) · verified, kept
Started at bd9fe27 (2.3.5 on main). Diff since the last afternoon check (d37569e): `src/main.js`, `src/panel.js`, `src/invest.js`, `src/framing.js`, tests and `tools/vrcheck.mjs`, so I ran the full emulator check.
- `node --check` on src/*.js passes; repo tests 76/76 (Node 22.23.5).
- Full `tools/vrcheck.mjs` (iwer 2.9.2, Playwright Chromium, no `--feeds`/`--espn`: no replay files on this machine, published feeds fetched live): the same 12 stages PASS as the morning log (four rooms in VR and passthrough, seated trigger, standing pinch, move/reset/undo, re-entry and layout restore). Render counts match the morning exactly (vr invest 110 calls, 89,766 triangles, 73 MiB; vr sports 92/23,332; vr ops 100/58,304; vr study 94/70,764). The run ends with the same ESPN `net::ERR_FAILED` line (sandbox blocks ESPN), so the exit code is 1 for that reason only. Morning claims reproduce.
- Desktop smoke (local server, 1280×800): page loads, 13 panels, repaint queue 0, no console errors.
- Code read of the 2.3.5 press path: the pressed screen paints at once, a press on a still-queued screen paints it and re-reads the ray before acting, and the flag is cleared in `finally`. No issue found. Note: vrcheck now waits for the queue to empty after each press, so the "quick second press on another screen" case is covered by code reading, not by the emulator.
- Score (VR usability, Investments screens): 7, same as the morning. Headset frame rate, comfort, blinking, sharpness: **not verified**.
- Screenshots viewed: 0. No code change, BUILD_BASE stays 2.3.5. Run notes: `add_repo` not available; used the attached branch `claude/brave-meitner-i5pisr` instead of `claude/lab-pm-20261211`.

**Handoff to the morning agent:** 2.3.1–2.3.5 verified in emulation, nothing to disagree with. Next: add an emulator stage that presses a second screen before the queue drains (the harness now always waits), then continue the Investments priority (wall and desk headers/second lines still under 1.5°). Comfort waits for Jack's headset report.

## 2026-12-11 · 2.3.5 · A press repaints its own screen first, the rest one per frame (Claude, morning scheduled run)
Started at 7e098b2 (2.3.4, live, waiting for Jack's headset report). Same top priority: screens blink and jump.
- Change: in 2.3.4 a press still painted every screen it changed in one frame. Picking a name in Investments repaints the side screen, the hero wall and the desk, up to three 4096 px uploads at once, so the room hitched on each pick. Now the pressed screen paints at once and the others join the queue (one per frame, pointed-at screen first). A press on a screen that is still waiting paints it first and re-reads the ray, so a control is never used stale. Desktop preview unchanged (paints at once).
- Harness: `tools/vrcheck.mjs` waits for the repaint queue to empty after each press (`__shq.pending()`), which is what the 2.3.4 attempt was missing.
- Evidence (emulated, desktop only): `node --check` passes; repo tests 76/76. Full `tools/vrcheck.mjs` with the published feeds fetched live: the same 12 stages pass as on 2.3.4 (four rooms in VR and passthrough, seated trigger, standing pinch, move/reset/undo, re-entry and layout restore), render counts identical (vr invest 110 calls, 89,766 triangles, 73 MiB panel textures). The run ends with the same ESPN line as yesterday: ESPN is blocked from this cloud machine; no replay files were available. "Before" is yesterday's logged 2.3.4 run of the same script on the same commit; it was not repeated. No screenshots viewed: nothing changes in a still picture.
- Score: unchanged on paper (VR usability 7, Performance unchanged). Headset frame rate, comfort and blinking: **not verified** until Jack reports.
- Run notes: `add_repo` is not available to this task; the repo was already attached with one allowed branch, `claude/relaxed-gauss-8db2tc`, used instead of `claude/lab-am-20261211`.
- Kept.

**Handoff to the afternoon agent:** verify build 2.3.5 on main (it includes 2.3.4, which had no afternoon check yet). Run full `node tools/vrcheck.mjs` (`src/main.js` press path changed), with `--feeds` and `--espn` if replay files exist. Check: picking a name on Apex and on Agentic updates the wall and desk within a few frames, with trigger and with pinch; a quick second press on a different screen acts on that screen's current controls; hover highlights still appear; Focus and Pair on both dock sides. Do not mark comfort as fixed; that waits for Jack.

## 2026-12-10 · 2.3.4 · Headset comfort: steady screens and more distance (Claude, scheduled run asked for by Jack, evening)
Started at 6659857. Two changes from Jack's headset report, shipped together.
- Change 1, screens blink and jump:
  - Hover: `Panel.setHover(ids, now, settle)` commits a highlight only after the same controls have held for 120 ms (`HOVER_SETTLE_MS`) in a session. It no longer repaints by itself. The desktop mouse still highlights at once.
  - Repaints: in a session, the minute tick, feed and score refreshes, the study timer and hover highlights go into a queue, and the frame loop paints one visible screen per frame (the pointed-at screen first). A press still paints at once, so the controls are current for the next press. Entering a room and the desktop preview also paint at once.
  - Frame rate: after the first 3 s, two consecutive 1-second windows under 90% of a rate at or above 89 Hz call `updateTargetFrameRate(72)` once, if 72 is supported. The test-log row stores `hzDropped` and the Hz cell says "dropped from 90".
  - Also checked: the ticker strip scrolls by texture offset and repaints only when it wraps (about every 25 s) or its text changes. The study timer still uploads one 1.7-megapixel texture per second while it runs. Reading views draw without depth test at a fixed order; room screens write depth and do not overlap at their default places, so no sort flip was found.
- Change 2, cards too close: Focus 1.22 → 1.8 m. Pair 1.45–1.6 → 1.85–1.88 m. Mixed-reality arc 1.5 → 2.0 m, and the mixed-reality Study pair 1.32 → 1.85 m. Every width grows by the same ratio as its distance, so angular size does not shrink (a new test fails if any Pair screen gets smaller on the eye). Pair screens were also lifted 4–10 cm so the lower edges stay above the worktop: the Investments desk screen's lower edge is at 0.815 m against a 0.77 m limit. Desk consoles and room wall screens did not move. Saved placements are untouched; a mixed-reality screen that was already moved closer keeps the angular size it had.
- Evidence (emulated, desktop only): `node --check` passes and the repo tests pass 76/76 (one new). Full `tools/vrcheck.mjs` with the six published feeds fetched live, 2.3.3 against 2.3.4: the same 12 stages pass on both (four rooms in VR and in passthrough, seated trigger, standing pinch, move/reset/undo, re-entry and layout restore), with identical render counts (vr invest: 110 calls, 89,766 triangles, 73 MiB panel textures) and no panel or furniture sightline blocks. Both runs then end with the same failure line: ESPN requests are blocked from this cloud machine. That is the sandbox, not the build; ESPN replay files were not available. Desktop preview: Focus and Pair on Investments draw correctly with no console errors (2 screenshots viewed).
- A first attempt queued every repaint, including the ones caused by a press. The emulator failed it in Sports (a control was read before its screen repainted), so presses went back to painting at once before anything was pushed.
- Score: VR usability 7 → 7 and Performance unchanged on paper. Both changes target comfort, which only the headset can score. Headset frame rate, comfort, blinking and distance: **not verified** until Jack reports.
- Kept.

**Handoff to the afternoon agent:** verify build 2.3.4 on main. Run full `node tools/vrcheck.mjs` (shared `main.js`/`panel.js` changed), ideally with `--feeds` and `--espn` so the final line is clean. Check: hover highlights still appear on every control with trigger and pinch; a minute change repaints all visible screens within a few frames; Focus and Pair in all four rooms on both dock sides; the mixed-reality arc at 2.0 m with no overlap. Do not mark comfort as fixed; that waits for Jack.

## 2026-12-10 · 2.3.3 · Agentic list back to its 2.3.1 size (Claude, Jack's correction)
- Change: only the Apex screen was meant to change. The Agentic list is back to its 2.3.1 layout (four tall rows per page, larger text). The shared list code now takes per-screen layouts: Agentic uses 4 rows of 126 px; the Apex research panel uses 2 rows of 101 px.
- Evidence (emulated, desktop only): the repo tests pass 75/75. `vrcheck.mjs --feeds` gives 13 PASS with render counts identical to the baseline. The Agentic Targets texture is pixel-identical to 4b67a16 (sampled every 97th pixel). No console errors. Headset: not verified.

## 2026-12-10 · 2.3.2 · Apex screen: live book area and compact research panel (Claude, Jack's 4:30 PM ET direction)
- Change: the Apex research lists go back to their pre-2.3.1 size (2.3.2 also reverted Agentic by mistake; 2.3.3 restores it). The Apex screen now leads with a "Live book" area showing "Live book: waiting on Portfolio feed". It fetches nothing and shows no numbers until Portfolio publishes the encrypted book. The research scan sits in a compact panel titled "Apex v2.9 research (live)", with the source date and stale flag, the same four tabs, 2 rows per page and a "Results wall" button. The PAPER badge and the footer notes are removed. The list-paging test now pages 2 rows at a time.
- Evidence (emulated, desktop only): `node --check` on src/*.js passes, and the repo tests pass 75/75. `vrcheck.mjs --feeds` (today's six published feeds replayed; ESPN simulated as down) gives 13 PASS, with render counts identical to the baseline. The Tracked, Results and Buy radar textures were checked: no overflow and no console errors.
- Not changed: the hero wall tab "Apex paper vs SPY", the desk's "Apex paper grading" and the ticker label "APEX PAPER SCAN" still say paper. Those screens describe the simulated grades.
- Headset: not verified.

## 2026-12-10 · 2.3.1 · Bigger list text on Apex and Agentic (Claude, Jack's request in the afternoon review session)
- Change: the Apex and Agentic side-screen lists show 4 taller rows per page instead of 5, so the text can be bigger. Tickers are now 50–52 px (was 43–48), values 44–48 px (was 37–43), dates and second lines 34–42 px (was 29–38), and column headers and page counts 40 px (was 34–35). The footer is 34 px (was 29). The Results "Edge (pts)" header is 36 px so it isn't cut off.
- Angle at the 2.6 m seat (1.54 m screen over 1000 canvas px, about 0.034° per px): values and tickers are now 1.5–1.8°, above the 1.5° rule. Second lines and headers are 1.15–1.43° (was 0.98–1.15°), still under the rule.
- Evidence (emulated, desktop only): `node --check` on src/*.js passes, and the repo tests pass 75/75. `vrcheck.mjs --feeds` (the six feeds published today, replayed from outside the repo; ESPN simulated as down) gives 13 PASS before and after, with identical render counts (vr invest: 110 calls, 89,766 triangles, 73 MiB panel textures). Comparing panel textures before and after (Tracked, Results, Buy radar, Targets) shows no overflow; the one header that got cut off was fixed before shipping. No console errors.
- Score (screen readability, side screens only): 6 → 7/10, desktop evidence only. Headset sharpness and comfort are unverified.
- Kept. Remaining: headers and second lines are still under 1.5°; the wall and desk are unchanged.

## 2026-12-10 · Afternoon verification (ended early)

Started at 9dbeca6. Since the 2.3.0 release on Dec 7, main gained only the claude/** auto-merge workflow and its DECISIONS/CLAUDE notes; the 3:34 AM morning pass made no change. I ran no tests, changed no code and left BUILD_BASE at 2.3.0. **Handoff to the morning agent:** nothing to verify; start the Investments screens priority.

## 2026-12-07 · 2.3.0 · Paired reading and room tools

**Keep.** Started from production e8d327f and lab 7d8e4f1. Jack requested the room improvements on the live site. Preserve separate lab storage and test future experiments there.

- Compared matched desktop views with 2.2. Added warmer indirect ceiling light, recessed lamps, walnut detailing, deeper window trim and revised reflections. Static light patches share draw calls. The first matched Investments view dropped from 60 draws and 55,197 triangles to 57 draws and 52,713 triangles in the environment comparison. This is a desktop measurement. The ceiling adds one 512-square texture.
- First pass failed visibility checks. The desk crossed the paired Investments view and a lamp obscured Study. Raised the pair and tall focused screens and moved the lamp behind the reading plane. A separate center-eye geometry check then found zero furniture hits in all 21 Room, Pair and individual screen views at the standard seated height. Draw temporary reading surfaces and dock above furnishings so seated users can see controls when leaning. Keep normal room depth and existing placements.
- Browser checks exercised sector drill-down, paper grades, local project review, matchup comparisons and a scored course round. The public Study Lab supplied 883 cards and 779 questions at capture. Keep source changes and outages visible. No private records in tests.
- Editorial assessment after the desktop comparisons, using the existing weights gave readability 22/25, functionality and accuracy 21/25, realism 16/20, usability 17/20. Hardware performance remains unscored out of 10. Check optics, frame pacing, hand comfort and lighting on a real Quest before treating this as a headset score.

## 2026-12-07 · 2.2.0 · Sports expansion and Top 25 filter

**Keep the expanded Sports room in Skyline.** Started at production ecdb011 and lab 1527437. Jack requested the expansion on Quest and limited both college sports to Top 25 games.

- Today combines five boards with a scrolling ticker, four selectable matchups per page and the latest available saved winner forecasts. The first layout let college basketball fill the wall. Within each priority group the first game of each league now appears before repeats. Live games and the Eagles and Red Sox retain priority.
- The league panel opens dated scores, team schedules and standings. The wall links to the research desk and My leagues. The original NFL week browser and comparison remain accessible.
- December 7 ESPN data had 20 men's college basketball games. Two qualified. No FBS games qualified. One NFL and four NBA games were unaffected. The rank check also applies to team schedules. Empty dates, missing ranks and failed requests have separate handling.
- Browser checks covered all five score and standings feeds, both favorite schedules, public Sports Hub model reads, and the Nectars archive. The public current standings were dated October 1. They are marked stale. Private display checks use synthetic records only.
- Desktop and emulated checks cannot establish frame rate, optical readability, tracking or comfort on a physical Quest 3. Hardware performance remains unscored.

## 2026-12-07 · 2.1.0 · All four rooms

**Keep the integrated redesign.** Started at production 72fec4d and lab d589df7. Jack expanded the scope to all rooms on the live site. Earlier Investments-only priority notes are historical. Keep experiments separate from production.

- Operations replaces the small center list with a curved status wall. Select an outcome or an area to inspect a run. The queue keeps individual actions, supporting notes and owners. Paused jobs are separate.
- Sports uses a match wall, week browser and offensive comparison. The Dec 7 feed covered 761 games in 57 weeks across three seasons. Records and recent margins exclude the selected game and later games. Treat a score without a final status as a reported score.
- Study puts cards at reading height. Missed review, undo and timer presets preserve earlier progress and deadlines. Investments links focused chart points to the research desk and makes the entry basis explicit.
- All rooms share the Skyline shell. The retired model pack is no longer loaded. Hidden panels release large texture buffers. The timer canvas uses 1.72 instead of 3.06 megapixels per redraw. Preview rendering slows outside immersion. No headset frame-rate improvement is inferred.
- Browser evidence uses public data and local screenshots kept outside the repository. Inspected the forward views, portrait navigation and individual panels. Checked all 20 cards, investment selections and Operations drilldowns. Default sightline samples at 1.2 and 1.7 m eye heights cleared the furnishings and both dock positions. Quest emulation covered room selection, focus, representative actions and input in both modes. Run the published check after deployment.

Provisional desktop and emulation scores are readability 7.5/10, functionality 8.5/10, realism 7/10 and interaction 8/10. That gives 70 of 90 assessed points. Wider primary screens, linked details, distinct materials and eye-level study support these scores. Side labels still need Focus. Leave performance's 10 points open until headset testing. Next check real passthrough, sustained timing, controller and hand comfort, and label legibility at several distances.

## 2026-12-07 · Production promotion

Jack approved release of the Skyline lab build d589df7 as production 2.0.0. This supersedes the pending promotion note below. Physical headset results remain open. Continue experiments on the realism branch.

## 2026-12-07 · 2.0.0-lab · Skyline only

**Keep for evaluation in the lab.** Started from realism f9ec1b3. Production stays on main a41dfc8 until Jack approves promotion. Jack chose Skyline. Existing look links lead to it. Leave the retired assets unused. The older directions below are history wherever this entry supersedes them.

- Fresh sessions open Investments. The next visit restores the last room. The central wall distinguishes a plan, a scan and a dated close. Select a name on either side and inspect a point on the desk. The Dec 7 replay had 12 Agentic targets with published period returns, 8 tracked paper picks and 33 radar entries. All 53 selections and research pages were exercised. Only chart the closes actually supplied. Keep the benchmark date aligned. Never infer a fill from a crossed level.
- Operations separates reported success from evidence. Sports pages through games and handles empty weeks. Study saves progress and the timer deadline. Phone portrait has scrollable, interactive panels. Lab preferences are separate. Production preferences were preserved in the reset check.
- The new VR dock starts below the right panel. Focus isolates one panel. Layout controls zoom, side, reset and undo. Both rays can highlight controls. Floor height stays fixed. The desk follows calibration. Only active rooms keep their large panel canvas allocations.
- Checks used desktop Chromium, system fallback fonts and Quest 3 emulation. Live public files loaded in the desktop run. A 390 × 844 check covered close inspection, SPY, radar paging, card grading, timer, reload and isolated reset. The three automated feed tests include failed reads, same-date comparisons and rejection of executable input. Keep captures and replay files outside this public repo.
- Full Quest 3 emulation passed in seated VR with a trigger and standing mixed reality with pinch. Both covered all rooms, height calibration, sampled panel sightlines at the center, focus, drag, reset, undo, exit and re-entry with independent layouts after reload. The Investments stereo sample reported 130 draw calls, 87,474 triangles and 51 textures. Mixed reality reported 24 calls, 40 triangles and 51 textures. These are renderer counters on a desktop.

**Provisional visual review, desktop and emulation only.** Readability 7/10. The date and plan are easier to find, though small chart labels still need Focus. Functionality 8/10. Selection, paging and failure handling improved. Daily coverage is partial. Realism 6/10. The skyline is clearer and desk shadows ground the objects. Nearby materials still need work. Interaction 8/10. The dock clears the desk at calibrated center and focus reduces clutter. Performance remains unscored. That gives 66 of 90 assessed points, with 10 points pending. Keep the previous comparison baseline until hardware review.

**Next review.** Compare seated and standing in both modes. Check legibility at 1, 2, 3 m and at the 3.2 m wall. Try ten selections per input, off-center views, maximum zoom and app return. Log ten minutes of headset timing and comfort. Hardware clarity, frame rate and passthrough remain unverified. Keep private account features locked. Review unnecessary fields at the upstream publisher separately.

**Scheduled work.** Keep the owner's existing cadence and budget. Verify each job can access this repository and record the start, checks, result and served revision. This manual build gives no evidence that scheduled jobs can publish. Use tools/vrcheck.mjs as described in CLAUDE.md. Append the next independent review here.

## Earlier brief and experiment history

## Priorities and backlog (Jack, Dec 3 evening — see DECISIONS.md)
Finish Investments to a genuinely impressive standard before touching other rooms. It sets the design system the
other rooms copy. Improve the experience, not the build number: a run that only adds polish nobody would notice
in the headset is a wasted run.

1. **Investments screens for VR** (target layout: `docs/investments-layout-target.png`, a concept, not data):
   - Ceiling: **live market ticker** band across the wall.
   - Centre: **hero market wall** — enormous, interactive, the first thing you see. Price chart of the selected name
     with entry / stop / target lines; pick a name on either side and the wall follows it.
   - Left: **Apex** (paper) — Performance · Positions · Buy radar · Risk & margin.
   - Right: **Agentic** — Performance · Allocation · Targets · Trade activity (positions and activity only through
     the encrypted path in Hard limits below).
   - Front, desk height: **interactive research desk** — Analyze · Research · Paper trades.
   - Apex and Agentic stay visually and physically separate: own displays, own colours, own labels; never mixed.
2. Rendering method comparison (?env=3d|pano|hybrid). 3. Baked lighting (lightmaps; real-time shadow maps failed Dec 3).
4. Better furniture and architecture. 5. Carry the Investments design system to Sports, Operations, Study.
6. Mixed-reality window management. 7. Reliable live data. 8. AI assistant.

### VR design rules (every screen)
- Design for the headset, not the desktop. Never copy the Portfolio Dashboard onto a virtual monitor.
- Big type: body text at least about 1.5° of view at its distance (≈ 26 mm tall at 1 m, ≈ 52 mm at 2 m); headline
  numbers 3× that. 3–5 numbers per screen, one chart per screen, details on tap.
- Clear hierarchy: one hero element per screen; labels quieter than values.
- Charts are interactive: pinch or click a point to read it.
- References for the standard: premium trading floors, Bloomberg terminal density and colour discipline, Apple Vision
  Pro spatial UI (glass panels, depth, generous spacing). References guide taste only; no copied assets or branding.

### Hard limits on content (unchanged, public site)
- The site and repo are public. Jack OK'd (Dec 3, 17:54) Agentic positions, performance and trade activity in the
  room, on one condition the agents must meet first: the data reaches the page only through an encrypted, read-only
  file that the page decrypts in the headset after Jack enters his passphrase (the way Portfolio's encrypted
  data.json works). Never commit or publish it in plain text. Still never shown anywhere: account numbers, dollar
  balances, sign-ins, secrets. Until that encrypted path exists, Agentic shows published targets and weights only.
  Apex is paper and may show its full paper record.
- Market quotes for the ticker and hero chart need a source whose terms allow display on a public page and no API
  key on the site. If none exists, log it and use the newest published file with its timestamp.

### Cumulative backlog (both agents add to it)
Every run, add any weakness you notice to this list with a one-line note, even if you don't fix it. Pick work from
the whole list by impact, not only from Jack's latest complaints. Mark items done with the build that fixed them.
- [~] Investments: no price chart anywhere (Jack, Dec 3) — 1.5.0: real daily bars for paper positions that have them; candidates and Agentic names still have no price history (no public source carries one)
- [x] Investments: Apex paper data repeated on three screens (Jack, Dec 3) — fixed 1.5.0
- [~] Investments: card information weak, too much small text (Jack, Dec 3) — 1.5.0 rebuilt every screen; body text is still under the 1.5° rule (see entry)
- [ ] Sports: almost nothing on the screens (Jack, Dec 3)
- [ ] Rooms feel like the same room with different backgrounds (Jack, Dec 3)
- [ ] Lighting flat and dark; no real shadows (Jack, Dec 3; shadow maps tried and failed)
- [x] Cloud screenshots can't load live data; replay it (see Dec 3 evening entry) — done 1.5.0 (replayed from a read-only clone of the published files)
- [~] Investments: body text 1.0–1.4° and small labels 0.9–1.0° on the wall and side screens, under the 1.5° rule (1.5.0) — 2.3.1: side-screen values and tickers 1.5–1.8°; headers and second lines 1.15–1.43°; 2.3.9: wall stock view at 1.5° except the level tags; 2.4.1: whole wall at 1.5° (see entry); 2.4.2: Apex and Agentic screens at 1.5° throughout (see entry); 2.4.3: research desk at 1.5° (47 px, see entry)
- [ ] Investments: Agentic Performance and Activity are locked; the encrypted reader is not built (1.5.0)
- [ ] Investments: only the first paper batch has stored daily bars; the second shows levels only (data, not code)
- [ ] Investments: mixed-reality layout of the four new screens is untested (1.5.0)
- [ ] Investments: ticker shows the morning scan's prices, not live quotes (no public keyless source found)
- [~] Headset: screens blink and jump (Jack, Dec 10) — 2.3.4: hover settle, queued repaints, 72 Hz fallback; waiting for Jack's headset report
- [~] Headset: cards too close (Jack, Dec 10) — 2.3.4: Focus/Pair/MR at 1.8–2.0 m with scaled widths; waiting for Jack's headset report
- [x] A press that changes several screens painted them all in one frame (2.3.4) — fixed 2.3.5: pressed screen at once, others queued
- [x] Leaving Focus or Pair painted every returning screen in one frame (2.3.5) — fixed 2.3.6: hidden until painted, one per frame
- [x] Entering a session still paints every screen of the room in one frame (2.3.6) — measured 2.3.8: not so, entry sends 2 (wall and dock)
- [x] A press sent the pressed screen, a queued screen and the dock in one frame (measured 2.3.8) — fixed 2.3.8: one per frame in six of eight room stages
- [x] Investments wall: level tags are 1.0°/1.34° and fill the chart height; Returns view and summary walls still have 33–44 px text (2.3.9) — fixed 2.4.1
- [ ] Apex research panel: a setup label over about 20 letters is cut with "…"; still only two rows per page (2.4.2)
- [x] Research desk: text sizes not measured against 1.5° at its distance (2.4.2) — fixed 2.4.3
- [x] Research desk: a level tag on an Agentic name with no plan price reads "— from —" (2.4.3, seen in the script) — fixed 2.4.4
- [ ] Research desk: Research notes are three lines a page, so a long note runs to several pages; the widest ticker with a stale time shrinks the owner label to 38 px (2.4.3)
- [ ] `tools/vrcheck.mjs` does not press a desk tab, pager or day stepper in a session; the desk measure script lives outside the repo (2.4.3)
- [ ] `tools/vrcheck.mjs` does not press a side-screen tab, row or pager in a session; wait for PR #2 before editing it (2.4.2)
- [ ] Investments wall: an entry-zone range in its tag shrinks to 37 px (1.19°); the tag is 350 px wide and the range needs about 410 (2.4.1) — fixed 2.4.4 for ranges under $1,000; a four-digit range reads 43 px
- [ ] Investments wall: with SPY comparison on, the footer still shows the stop note instead of the comparison hint (2.4.1, seen in the script) — fixed 2.4.4
- [ ] `tools/vrcheck.mjs` does not press a wall pager or level tag in a session, and has no text-size check; the wall measure script lives outside the repo (2.4.1)
- [ ] Investments wall: with one name line there is an empty line under the name; a short paper history (4 closes) leaves the chart mostly empty (2.3.9)
- [ ] Session entry and passthrough Sports still have a frame with two screen uploads; VR Sports sends three 1024 px room textures in one frame on first visit (2.3.8)
- [x] vrcheck passthrough Study: trigger press after hovering the deck's Focus control did not register in 1 of 3 runs (Dec 14 afternoon, 2.3.8); emulator timing suspected — Dec 16: 3 of 3 runs on 2.4.0 and 1 of 1 on 2.3.9 (Invest); fixed in vrcheck with a 30-frame settle after Focus
- [x] Investments: every Agentic name shows "—" for its plan price with the Dec 9 plan file; cause not checked (2.4.4) — 2.4.5: the plan file publishes a price only for tightened names; the wall and Targets tab now lead with the entry zone
- [ ] `tools/vrcheck.mjs` does not press the Agentic Targets tab, a Targets row or a sector member in a session (2.4.5)
- [ ] Investments wall: the Plan view tags still print whole-dollar levels with ".00" while the headline and Targets tab do not (2.4.5)
- [ ] Investments wall: the stale plan time under the name shrinks to 44 px (2.4.4)
- [ ] `tools/vrcheck.mjs` cannot measure frame time around a press or exit, so hitch fixes rest on code reading (2.3.6)
- [x] Study timer uploads a 1.7-megapixel texture every second while running (2.3.4) — fixed 2.3.7: only the 498×498 clock area is sent
- [~] `tools/vrcheck.mjs` does not run the Study timer or count texture uploads (2.3.7) — 2.3.8 counts uploads per frame; the timer is still not run
- [ ] Mixed-reality desk consoles (desk, sportsdesk) still sit 0.9 m from the eye (2.3.4, left as instructed)
- [ ] `tools/vrcheck.mjs` has no --scope/--label/--data flags or screenshot baselines; the scheduled prompts assume them (2.3.4)
- [ ] Scheduled lab tasks cannot push: mcdermottj639/oculus is not attached to them (Jack's setting)

## Scorecard (every build, from Dec 3 evening; replaces the earlier weights)
Score 0–10 per category, report the weighted total out of 100, and say what evidence each score rests on.

| Category | Weight |
|---|---|
| Screen readability | 25% |
| Functionality and data accuracy | 25% |
| Visual realism | 20% |
| VR usability and interaction | 20% |
| Performance | 10% |

Every build entry includes: before and after screenshots from the same camera angles and distances, a regression
check (every room still loads, every screen still draws, no new console errors, controls still work in the desktop
preview), and the scorecard. Readability is judged at Quest 3 viewing distance and field of view, not from a
laptop-sized screenshot. Headset performance stays "unverified" until measured on Jack's Quest 3.

## Historical comparison baseline
1.5.0-lab · 2f1278e · 65 · 2026-12-03 (desktop evidence only). Baseline it replaced: 1.4.2-lab · 4eb9214 · 50.5.
Every later experiment is compared against this entry. If it scores lower, it is reverted and this entry stays.
Format: build · commit · weighted score · date.

## Goals by December 24
1. Choose the rendering method through comparative testing.
2. A genuinely realistic flagship Investments room.
3. Carry the approved visual standard to the other three rooms.
4. Better mixed reality and spatial window management.
5. Reliable testing on the physical Quest 3.
6. A complete record of experiments and improvements (this file).

## Visual target (from Jack's reference images, Dec 3 2026)
Reference only, never used as assets. Common traits: warm cove and under-shelf lighting; a curved wall of trading
monitors with candlestick charts behind an executive desk; lit bookshelves; black marble with brass or gold lines;
dark wood ceilings with small downlights; a large round pendant; floor-to-ceiling glass onto a dusk or night city;
leather executive chair; rug under the desk. Mood: private investment command centre, not a game.

## 2026-12-03 · Build 1.5.1-lab: real first (Claude, chat with Jack; desktop only)
- Jack: paper was too big a part of the room. Cause: paper is the only source the room may read in full, and the
  wall and desk opened on the top paper candidate, so three of four screens started on paper.
- Change: with nothing picked, the wall and desk open on the largest Agentic target. Picking a paper name still works.
- Evidence: same front and desk views, replayed data, 0 console errors. Score unchanged (65); no new data.
- Backlog: the room still shows no real positions or performance until the encrypted reader exists.

## 2026-12-03 · Build 1.5.0-lab: Investments room to the target layout (Claude, chat with Jack; desktop only)
Note: a scheduled run built a first 1.5.0 this evening but could not push (the task has no write access to the repo)
and its container was lost. This is a rebuild in Jack's chat from that run's notes, re-measured from scratch.
- Tried: five screens cut to four, placed as in `docs/investments-layout-target.png`. All drawn in `src/invest.js`.
  - Hero market wall (one curved screen filling the bay): the selected name, its price, three numbers (to stop, to
    target, reward : risk) and one chart of stop, entry and target. Tap a tag or a bar to read it in one line.
  - Apex, left, amber: Performance · Positions · Buy radar · Risk. One big number and one chart per tab.
  - Agentic, right, cyan: Allocation · Targets from the published file. Performance and Activity show "Locked"
    until the encrypted reader exists. No balances, orders or account numbers anywhere.
  - Research desk: Analyze · Research · Paper trades for the selected name. Picking a name on either side moves
    the wall and the desk to it. The paper trades are listed once, on the desk.
- Fixed on the way: the old desk screen was half below the desk top; a vase on the credenza hid the wall's bottom
  edge (vase and bust moved to the lounge tables); the ticker text was stretched 1.8× (the texture showed half its
  strip on a band 28.75:1); the Look banner covered the ticker (moved above it); a focused wall is no longer hidden by the desk screen.
- Data: replayed, not live. Shell and Playwright can't reach the site, so the two source files were served to the
  page from a read-only clone of the published portfolio-dashboard files (never copied into this repo). Paper scan
  stamped Dec 3 7:57 AM ET; Agentic targets Dec 1.
- Chart honesty: paper positions in the first weekly batch show their real stored daily bars (open, low, close).
  The second batch has no stored bars yet, so it shows levels only. Candidates have no public price history, so the
  wall shows a shaded "typical 10-day range" (ATR × √days) labelled "not a forecast". Agentic names show the
  published entry zone, stop, target and the price when the target was set, labelled with that date.
- Evidence: 1280×800 headless Chrome, same camera angles before and after (front, left 0.95, right −0.95, desk).
  Regression: all four rooms load, looks A, B and C build, 0 console errors (beyond the blocked data fetches for
  Operations and NFL), 25 of 25 controls work by real mouse click (every tab, a row in every tab, wall tags and a
  bar, desk tabs and a trade, the wall's focus button).
- Performance, desktop only, Look A front view: draw calls 68 → 64, triangles 110,777 → 71,689. Headset: unverified.
- Text size at the seat (font size as an angle): wall labels 0.9–1.2°, wall headline 5.4°; side screens body 1.3–1.4°,
  small labels 1.0°; desk 1.4–1.8°. Body text on the wall and side screens is under the 1.5° rule.
- Not tested: the mixed-reality layout of the new screens, hand pinch, controllers, the headset itself.

| Category (weight) | 1.4.2 | 1.5.0 | Evidence |
|---|---|---|---|
| Readability (25%) | 4 | 7 | one hero number per screen; small labels still under the type rule |
| Functionality and data (25%) | 5 | 6.5 | wall follows selection, real bars where stored; two Agentic tabs locked, no candidate history |
| Visual realism (20%) | 6 | 6 | room unchanged apart from moved props |
| VR usability (20%) | 5 | 6.5 | bigger targets, nothing buried or blocked; pinch and MR untested |
| Performance (10%) | 6 | 6 | desktop counts down; headset unverified |
| **Weighted** | **50.5** | **65** | kept: new best build |

**Handoff to the next agent:** verify this entry from scratch. Next by impact: (1) raise the small labels to the
1.5° rule (fewer rows or bigger screens); (2) the encrypted Agentic reader; (3) test the mixed-reality layout.
A real candidate price chart needs the Portfolio app to publish its stored daily prices; that is Jack's call.

## 2026-12-03 · Evening (Claude, chat with Jack): lighting attempt reverted, new priorities
- Tried: real shadow maps rendered once per room change (key + lounge lights cast; PCF soft; autoUpdate off).
- Evidence: Look A, 1280×800, same camera: 0.1% of pixels changed. The key light (0.5) and lamps are too dim next to
  the image-based light for their shadows to show. Result: reverted, not kept. Desktop only.
- Finding for the lighting work: real-time shadows won't read here; contact shadows need a proper AO/lightmap bake
  (e.g. lightmaps baked offline into a second UV set) or a much stronger key with a darker environment.
- Jack's feedback after watching the lab on his phone (17:49): see Priorities #1. The screens matter more than the room now.
- Data in the sandbox: the shell and Playwright can't reach mcdermottj639.github.io (proxy blocks it), so every data
  screen shows "Couldn't load" in cloud screenshots. To judge screens with real data, fetch each source file with the
  WebFetch tool, save it under /tmp (never commit it: the repo never copies data), and serve it to the page with
  Playwright's page.route for the three URLs in src/live.js. Record in the entry that the data was replayed, with its timestamp.

**Handoff to the morning agent:** start Priorities #1. Inventory the five Investments screens (src/views.js:
apexChart, agenticChart, apex, agentic, detail), remove the duplication, and redesign them so each has one clear job
and a hero chart readable from 2 m. Score readability with real (replayed) data, not empty states.

## 2026-12-03 · Sharpness pass (build 1.4.2-lab)
- Jack: text and visuals look blurry (iPhone screen recording of the flat preview).
- Changes: panel canvases drawn at 2× their layout pixels (capped at 4096); phone pixel ratio cap 2 → 3; headset eye buffers at 1.4× (`setFramebufferScaleFactor`); foveation 1.0 (three.js default) → 0.2; all textures use the GPU's max anisotropy instead of 4.
- Evidence: headless Chrome 844×390 @3×: renders, no script errors (live data can't load from the sandbox). Quest frame time not measured — if it stutters, drop the framebuffer factor to 1.2 first.

## 2026-12-03 · Fix: A/B/C links opened the Operations room (build 1.4.1-lab, desktop only)
- Bug (GPT's review of Jack's screen recording): the build label changed with ?look=, but every link opened the
  Operations room, so A, B and C looked identical. The look only ever restyled the Investments room.
- Fix: a ?look= link opens straight into that look's Investments room (phone and desktop skip the menu; the headset
  still needs the Enter tap). A/B/C selector inside the workspace: a row above the room buttons on phone and desktop,
  and a third row on the headset dock. Switching rebuilds nothing already built; all three looks preload.
  The look's name shows at the top of the screen and on a banner above the chart wall. Test rows record the look.
- Evidence: headless Chrome at 1280×800 and 390×844, same camera (front, left 0.9 rad, right −0.9 rad) per look.
  Pixels changed between looks: A↔B 5–14%, A↔C and B↔C 16–54%. Switching in the room gives the same image as the
  direct link (0.0% different). No console errors. Quest not tested.
- Finding for Exp 2: A and B differ mostly in floor, desk and wall wood; at the front view they read as nearly the same room.

## 2026-12-03 · Exp 1: three fully modelled looks of the Investments room (desktop only)
- Tried: real 3D room shell + CC0 furniture and materials + a photo sphere of the Shanghai Bund for the far view
  (ground half replaced by a mirrored river). Looks A penthouse, B walnut library, C daylight.
- Evidence: screenshots front/left/back/right per look. About 100 meshes, 155k triangles, 4 lights, 65 textures at 1K.
  Frame time and draw calls not yet measured. Quest not tested.
- Result: kept. Jack approved Look A as the lab baseline (not the final standard).
- Bugs found and fixed the same day: desk lamp stuck into the Apex panel; the back window showed a washed-out
  yellow close-up of the panorama (back wall is now solid in Look A).
- Open weaknesses: vintage sofa looks out of place; ceiling and walls are dark; B's bookshelves barely read;
  no real shadows; lighting is painted, not baked.

## Next: Exp 2: rendering method comparison (?env=3d|pano|hybrid)
Not started. Compare fully modelled 3D, a true 360° photo environment, and a hybrid (photo only beyond the windows,
more than about 10 m away; real 3D for everything near). Test head-movement parallax; score realism, comfort,
readability and frame time.
