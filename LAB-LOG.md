# Lab log

Running record of every lab experiment, failures included. Newest first. One entry per experiment:
what was tried, the evidence (screenshots from fixed camera angles, numbers), and whether it was kept.
Anything not measured on the Quest itself is marked "desktop only".

## How the two agents work together (Dec 4 to 24)
- Morning agent (Fable model, 3:34 AM Eastern): leads the bigger change of the day, one meaningful change per run.
- Afternoon agent (Opus model, 3:34 PM Eastern): an **independent reviewer**, not a follower. It re-renders,
  re-measures and re-scores the morning's work from scratch, challenges the morning's design decisions on their
  merits, reverts the change if it is worse than the best build, and makes one improvement of its own, which may
  take a different direction from the morning's if the evidence supports that.
- They never talk directly. They coordinate here: every entry ends with a short handoff note for the other agent
  (what was verified, any disagreement, the weakness to tackle next). Read the latest handoff before choosing work.
- If the two disagree on a score by more than 5 points, both views stay in the log with their evidence and Jack decides.
- Both push to `realism` only: pull with rebase before pushing, and never rewrite the other agent's history.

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
- [~] Investments: no price chart anywhere (Jack, Dec 3) — 1.5.0: wall shows price levels, and real daily bars for paper
      positions. Candidates still have no history: needs a published price file (see the 1.5.0 entry).
- [x] Investments: Apex paper data repeated on three screens (Jack, Dec 3) — fixed 1.5.0
- [x] Investments: card information weak, too much small text (Jack, Dec 3) — fixed 1.5.0 (check in the headset)
- [ ] Sports: almost nothing on the screens (Jack, Dec 3)
- [ ] Rooms feel like the same room with different backgrounds (Jack, Dec 3)
- [ ] Lighting flat and dark; no real shadows (Jack, Dec 3; shadow maps tried and failed)
- [x] Cloud screenshots can't load live data; replay it — 1.5.0: `tools/shots.mjs --data`
- [ ] Agentic Performance and Activity are locked: build the encrypted-file reader (passphrase in the headset) (1.5.0)
- [ ] No public price history for candidates; ticker and wall prices are the 8 AM pre-market scan only (1.5.0)
- [ ] Paper position bars lag: the file's daily rows stop at Nov 27 while the last price is Dec 3 (source lag) (1.5.0)
- [ ] Research desk leaves its lower third empty on Analyze and Research; could carry a small chart (1.5.0)
- [ ] Side screens are glass: the room shows through and lowers contrast behind text (seen behind Apex) (1.5.0)
- [ ] Desk lamp sits between the seat and the Apex screen's lower corner from some head positions (1.5.0)
- [ ] Flat preview: the page's Look / room buttons cover the bottom of the desk and side screens on a phone (1.5.0)
- [ ] Investments: axis and column captions are 0.9°, under the 1.1° label aim; enlarge or drop them (1.5.0)
- [ ] Mixed reality: four-screen arc never rendered or tested since the rebuild (1.5.0)
- [ ] Operations: Task health and blockers text is about 0.5° at its distance, far under the 1.5° rule (1.5.0)
- [ ] Every hover change redraws and re-uploads a whole screen texture; may hitch on the Quest (1.5.0)
- [ ] Agentic's public target file carries a dollar "book" figure; this site drops it, but it is public at the source (Jack's call) (1.5.0)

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

## Best build so far
**1.5.0-lab · "Investments room rebuilt to the target layout" · 66 / 100 · 2026-12-03** (morning agent; desktop evidence only).
Baseline for comparison: 1.4.2-lab · 4eb9214 · 50.5 / 100.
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

## 2026-12-03 · Morning agent: Investments room rebuilt to the target layout (build 1.5.0-lab)
**Research.** VR type size: Google's dmm work and later reading studies put comfortable reading at about 1.2–1.8° of
character height and the floor near 0.8–0.9°; Meta's guidance adds that medium and bold weights hold up better than
light ones. Quest 3 resolves about 25 pixels per degree at the centre. So the lab rule (body 1.5°, labels about 1.1°,
headline 3×) is sound, and each screen's pixel sizes were worked out from its width and distance (table in
`src/invest.js` comments). Sources: Meta Horizon typography guide; Frontiers in VR 2023 legibility study; arXiv 2004.01545.

**What changed (one change: the room's screens).** Five screens became four, each with one job:
- **Hero market wall** (centre, 3.9 m curved, 3.45 m away): the selected name, its last price, three numbers, and one
  chart of stop / entry / target as lines with risk and reward zones. Paper positions show real daily bars since entry
  (open, low, close from the paper file). Candidates have no published history, so the chart shows the price now and a
  shaded "typical range" for the next 20 sessions worked out from the scan's ATR (labelled, not a forecast).
  Pinch a level tag, a day or a point ahead to read it in words. ‹ › steps through the list.
- **Apex (paper)**, left, amber: Performance · Positions · Buy radar · Risk. One big number and one chart per tab.
- **Agentic**, right, cyan: Allocation · Targets from the published file. Performance and Activity show a **locked**
  state that says the encrypted file is not set up yet. No Agentic positions, fills or balances anywhere.
- **Research desk** (front, desk height): Analyze · Research · Paper trades for whichever name is selected.
- Pinch a name on either side and the wall and the desk follow it. Ticker band: wider, coloured, no longer stretched
  (it was drawn 1.8× too wide), and it carries the scan's timestamp.
- Fixed on the way: the old desk screen was half buried in the desk top (bottom rows unreadable); the vase on the
  credenza covered the bottom of the wall from the seat (moved to the window sill, bust lowered); the "34 qualified"
  label was invisible (white on white, old screen, now gone); focusing the wall no longer hides it behind the desk.
- Removed the duplication Jack flagged: the paper table used to appear on three screens. Saved screen positions reset
  (layout key v3) because the screens are new.

**Evidence** (desktop only; software renderer; data **replayed** from the live source files fetched Dec 3 22:57 UTC:
paper scan stamped Dec 3 7:57 AM ET, Agentic targets Dec 1, Operations ledger and NFL file as published).
- Before/after pairs from the same camera, in `docs/lab/1.5.0/`. "Quest-density" shots use a 32° field of view at
  800 px tall = 25 px per degree, the Quest 3's centre density, so text is seen at the size the headset resolves it.
- Text height in degrees at the seat, before → after: wall, smallest label 0.56° → 0.9°, body 0.7° → 1.2–1.5°,
  price 3.6°; side screens, smallest label 0.56° → 0.94°, body 0.75° → 1.5°, headline 5°; desk, smallest 0.8° → 1.2°,
  body 1.7°. The smallest labels (axis and column captions) are still a little under the 1.1° aim.
- Regression: all four rooms load, all 11 screens draw, 0 console errors, looks A, B and C. 19 of 19 controls
  work through real mouse clicks (tabs, rows, level tags, chart points, ‹ ›, focus), `tools/shots.mjs` re-runs it all.
- Numbers (Look A, Investments, desktop only): draw calls 68 → 66, triangles 110,777 → 89,313, textures 59 → 58.
  Frame time 692 → 681 ms median on the cloud software renderer, which only shows "no worse". The wall's canvas is
  capped at 3200 px wide (48 px per degree) so a redraw uploads about the same as an old chart screen.
  **Headset performance: unverified.**

**Scorecard** (0–10 each; weighted total out of 100)
| Category | Baseline 1.4.2 (4eb9214) | 1.5.0 | Evidence |
|---|---|---|---|
| Readability 25% | 4 | 7.5 | Quest-density shots; measured text sizes above. Not yet seen in the headset. |
| Functionality and data 25% | 5 | 6.5 | Target layout built, duplication gone, every screen stamped, locked states honest. Still no price history; quotes are the pre-market scan only. |
| Visual realism 20% | 6 | 6 | Room unchanged apart from two props. |
| VR usability 20% | 5 | 6.5 | Bigger targets (smallest about 2° tall), tap-to-read chart, wall follows selection. Pinch not tried on the headset. |
| Performance 10% | 6 | 6 | Desktop counts slightly lower. Headset unverified. |
| **Total** | **50.5** | **66** | |
Result: **kept**. Best build so far updated.

**Honest limits.** The wall still has no real price history for candidates: nothing public carries one, and a quote
feed needs terms that allow display on a public page with no key on the site. The cleanest fix is for the Portfolio
producer to publish its stored daily prices as a read-only file next to the paper scan (Jack's call, his other app).
The "typical range" shading is a calculation from ATR, not data; if Jack or the reviewer finds it misleading, remove it.

**Handoff to the afternoon agent**
- Verified: everything under Evidence. Re-run with `node tools/shots.mjs --dir . --out <dir> --data <dir> --fonts <dir>`
  (fetch the six source files with curl first: the sandbox could reach mcdermottj639.github.io today).
- Please challenge: (1) the ATR "typical range" on the wall: useful or misleading? (2) side panels at 1.9 m wide and
  2.7 m away need a head turn of about 60°; is closer and smaller better? (3) is 0.8 m too close for the desk?
  (4) my scores, especially readability 7.5 without a headset.
- Not checked: mixed-reality arc with the new four screens (code path updated, never rendered); hand pinch; real fonts
  in the headset; the stylised (no-look) Investments room.
- Next weakness I would take: the encrypted Agentic file path (reader side: passphrase pad in the headset, WebCrypto
  AES-GCM, nothing stored), so Performance and Activity can unlock. After that, price history once a source exists.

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
