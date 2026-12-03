# Spatial HQ

Jack's personal spatial workspace for his apps, built for the Meta Quest 3 and any WebXR headset.
The plan doc (Claude Docs, "Spatial HQ Plan") is the only spec. Check it before changing scope.

## Stack
- Static site, no build step: `index.html` + ES modules in `src/`, three.js 0.160.0 vendored in `vendor/` and loaded through an import map (no CDN scripts).
- Served by GitHub Pages from the `gh-pages` branch at https://mcdermottj639.github.io/Oculus/. Ship = push `main`, then `git push origin main:gh-pages`. WebXR needs HTTPS, which Pages provides.
- `src/panel.js` draws each panel on a 2D canvas used as a texture; hit tests map ray UVs back to canvas regions.
- `src/content.js` holds all V1 content. Everything there is sample data except app links and the FP513 study cards.
- `src/main.js` is the scene, input (controllers, hand pinch, mouse), layout save, modes and the headset test log.

## Records
- `DECISIONS.md` holds architecture and security decisions. Add to it when one is made.
- Bump `BUILD` in `src/main.js` on every release; test rows record it.

## Rules
- Read only. Never write to Jack's other apps or accounts from here.
- No account numbers, sign-ins or secrets in this public repo. Real investment data arrives in V2 only after Jack approves the source.
- Every control must work with a hand pinch and a controller.
- Keep the desktop preview working: it is the fallback and the quick test.
- Check: `node --check src/*.js`, then load `index.html` over a local server and confirm no console errors.
