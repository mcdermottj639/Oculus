// Run from the repository root with Node 20+
//   npm ci --prefix tools && (cd tools && npx playwright install chromium)
//   node tools/vrcheck.mjs [--feeds /outside/repo/public-feeds] [--shots /outside/repo/results]
// Set CHROMIUM_PATH to use an existing Chromium. --feeds replays public files by their original
// basenames. Web fonts use system fallbacks. Keep feeds, screenshots and private data out of git.
// This checks behavior and counts rendered work. Only physical hardware can verify frame rate,
// tracking quality, passthrough, clarity and comfort.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const { values: { feeds, shots } } = parseArgs({ options: {
  feeds: { type: 'string' }, shots: { type: 'string' },
} });
// Exercise the production storage keys when testing a release checkout.
const main = await readFile(join(root, 'src/main.js'), 'utf8');
const isLab = /const BUILD_BASE = '[^']*-lab'/.test(main);
const url = 'https://mcdermottj639.github.io/Oculus/' + (isLab ? 'lab/' : '');
const base = new URL(url);
const sources = new Set([
  '/portfolio-dashboard/data/apex-paper-v29.json',
  '/portfolio-dashboard/producer/agentic-target.json',
  '/Sports-Hub/data/nfl-football-live.json',
  '/Operations-HQ/data.js', '/Operations-HQ/ledger.js', '/Operations-HQ/checks.js',
]);
const faults = new Set();
let phase = 'startup';
if (shots) {
  assert(!(resolve(shots) + sep).startsWith(root), 'Choose a screenshot directory outside this repository');
  await mkdir(shots, { recursive: true });
}
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({
    viewport: shots ? { width: 1440, height: 800 } : { width: 640, height: 400 },
    timezoneId: 'America/New_York', serviceWorkers: 'block',
  });
  page.setDefaultTimeout(90000);
  page.on('pageerror', e => faults.add(e.stack?.split('\n').slice(0, 3).join(' ') || e.message));
  page.on('response', r => { if (r.status() >= 400) faults.add('HTTP ' + r.status() + ' ' + new URL(r.url()).pathname); });
  page.on('console', m => { if (m.type() === 'error') faults.add(m.text().slice(0, 180)); });

  // Playwright serves the checkout under the matching site path in a disposable browser context.
  // Intercept all requests. The only permitted outbound requests are public app feeds in live mode.
  await page.route('**/*', async route => {
    const u = new URL(route.request().url());
    try {
      if (route.request().method() !== 'GET') throw Error('Unexpected method');
      if (u.host === 'fonts.googleapis.com') return await route.fulfill({ contentType: 'text/css', body: '' });
      if (u.origin !== base.origin) throw Error('Unexpected host');
      if (u.pathname.startsWith(base.pathname)) {
        const file = decodeURIComponent(u.pathname.slice(base.pathname.length)) || 'index.html';
        const path = resolve(root, file);
        if (!path.startsWith(root) || !/^(index\.html$|(?:assets|src|vendor)\/)/.test(file)) throw Error('Unexpected local path');
        return await route.fulfill({ path });
      }
      if (!sources.has(u.pathname)) throw Error('Unexpected source');
      if (!feeds) return await route.continue();
      return await route.fulfill({ path: join(feeds, basename(u.pathname)) });
    } catch (e) {
      faults.add((e.code || e.message) + ' ' + u.pathname);
      await route.abort().catch(() => {});
    }
  });
  const iwer = join(dirname(require.resolve('iwer/package.json')), 'build/iwer.min.js');
  await page.addInitScript({ content: (await readFile(iwer, 'utf8')) + `
    window.device = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true });
    device.installRuntime({ forceInstall: true });
  ` });

  // Synchronize input with rendered frames, including software renderers that run below 1 fps.
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { polling: 50 });
  async function frames(n) {
    const start = await page.evaluate(() => __shq.renderer.info.render.frame);
    await wait(end => __shq.renderer.info.render.frame >= end, start + n);
  }
  async function load() {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await wait(() => window.__shq?.rooms && !!__shq.live.loadedAt);
    const data = await page.evaluate(() => ({
      dock: __shq.state.dock, build: __shq.status().build,
      sources: Object.fromEntries(['paper', 'agentic', 'ops', 'nfl'].map(k => [k, __shq.live[k]?.state])),
    }));
    assert.equal(data.dock, 'invest', 'Default room');
    for (const [name, state] of Object.entries(data.sources)) assert.equal(state, 'ok', name + ' public feed');
    console.log('Loaded', data.build, feeds ? 'with replayed public data' : 'with fetched public data');
  }
  async function enter(mode) {
    phase = mode + ' entry';
    await page.evaluate(m => {
      device.position.set(0, m === 'vr' ? 1.2 : 1.65, 0);
      device.primaryInputMode = m === 'vr' ? 'controller' : 'hand';
      // Park the idle left ray behind the user so it cannot take the same panel's hover.
      (m === 'vr' ? device.controllers : device.hands).left.quaternion.set(0, 1, 0, 0);
    }, mode);
    await page.locator('#enter-' + mode).click();
    await wait(m => __shq.renderer.xr.isPresenting && __shq.state.mode === 'immersive-' + m && __shq.dock.mesh.visible, mode);
    await frames(12); // allow initial floor calibration and world transforms to settle
    assert.equal(await page.evaluate(() => __shq.rooms.root.visible), mode === 'vr', 'Room visibility');
    const heights = await page.evaluate(() => {
      const v = __shq.camera.position.clone();
      return [__shq.rooms.root.getWorldPosition(v).y, __shq.dock.mesh.parent.getWorldPosition(v).y];
    });
    assert(Math.abs(heights[0]) < 0.005, 'Room floor moved during calibration');
    assert(Math.abs(heights[1] - (mode === 'vr' ? 0 : 0.45)) < 0.005, 'Panel height did not follow eye height');
  }
  // Aim at the center of the actual panel hit region, then operate IWER's input.
  // No synthetic click handlers or direct app actions are used inside XR.
  async function aim(id, region, dx = 0) {
    phase = 'aim ' + id + '/' + region;
    await page.evaluate(({ id, region, dx }) => {
      const p = id === 'dock' ? __shq.dock : __shq.panels[id];
      const b = p.regions.find(r => r.id === region);
      if (!p.mesh.visible || !b) throw Error('Missing visible target ' + id + '/' + region);
      const hand = device.primaryInputMode === 'hand';
      const input = (hand ? device.hands : device.controllers).right;
      const origin = __shq.camera.position.clone();
      origin.x += 0.12; origin.y -= 0.10; origin.z -= 0.05;
      const point = origin.clone().set(((b.x + b.w / 2) / p.W - 0.5 + dx) * p.w,
        (0.5 - (b.y + b.h / 2) / p.H) * p.h, 0);
      const dir = p.mesh.localToWorld(point).sub(origin).normalize();
      const q = p.mesh.quaternion.clone().setFromUnitVectors(origin.clone().set(0, 0, -1), dir);
      input.position.set(origin.x, origin.y, origin.z);
      input.quaternion.set(q.x, q.y, q.z, q.w);
    }, { id, region, dx });
    if (dx) await frames(3);
    else await wait(([id, region]) => (id === 'dock' ? __shq.dock : __shq.panels[id]).isHovered(region), [id, region]);
  }
  async function press(value) {
    await page.evaluate(v => {
      if (device.primaryInputMode === 'hand') device.hands.right.updatePinchValue(v);
      else device.controllers.right.updateButtonValue('trigger', v);
    }, value);
  }
  async function tap(id, region) {
    await aim(id, region);
    await press(1);
    if (region === 'exit') {
      await wait(() => !__shq.renderer.xr.isPresenting && !__shq.state.mode);
      await press(0);
    } else {
      await frames(2);
      await press(0);
      await frames(2);
    }
  }
  async function measure(mode, room) {
    const counts = await page.evaluate(() => {
      const { render, memory } = __shq.renderer.info;
      return { calls: render.calls, triangles: render.triangles, textures: memory.textures };
    });
    assert(counts.calls > 0 && counts.triangles > 0 && counts.textures > 0, 'Empty render');
    console.log(mode, room, JSON.stringify(counts));
    if (shots) await page.screenshot({ path: join(shots, mode + '-' + room + '.png') });
  }
  // Sample each visible panel from the calibrated eye, including the curved wall.
  // Only check panel-on-panel obstructions. Furniture and off-center views need visual review.
  async function sightlines() {
    phase = 'Investments panel overlap';
    await page.evaluate(async () => {
      const { Raycaster, Vector3 } = await import(new URL('vendor/three.module.js', location.href));
      const eye = __shq.camera.getWorldPosition(new Vector3()), ray = new Raycaster();
      const meshes = [__shq.dock, ...Object.values(__shq.panels)].map(p => p.mesh).filter(m => m.visible);
      for (const mesh of meshes) {
        const { widthSegments: n } = mesh.geometry.parameters;
        const pos = mesh.geometry.attributes.position;
        const v = i => new Vector3().fromBufferAttribute(pos, i);
        for (let x = 0; x < 32; x++) for (let y = 0; y < 24; y++) {
          const u = (x + 0.5) / 32 * n, i = Math.floor(u), j = i + n + 1;
          const point = v(i).lerp(v(i + 1), u - i).lerp(v(j).lerp(v(j + 1), u - i), (y + 0.5) / 24);
          ray.set(eye, mesh.localToWorld(point).sub(eye).normalize());
          const hit = ray.intersectObjects(meshes, false)[0]?.object;
          if (hit !== mesh) throw Error(mesh.userData.panel.id + ' blocked by ' + (hit?.userData.panel.id || 'missing hit'));
        }
      }
    });
  }
  const pose = () => page.evaluate(() => __shq.panels.agentic.mesh.position.toArray());
  const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const saved = {};
  await load();
  for (const mode of ['vr', 'ar']) {
    await enter(mode);
    for (const room of ['study', 'sports', 'ops', 'invest']) {
      await tap('dock', 'zone-' + room);
      await wait(id => __shq.state.dock === id, room);
      await measure(mode, room);
    }
    await sightlines();
    for (const focused of [true, false]) {
      await tap('agentic', '__focus');
      await wait(on => (__shq.state.focus === 'agentic') === on &&
        __shq.panels.agentic.mesh.visible && ['hero', 'desk', 'apex'].every(k => __shq.panels[k].mesh.visible === !on), focused);
      await wait(() => {
        const p = __shq.panels.agentic;
        return p.mesh.position.distanceTo(p.goal.p) < 0.002 && p.mesh.quaternion.angleTo(p.goal.q) < 0.003;
      });
      if (focused) await sightlines();
    }
    const before = await pose();
    await aim('agentic', '__grab');
    await press(1); await frames(3);
    await aim('agentic', '__grab', -0.1);
    await press(0); await frames(3);
    saved[mode] = await pose();
    assert(distance(before, saved[mode]) > 0.02, 'Panel did not move');
    await tap('dock', 'layout');
    await tap('dock', 'reset');
    assert(distance(await pose(), before) < 0.005, 'Reset did not restore the starting position');
    await tap('dock', 'undo');
    assert(distance(await pose(), saved[mode]) < 0.005, 'Undo did not restore the moved position');
    await tap('dock', 'layout');
    await tap('dock', 'exit');
    console.log('PASS', mode, mode === 'vr' ? 'seated trigger' : 'standing pinch', 'height, navigation, focus, move, reset, undo, exit');
  }
  // A fresh page must restore each mode independently. Re-enter both using normal buttons.
  phase = 'reload';
  await load();
  for (const mode of ['vr', 'ar']) {
    await enter(mode);
    assert(distance(await pose(), saved[mode]) < 0.005, mode + ' did not restore panel position');
    await tap('dock', 'exit');
    console.log('PASS', mode, 're-entry and layout restoration after reload');
  }
  assert(!faults.size, 'Browser errors');
  console.log('PASS Quest 3 emulation. Physical headset checks still required.');
} catch (error) {
  console.error('FAIL during', phase, error.message, [...faults].slice(0, 4));
  process.exitCode = 1;
} finally {
  await browser.close();
}
