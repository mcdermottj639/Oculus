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

## Priorities and backlog
1. Rendering method comparison (?env=3d|pano|hybrid): modelled 3D, true 360° photo, or hybrid. See "Next" below.
2. Baked lighting and shadows (lightmaps) · 3. Better furniture and architecture assets · 4. Screen positioning and depth ·
5. Text sharpness · 6. Quest 3 performance · 7. Mixed-reality window management · 8. Interactive candlestick charts
(needs a published read-only price-history file; never an API key on the public site) · 9. Reliable live data · 10. AI assistant.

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
