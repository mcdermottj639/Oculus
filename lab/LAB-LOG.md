# Lab log

Running record of every lab experiment, failures included. Newest first. One entry per experiment:
what was tried, the evidence (screenshots from fixed camera angles, numbers), and whether it was kept.
Anything not measured on the Quest itself is marked "desktop only".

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
