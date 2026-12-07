// Run from the repository root with Node 20+
//   npm ci --prefix tools && (cd tools && npx playwright install chromium)
//   node tools/vrcheck.mjs [--feeds /outside/repo/public-feeds] [--shots /outside/repo/results]
//   node tools/vrcheck.mjs --published production   (or --published lab)
// Published mode loads the deployed page, assets, fonts and feeds over HTTPS without replay.
// Set CHROMIUM_PATH to use an existing Chromium. --feeds replays public files by their original
// basenames. Local checks use system fonts. Keep feeds, screenshots and private data out of git.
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
const {
  values: { feeds, shots, published },
} = parseArgs({
  options: {
    feeds: { type: 'string' },
    shots: { type: 'string' },
    published: { type: 'string' },
  },
});
assert(!published || ['production', 'lab'].includes(published), '--published needs production or lab');
assert(!(published && feeds), 'Published checks always load deployed feeds');
const localBuild = published
  ? null
  : (await readFile(join(root, 'src/main.js'), 'utf8')).match(/\bBUILD_BASE\s*=\s*['"]([^'"]+)['"]/)?.[1];
assert(published || localBuild, 'Cannot determine local build');
const isLab = published ? published === 'lab' : localBuild.endsWith('-lab');
const url = 'https://mcdermottj639.github.io/Oculus/' + (isLab ? 'lab/' : '');
const base = new URL(url);
const sources = new Set([
  '/portfolio-dashboard/data/apex-paper-v29.json',
  '/portfolio-dashboard/producer/agentic-target.json',
  '/Sports-Hub/data/nfl-football-live.json',
  '/Operations-HQ/data.js',
  '/Operations-HQ/ledger.js',
  '/Operations-HQ/checks.js',
]);
const faults = new Set(),
  received = new Set();
let firstBuild;
let phase = 'startup';
if (shots) {
  assert(!(resolve(shots) + sep).startsWith(root), 'Choose a screenshot directory outside this repository');
  await mkdir(shots, { recursive: true });
}
const browser = await chromium.launch({
  proxy: !feeds && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined,
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({
    viewport: shots ? { width: 1440, height: 800 } : { width: 480, height: 300 },
    timezoneId: 'America/New_York',
    serviceWorkers: 'block',
  });
  page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => faults.add(e.stack?.split('\n').slice(0, 3).join(' ') || e.message));
  page.on('response', (r) => {
    const u = new URL(r.url());
    if (r.status() >= 400) faults.add('HTTP ' + r.status() + ' ' + u.pathname);
    if (u.origin === base.origin && r.ok()) received.add(u.pathname);
  });
  page.on('requestfailed', (r) => faults.add(r.failure().errorText + ' ' + new URL(r.url()).pathname));
  page.on('console', (m) => {
    if (m.type() === 'error') faults.add(m.text().slice(0, 180));
  });

  // Playwright serves the checkout under the matching site path in a disposable browser context.
  // Intercept all requests. The only permitted outbound requests are public app feeds in live mode.
  if (!published)
    await page.route('**/*', async (route) => {
      const u = new URL(route.request().url());
      try {
        if (route.request().method() !== 'GET') throw Error('Unexpected method');
        if (u.host === 'fonts.googleapis.com') return await route.fulfill({ contentType: 'text/css', body: '' });
        if (u.origin !== base.origin) throw Error('Unexpected host');
        if (u.pathname.startsWith(base.pathname)) {
          const file = decodeURIComponent(u.pathname.slice(base.pathname.length)) || 'index.html';
          const path = resolve(root, file);
          if (!path.startsWith(root) || !/^(index\.html$|(?:assets|src|vendor)\/)/.test(file))
            throw Error('Unexpected local path');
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
  await page.addInitScript({
    content:
      (await readFile(iwer, 'utf8')) +
      `
    window.device = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true });
    device.installRuntime({ forceInstall: true });
  `,
  });

  // Convert canvas coordinates to world coordinates using the actual mesh segments.
  // Aiming at coordinates on a flat tangent plane misses controls on a curved wall.
  await page.addInitScript(() => {
    window.panelPoint = (mesh, u, v) => {
      const n = mesh.geometry.parameters.widthSegments,
        pos = mesh.geometry.attributes.position;
      const vertex = (i) => mesh.position.clone().fromBufferAttribute(pos, i);
      const col = u * n,
        i = Math.min(n - 1, Math.floor(col)),
        j = i + n + 1;
      return mesh.localToWorld(
        vertex(i)
          .lerp(vertex(i + 1), col - i)
          .lerp(vertex(j).lerp(vertex(j + 1), col - i), v),
      );
    };
  });

  // Synchronize input with rendered frames, including software renderers that run below 1 fps.
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { polling: 50 });
  async function frames(n) {
    const start = await page.evaluate(() => __shq.renderer.info.render.frame);
    await wait((end) => __shq.renderer.info.render.frame >= end, start + n);
  }
  async function load() {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await wait(() => window.__shq?.rooms && !!__shq.live.loadedAt);
    await page.waitForLoadState('networkidle');
    const data = await page.evaluate(() => ({
      dock: __shq.state.dock,
      build: __shq.status().build,
      degraded: !__shq.rooms.real || __shq.rooms.real.degraded,
      sources: Object.fromEntries(['paper', 'agentic', 'ops', 'nfl'].map((k) => [k, __shq.live[k]?.state])),
    }));
    assert.equal(data.dock, 'invest', 'Default room');
    assert.equal(!!data.degraded, false, 'Skyline environment failed to load');
    assert.equal(data.build.endsWith('-lab'), isLab, 'Wrong build for site path');
    if (localBuild) assert.equal(data.build, localBuild);
    firstBuild ??= data.build;
    assert.equal(data.build, firstBuild, 'Build changed during the run');
    for (const path of sources) assert(received.has(path), 'Missing public feed ' + path);
    for (const [name, state] of Object.entries(data.sources)) assert.equal(state, 'ok', name + ' public feed');
    console.log(
      'Loaded',
      published ? url : 'checkout',
      data.build,
      feeds ? 'with replayed public data' : 'with fetched public data',
    );
  }
  async function enter(mode) {
    phase = mode + ' entry';
    await page.evaluate((m) => {
      device.position.set(0, m === 'vr' ? 1.2 : 1.65, 0);
      device.primaryInputMode = m === 'vr' ? 'controller' : 'hand';
      // Park the idle left ray behind the user so it cannot take the same panel's hover.
      (m === 'vr' ? device.controllers : device.hands).left.quaternion.set(0, 1, 0, 0);
    }, mode);
    await page.locator('#enter-' + mode).click();
    await wait(
      (m) => __shq.renderer.xr.isPresenting && __shq.state.mode === 'immersive-' + m && __shq.dock.mesh.visible,
      mode,
    );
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
    await page.evaluate(
      ({ id, region, dx }) => {
        const p = id === 'dock' ? __shq.dock : __shq.panels[id];
        const b = p.regions.find((r) => r.id === region);
        if (!p.mesh.visible || !b) throw Error('Missing visible target ' + id + '/' + region);
        const hand = device.primaryInputMode === 'hand';
        const input = (hand ? device.hands : device.controllers).right;
        const origin = __shq.camera.position.clone();
        origin.x += 0.12;
        origin.y -= 0.1;
        origin.z -= 0.05;
        const point = panelPoint(p.mesh, (b.x + b.w / 2) / p.W + dx, (b.y + b.h / 2) / p.H);
        const dir = point.sub(origin).normalize();
        const q = p.mesh.quaternion.clone().setFromUnitVectors(origin.clone().set(0, 0, -1), dir);
        input.position.set(origin.x, origin.y, origin.z);
        input.quaternion.set(q.x, q.y, q.z, q.w);
      },
      { id, region, dx },
    );
    if (dx) await frames(3);
    else
      await wait(
        ([id, region]) => (id === 'dock' ? __shq.dock : __shq.panels[id]).isHovered(region),
        [id, region],
      );
  }
  async function press(value) {
    await page.evaluate((v) => {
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
      const bytes = [__shq.dock, ...Object.values(__shq.panels)].reduce(
        (sum, p) => sum + 4 * p.canvas.width * p.canvas.height,
        0,
      );
      return {
        eyes: __shq.renderer.xr.getCamera().cameras.length,
        calls: render.calls,
        triangles: render.triangles,
        textures: memory.textures,
        panelRGBA_MiB: Math.round(bytes / 104857.6) / 10,
      };
    });
    assert.equal(counts.eyes, 2, 'Expected a stereo render');
    assert(counts.calls > 0 && counts.triangles > 0 && counts.textures > 0, 'Empty render');
    console.log(mode, room, JSON.stringify(counts));
    if (shots) await page.screenshot({ path: join(shots, mode + '-' + room + '.png') });
  }
  // Sample each visible panel from the calibrated eye, including the curved wall.
  // Only check panel-on-panel obstructions. Furniture and off-center views need visual review.
  async function sightlines(mode, room) {
    phase = mode + ' ' + room + ' panel overlap';
    const overlaps = await page.evaluate(async () => {
      const { Raycaster, Vector3 } = await import(new URL('vendor/three.module.js', location.href));
      const eye = __shq.camera.getWorldPosition(new Vector3()),
        ray = new Raycaster();
      const meshes = [__shq.dock, ...Object.values(__shq.panels)].map((p) => p.mesh).filter((m) => m.visible);
      const visible = (mesh, v) => mesh !== __shq.dock.mesh || __shq.state.tools || v < 0.76;
      const blocked = {};
      for (const mesh of meshes) {
        for (let x = 0; x < 32; x++)
          for (let y = 0; y < 24; y++) {
            const u = (x + 0.5) / 32,
              v = (y + 0.5) / 24;
            if (!visible(mesh, v)) continue;
            const d = panelPoint(mesh, u, v).sub(eye);
            ray.far = d.length() - 0.0001;
            ray.set(eye, d.normalize());
            const hit = ray
              .intersectObjects(meshes, false)
              .find((h) => h.object !== mesh && visible(h.object, 1 - h.uv.y))?.object;
            if (hit) {
              const key = mesh.userData.panel.id + ' behind ' + hit.userData.panel.id;
              blocked[key] = (blocked[key] || 0) + 1;
            }
          }
      }
      return blocked;
    });
    if (Object.keys(overlaps).length) {
      const detail = phase + ' ' + JSON.stringify(overlaps);
      faults.add(detail);
      console.error(detail);
    }
  }
  const panels = {
    study: ['deck', 'session'],
    sports: ['board', 'league', 'game'],
    ops: ['health', 'needs', 'today'],
    invest: ['agentic', 'hero', 'apex', 'desk'],
  };
  async function visiblePanels(expected) {
    const actual = await page.evaluate(() =>
      Object.values(__shq.panels)
        .filter((p) => p.mesh.visible && p.canvas.width > 1)
        .map((p) => p.id),
    );
    assert.deepEqual(actual.sort(), [...expected].sort(), 'Visible, drawn panels');
  }
  async function focus(mode, room) {
    const id = panels[room][0];
    await tap(id, '__focus');
    assert.equal(await page.evaluate(() => __shq.state.focus), id);
    await visiblePanels([id]);
    await sightlines(mode, room + ' focused');
    await tap(id, '__focus');
    assert.equal(await page.evaluate(() => __shq.state.focus), null);
    await visiblePanels(panels[room]);
  }
  async function study() {
    const before = await page.evaluate(() => __shq.state.study.got.size);
    await tap('deck', 'flip');
    assert.equal(await page.evaluate(() => __shq.state.study.flipped), true, 'Reveal answer');
    await tap('deck', 'again');
    assert.equal(await page.evaluate(() => __shq.state.study.missed.size), 1, 'Record missed card');
    await tap('deck', 'missed-only');
    await tap('deck', 'flip');
    await tap('deck', 'got');
    assert.equal(await page.evaluate(() => __shq.state.study.got.size), before + 1, 'Grade card');
    assert.equal(await page.evaluate(() => __shq.state.study.missed.size), 0, 'Clear missed card');
    await tap('deck', 'all-cards');
    await tap('session', 'timer-10');
    assert.equal(await page.evaluate(() => __shq.state.timer.left), 600, '10-minute study timer');
    await tap('session', 'timer');
    assert.equal(await page.evaluate(() => __shq.state.timer.running), true, 'Start timer');
    await tap('session', 'timer-reset');
    assert.equal(await page.evaluate(() => __shq.state.timer.running), false, 'Reset timer');
  }
  async function sports() {
    // A championship week may contain only one matchup. Exercise the week
    // navigator when available before choosing a different game.
    if (await page.evaluate(() => __shq.panels.league.regions.some((r) => r.id === 'prev-week'))) {
      const week = await page.evaluate(() => __shq.state.sportsWeek);
      await tap('league', 'prev-week');
      assert.notEqual(await page.evaluate(() => __shq.state.sportsWeek), week, 'Previous week');
    }
    // The newest game can be alone on the final page of a 13-game week.
    // Traverse visible controls exactly as a wearer would. A single-game
    // playoff week may require going back another week as well.
    let previous, choice;
    for (let attempt = 0; attempt < 8; attempt++) {
      const list = await page.evaluate(() => ({
        game: __shq.state.game,
        ids: __shq.panels.league.regions.map((r) => r.id),
      }));
      previous = list.game;
      choice = list.ids.find((id) => id.startsWith('game-') && id !== 'game-' + previous);
      if (choice) break;
      const step = ['league-prev', 'league-next', 'prev-week', 'next-week'].find((id) => list.ids.includes(id));
      if (!step) break;
      console.log('Sports selection via', step);
      await tap('league', step);
    }
    assert(choice, 'No alternative Sports matchup reachable');
    await tap('league', choice);
    const selected = await page.evaluate(() => __shq.state.game);
    assert.notEqual(selected, previous, 'Select another matchup');
    assert.equal('game-' + selected, choice, 'Matchup selection');
  }
  async function ops() {
    // Choose an area with actual tasks, independent of today's pass/fail mix.
    const area = await page.evaluate(() => __shq.live.ops.data.areas.slice(0, 6).findIndex((a) => a.tasks.length));
    assert(area >= 0, 'Need an Operations area with tasks');
    await tap('health', 'area-' + area);
    await tap('health', 'task-0');
    await tap('health', 'task-back');
    await tap('health', 'tasks-back');
    assert(
      await page.evaluate(() => __shq.panels.health.regions.some((r) => r.id === 'area-0')),
      'Return to Operations overview',
    );
  }
  async function invest() {
    const row = await page.evaluate(
      () =>
        __shq.panels.agentic.regions.find(
          (r) => /^(alloc|target)-/.test(r.id) && !r.id.endsWith('-' + __shq.state.sel?.id),
        )?.id,
    );
    assert(row, 'No alternate Agentic target');
    await tap('agentic', row);
    const sel = await page.evaluate(() => __shq.state.sel);
    assert.equal(sel.kind, 'agentic');
    assert.equal(sel.id, row.slice(row.indexOf('-') + 1), 'Selected investment');
  }
  const exercise = { study, sports, ops, invest };
  const pose = () => page.evaluate(() => __shq.panels.agentic.mesh.position.toArray());
  const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const saved = {};
  await load();
  for (const mode of ['vr', 'ar']) {
    await enter(mode);
    for (const room of ['study', 'sports', 'ops', 'invest']) {
      await tap('dock', 'zone-' + room);
      await wait((id) => __shq.state.dock === id, room);
      await visiblePanels(panels[room]);
      await measure(mode, room);
      await sightlines(mode, room);
      await focus(mode, room);
      await exercise[room]();
      console.log('PASS', mode, room, 'focus and controls');
    }
    const before = await pose();
    await aim('agentic', '__grab');
    await press(1);
    await frames(3);
    await aim('agentic', '__grab', -0.1);
    await press(0);
    await frames(3);
    saved[mode] = await pose();
    assert(distance(before, saved[mode]) > 0.02, 'Panel did not move');
    await tap('dock', 'layout');
    await tap('dock', 'reset');
    assert(distance(await pose(), before) < 0.005, 'Reset did not restore the starting position');
    await tap('dock', 'undo');
    assert(distance(await pose(), saved[mode]) < 0.005, 'Undo did not restore the moved position');
    await tap('dock', 'layout');
    await tap('dock', 'exit');
    console.log(
      'PASS',
      mode,
      mode === 'vr' ? 'seated trigger' : 'standing pinch',
      'height, navigation, focus, move, reset, undo, exit',
    );
  }
  // A fresh page must restore each mode independently. Re-enter both using normal buttons.
  phase = 'reload';
  const graded = await page.evaluate(() => __shq.state.study.got.size);
  await load();
  assert.equal(await page.evaluate(() => __shq.state.study.got.size), graded, 'Study grades must survive reload');
  for (const mode of ['vr', 'ar']) {
    await enter(mode);
    assert(distance(await pose(), saved[mode]) < 0.005, mode + ' did not restore panel position');
    await tap('dock', 'exit');
    console.log('PASS', mode, 're-entry and layout restoration after reload');
  }
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('shq.')));
  assert(
    keys.length && keys.every((k) => k.startsWith('shq.lab.') === isLab),
    'Local storage leaked across builds',
  );
  assert(!faults.size, 'Browser errors or overlapping panels');
  console.log(
    'PASS Quest 3 emulation, centered panel sightlines and storage isolation. Physical headset checks still required.',
  );
} catch (error) {
  console.error('FAIL during', phase, error.message, [...faults].slice(0, 4));
  process.exitCode = 1;
} finally {
  await browser.close();
}
