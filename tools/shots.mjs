// Lab evidence harness: fixed-camera screenshots, regression check and renderer numbers for one build.
//   node tools/shots.mjs --dir <site folder> --out <folder for PNGs> [--data <folder>] [--fonts <folder>] [--look a]
// --data: a folder holding copies of the live source files (apex-paper-v29.json, agentic-target.json,
//   nfl-football-live.json, data.js, ledger.js, checks.js) fetched outside the repo. They are replayed to the page
//   with page.route, never committed. Without it the data screens show "Couldn't load".
// --fonts: optional folder with fonts.css + map.txt ("url file" per line) so the page's web fonts load offline.
// "q-" shots use a narrow field of view that puts about 25 pixels per degree on screen, the Quest 3's centre density,
// so text can be judged at the size the headset would actually resolve it.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const DIR = path.resolve(arg('dir', '.')), OUT = path.resolve(arg('out', 'shots')), DATA = arg('data'), FONTS = arg('fonts'), LOOK = arg('look', 'a');
const W = 1280, H = 800, QUEST_PPD = 25;
const QFOV = H / QUEST_PPD; // vertical degrees that give 25 px per degree at this window height
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let f = path.join(DIR, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(DIR)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));

const fontMap = {};
if (FONTS) for (const l of fs.readFileSync(path.join(FONTS, 'map.txt'), 'utf8').trim().split('\n')) { const [u, f] = l.split(' '); fontMap[u] = f; }
await page.route(/fonts\.(googleapis|gstatic)\.com/, route => {
  const u = route.request().url();
  if (!FONTS) return route.abort();
  if (u.includes('googleapis')) return route.fulfill({ contentType: 'text/css', body: fs.readFileSync(path.join(FONTS, 'fonts.css')) });
  return fontMap[u] ? route.fulfill({ contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(FONTS, fontMap[u])) }) : route.abort();
});
await page.route(/mcdermottj639\.github\.io/, route => {
  const name = path.basename(new URL(route.request().url()).pathname);
  const f = DATA && path.join(DATA, name);
  if (!f || !fs.existsSync(f)) return route.abort();
  route.fulfill({ contentType: name.endsWith('.json') ? 'application/json' : 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) });
});

await page.goto(`${base}?look=${LOOK}`);
await page.waitForFunction(() => window.__shq?.status().built && !window.__shq.status().busy, null, { timeout: 120000 });
await page.waitForTimeout(6000); // textures, fonts, the other looks preloading

const frame = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
async function shot(name, { yaw = 0, pitch = -0.08, fov = 70 } = {}) {
  await page.evaluate(([y, p, f]) => { const s = window.__shq; s.view(y, p); if (s.camera) { s.camera.fov = f; s.camera.updateProjectionMatrix(); } }, [yaw, pitch, fov]);
  await page.waitForTimeout(500); await frame();
  await page.screenshot({ path: path.join(OUT, name + '.png') });
}
const settle = async (ms = 1200) => { await page.waitForTimeout(ms); await frame(); };

// Investments: wide views, then Quest-density views of each screen from the seat
await shot('invest-front'); await shot('invest-left', { yaw: 0.95 }); await shot('invest-right', { yaw: -0.95 }); await shot('invest-desk', { pitch: -0.8 });
await shot('q-invest-hero', { fov: QFOV, pitch: 0.21 });
await shot('q-invest-hero-l', { fov: QFOV, yaw: 0.36, pitch: 0.21 }); await shot('q-invest-hero-r', { fov: QFOV, yaw: -0.36, pitch: 0.21 });
await shot('q-invest-left', { fov: QFOV, yaw: 1.02, pitch: 0.19 }); await shot('q-invest-right', { fov: QFOV, yaw: -1.02, pitch: 0.19 });
await shot('q-invest-desk', { fov: QFOV, pitch: -0.42 });

// Desktop controls: a real mouse click on a screen's tappable region (projected from the 3D scene to the window),
// so every state below is reached the way a person reaches it, not by setting state directly.
const controls = [];
async function click(panelId, regionId) {
  const pt = await page.evaluate(([pid, rid]) => {
    const s = window.__shq, p = s.panels[pid], r = p?.regions.find(q => q.id === rid);
    if (!r || !s.camera) return null;
    const u = (r.x + r.w / 2) / p.W, v = (r.y + r.h / 2) / p.H;
    let x = (u - 0.5) * p.w, y = (0.5 - v) * p.h, z = 0;
    if (p.curve) { const rr = p.w / p.curve, a = x / rr; x = rr * Math.sin(a); z = rr * (1 - Math.cos(a)); }
    const w = p.mesh.localToWorld(s.camera.position.clone().set(x, y, z)).project(s.camera);
    return { x: (w.x + 1) / 2 * innerWidth, y: (1 - w.y) / 2 * innerHeight };
  }, [panelId, regionId]);
  const ok = !!pt && pt.x > 0 && pt.x < W && pt.y > 0 && pt.y < H;
  if (ok) { await page.mouse.move(pt.x, pt.y); await page.waitForTimeout(150); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(350); await frame(); }
  controls.push({ panel: panelId, region: regionId, clicked: ok, sel: await page.evaluate(() => JSON.stringify([window.__shq.state.sel, window.__shq.state.tab, window.__shq.state.level, window.__shq.state.focus])) });
  return ok;
}
const aim = (yaw, pitch, fov = QFOV) => page.evaluate(([y, p, f]) => { const s = window.__shq; s.view(y, p); s.camera.fov = f; s.camera.updateProjectionMatrix(); s.camera.updateMatrixWorld(true); }, [yaw, pitch, fov]).then(() => frame());
if (await page.evaluate(() => !!window.__shq.panels.hero)) {
  const L = [1.02, 0.19], R = [-1.02, 0.19], HERO = [0, 0.21], DESK = [0, -0.42];
  await aim(...HERO); await click('hero', 'lv-stop'); await shot('q-hero-stop-tapped', { fov: QFOV, yaw: -0.2, pitch: 0.21 });
  await aim(...HERO); await click('hero', 'a10'); await shot('q-hero-point-tapped', { fov: QFOV, pitch: 0.21 });
  await aim(...HERO, 70); await click('hero', 'next'); await shot('hero-next', { pitch: 0.1 });
  await aim(...L); await click('apex', 'tab-apex-positions'); await shot('q-apex-positions', { fov: QFOV, yaw: L[0], pitch: 0.1 });
  await aim(L[0], 0.1); await click('apex', 'pos-HHH0'); await shot('hero-position', { pitch: 0.1 }); await shot('q-hero-position', { fov: QFOV, yaw: -0.12, pitch: 0.21 });
  await aim(...HERO); await click('hero', 'd1'); await shot('q-hero-day-tapped', { fov: QFOV, yaw: -0.12, pitch: 0.21 });
  await aim(...L); await click('apex', 'tab-apex-perf'); await shot('q-apex-perf', { fov: QFOV, yaw: L[0], pitch: 0.1 });
  await aim(...L); await click('apex', 'tab-apex-risk'); await shot('q-apex-risk', { fov: QFOV, yaw: L[0], pitch: 0.1 });
  await aim(...L); await click('apex', 'tab-apex-radar'); await shot('q-apex-radar', { fov: QFOV, yaw: L[0], pitch: 0.1 });
  await aim(...R); await shot('q-agentic-alloc', { fov: QFOV, yaw: R[0], pitch: 0.1 });
  await aim(...R); await click('agentic', 'tab-agentic-targets'); await shot('q-agentic-targets', { fov: QFOV, yaw: R[0], pitch: 0.1 });
  await aim(R[0], 0.1); await click('agentic', 'tg-META'); await shot('hero-agentic', { pitch: 0.1 }); await shot('q-hero-agentic', { fov: QFOV, yaw: -0.12, pitch: 0.21 });
  await aim(...DESK); await shot('q-desk-agentic', { fov: QFOV, pitch: -0.42 });
  await aim(...DESK, 70); await click('desk', 'tab-desk-research'); await shot('desk-research', { pitch: -0.5 });
  await aim(...DESK, 70); await click('desk', 'tab-desk-trades'); await shot('desk-trades', { pitch: -0.5 });
  await aim(...R); await click('agentic', 'tab-agentic-perf'); await shot('q-agentic-locked', { fov: QFOV, yaw: R[0], pitch: 0.1 });
  await aim(...R); await click('agentic', 'tab-agentic-alloc');
  await aim(...HERO, 70); await click('hero', '__focus'); await settle(900); await shot('hero-focused');
  await click('hero', '__focus'); await settle(900);
  // back to the opening state for the numbers below
  await aim(...L); await click('apex', 'radar-ECO'); await aim(...DESK, 70); await click('desk', 'tab-desk-analyze');
}

// numbers for the Investments room (desktop software renderer: comparable between builds, not a headset figure)
const perf = await page.evaluate(async () => {
  const s = window.__shq; if (!s.renderer) return null;
  s.view(0, -0.08); s.camera.fov = 70; s.camera.updateProjectionMatrix();
  const t = []; let last = performance.now();
  await new Promise(done => { let n = 0; const step = () => { const now = performance.now(); t.push(now - last); last = now; if (++n < 90) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
  t.sort((a, b) => a - b);
  const i = s.renderer.info;
  return { frameMsMedian: +t[45].toFixed(1), frameMsP90: +t[81].toFixed(1), calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries };
});

// regression: every room loads and every screen draws something
const rooms = {};
for (const zone of ['ops', 'sports', 'study', 'invest']) {
  await page.evaluate(z => window.__shq.setDock(z), zone); await settle();
  await shot('room-' + zone);
  rooms[zone] = await page.evaluate(() => {
    const s = window.__shq, out = {};
    for (const [id, p] of Object.entries(s.panels)) {
      if (!p.mesh.visible) continue;
      const d = p.ctx.getImageData(0, 0, p.canvas.width, p.canvas.height).data; let lit = 0;
      for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i + 1] + d[i + 2] > 300) lit++;
      out[id] = { regions: p.regions.length, litSamples: lit };
    }
    return out;
  });
}
// desktop controls: click a tappable region on each Investments screen through the real mouse path, and focus one
const clicks = await page.evaluate(() => {
  const s = window.__shq, out = {};
  for (const [id, p] of Object.entries(s.panels)) if (p.mesh.visible) out[id] = p.regions.filter(r => !r.id.startsWith('__')).map(r => r.id);
  return out;
});
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ look: LOOK, status: await page.evaluate(() => window.__shq.status()), perf, rooms, controls, clicks, errors }, null, 1));
console.log(JSON.stringify({ perf, rooms, controls, errors: errors.slice(0, 12), nErrors: errors.length }, null, 1));
await browser.close(); server.close();
