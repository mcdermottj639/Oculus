# Lab log

Running record of every lab experiment, failures included. Newest first. One entry per experiment:
what was tried, the evidence (screenshots from fixed camera angles, numbers), and whether it was kept.
Anything not measured on the Quest itself is marked "desktop only".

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
