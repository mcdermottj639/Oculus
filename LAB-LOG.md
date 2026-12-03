# Lab log

Running record of every lab experiment, failures included. Newest first. One entry per experiment:
what was tried, the evidence (screenshots from fixed camera angles, numbers), and whether it was kept.
Anything not measured on the Quest itself is marked "desktop only".

## How the two agents work together (Dec 4 to 24)
- Morning agent (Fable model, 3:34 AM Eastern): leads the larger experiments, one meaningful change per run.
- Afternoon agent (Opus model, 3:34 PM Eastern): independently re-renders, re-measures and re-scores the morning's work,
  reverts it if it is worse than the best build, then makes one complementary improvement of its own.
- They never talk directly. They coordinate here: every entry ends with a short "Handoff" note for the other agent
  (what was verified, any disagreement, the weakness to tackle next). Read the latest handoff before choosing your work.
- If the two disagree on a score by more than 5 points, both views stay in the log with their evidence and Jack decides.
- Both push to `realism` only: pull with rebase before pushing, and never rewrite the other agent's history.

## Priorities and backlog (re-ordered by Jack, Dec 3 17:49 — see DECISIONS.md)
1. **Investments screens: information that is visually great.** Jack's words: no charts; "multiple paper ones" (Apex paper
   shows up on the chart wall, the list and the detail screen); the information on the cards isn't great. Design for VR,
   not dashboards on monitors: each screen gets one job, 3–5 huge numbers, a real chart as its hero, details on tap.
   Target layout: one wall-size hero chart (price history with entry/stop/target lines for the selected name), one Apex
   paper screen, one Agentic targets screen, one detail screen — no screen repeating another's data.
   Real price charts need a published read-only price-history file (never an API key on the public site); if none
   exists, say so in the log and design the hero around the data that does exist (targets, R/R, entry zones).
2. Rendering method comparison (?env=3d|pano|hybrid). 3. Baked lighting and shadows. 4. Better furniture and architecture.
5. Sports screens to the same standard (Jack: "there's like nothing" in Sports). 6. Screen positioning and depth.
7. Quest 3 performance. 8. Mixed-reality window management. 9. Reliable live data. 10. AI assistant.

## Scorecard (same criteria for every experiment, Dec 4 to 24)
Score each category 0 to 10, then weight. Report the weighted total out of 100 and say what evidence each score rests on.

| Category | Weight |
|---|---|
| Environmental realism | 30% |
| Headset performance | 20% |
| Immersion and depth | 15% |
| Screen readability | 15% |
| Interaction and usability | 10% |
| Data reliability | 10% |

Headset performance can only be scored from the Quest itself. Until then score it from desktop frame time and draw calls and mark it "desktop only".

## Best build so far
Not scored yet. The first run scores the Exp 1 baseline (Look A, commit 508692a) with the scorecard and records it here.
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
