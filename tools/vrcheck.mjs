// Run from the repository root with Node 20+
//   npm ci --prefix tools && (cd tools && npx playwright install chromium)
//   node tools/vrcheck.mjs [--feeds /outside/repo/public-feeds] [--shots /outside/repo/results]
//   node tools/vrcheck.mjs --published production   (or --published lab)
//   node tools/vrcheck.mjs --sports-only [--feeds /outside/repo/public-feeds [--espn /outside/repo/espn]]
// --feeds simulates outages for optional Sports providers. --espn adds ESPN replay files named
// {nfl,mlb,nba,college-football,mens-college-basketball}-{board,stand}.json, phisched.json and
// bossched.json. Use a current scoreboard capture to exercise the Today game picker.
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
  values: { feeds, shots, published, espn, 'sports-only': sportsOnly },
} = parseArgs({
  options: {
    feeds: { type: 'string' },
    shots: { type: 'string' },
    espn: { type: 'string' },
    'sports-only': { type: 'boolean' },
    published: { type: 'string' },
  },
});
assert(!published || ['production', 'lab'].includes(published), '--published needs production or lab');
assert(!(published && feeds), 'Published checks always load deployed feeds');
assert(!espn || feeds, '--espn requires --feeds');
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
const leagues = { nfl: 'nfl', nba: 'nba', mlb: 'mlb', cfb: 'college-football', cbb: 'mens-college-basketball' };
const outages = new Map(),
  verifiedFallback = new Set();
function optionalSource(u) {
  if (u.origin === base.origin) {
    if (u.pathname === '/CFP-Study-Lab/') return 'courses';
    if (u.pathname === '/League-History/season/current.json') return 'club';
    if (u.pathname === '/League-History/history.js') return 'history';
    if (/^\/Sports-Hub\/(supabase-config\.js|data\/(nfl-football|nba|cbb)-validation\.json)$/.test(u.pathname))
      return 'models';
  }
  if (u.hostname.endsWith('.supabase.co') && u.pathname === '/rest/v1/ai_predictions') return 'models';
  if (u.origin !== 'https://site.api.espn.com') return;
  const m = u.pathname.match(
    /^\/apis\/(?:site\/)?v2\/sports\/(?:football|basketball|baseball)\/([^/]+)\/(scoreboard|standings|teams\/(phi|bos|\d+)\/schedule)$/,
  );
  if (!m || !Object.values(leagues).includes(m[1])) return;
  if (u.searchParams.has('season') && /^\d+$/.test(m[3])) return 'comparison';
  if (/^\d+$/.test(m[3])) return m[1] + '-team-' + m[3];
  return m[3] ? m[3] + 'sched' : m[1] + (m[2] === 'scoreboard' ? '-board' : '-stand');
}
// Derive the expected ranked slates independently from raw ESPN responses.
// No app parsing or filters are reused. Standings are intentionally unfiltered.
const rankedBoards = new Map();
const eastern = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
function rankedIds(raw, day) {
  return raw.events
    .filter((e) => {
      const game = e.competitions?.[0],
        date = Date.parse(game?.date || e.date);
      return (
        Number.isFinite(date) &&
        (!day || eastern.format(date).replaceAll('-', '') === day) &&
        game?.competitors?.some((c) => {
          const rank = Number(c.curatedRank?.current);
          return Number.isInteger(rank) && rank >= 1 && rank <= 25;
        })
      );
    })
    .map((e) => String(e.id))
    .sort();
}
function fallback(key) {
  assert(outages.has(key), 'App showed unavailable data without an observed outage for ' + key);
  verifiedFallback.add(key);
}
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
    const key = optionalSource(u);
    if (r.ok() && /^(college-football|mens-college-basketball)-(board|team-\d+)$/.test(key)) {
      const day = u.searchParams.get('dates') || '';
      rankedBoards.set(
        key + day,
        r
          .json()
          .then((raw) => rankedIds(raw, day))
          .catch(() => null),
      );
    }
    if (key && (r.status() === 429 || r.status() >= 500)) outages.set(key, 'HTTP ' + r.status());
    else if (r.status() >= 400) faults.add('HTTP ' + r.status() + ' ' + u.pathname);
    if (u.origin === base.origin && r.ok()) received.add(u.pathname);
  });
  page.on('requestfailed', (r) => {
    const u = new URL(r.url()),
      key = optionalSource(u),
      reason = r.failure().errorText;
    if (
      key &&
      /^net::ERR_(ABORTED|TIMED_OUT|NAME_NOT_RESOLVED|CONNECTION_\w+|INTERNET_DISCONNECTED|FAILED)$/.test(reason)
    )
      outages.set(key, reason);
    else faults.add(reason + ' ' + u.pathname);
  });
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    // HTTP and transport errors already carry a precise path above. Keep JS,
    // CORS, missing modules and unexpected provider responses as hard failures.
    if (m.text().startsWith('Failed to load resource') && optionalSource(new URL(m.location().url || url, url)))
      return;
    faults.add(
      m
        .text()
        .replace(/\?[^\s']+/g, '')
        .slice(0, 180),
    );
  });

  // Playwright serves the checkout under the matching site path in a disposable browser context.
  // Intercept all requests. The only permitted outbound requests are public app feeds in live mode.
  if (!published)
    await page.route('**/*', async (route) => {
      const u = new URL(route.request().url());
      try {
        if (route.request().method() !== 'GET') throw Error('Unexpected method');
        if (u.host === 'fonts.googleapis.com') return await route.fulfill({ contentType: 'text/css', body: '' });
        const key = optionalSource(u);
        if (key) {
          if (!feeds) return await route.continue();
          const headers = { 'access-control-allow-origin': '*' };
          if (espn && key !== 'comparison' && u.host === 'site.api.espn.com')
            return await route.fulfill({ headers, path: join(espn, key + '.json') });
          return await route.fulfill({ headers, status: 503, json: { error: 'Offline test' } });
        }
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
    // Keep only each canvas's latest draw in memory. Verify a wearer gets
    // a visible error or empty state, not merely an internal status flag.
    const labels = new WeakMap(),
      proto = CanvasRenderingContext2D.prototype;
    const { clearRect, fillText } = proto;
    proto.clearRect = function (...args) {
      labels.set(this, []);
      return clearRect.apply(this, args);
    };
    proto.fillText = function (...args) {
      labels.get(this)?.push(String(args[0]));
      return fillText.apply(this, args);
    };
    window.drawn = (id) => (__shq.panels[id].mesh.visible ? labels.get(__shq.panels[id].ctx) || [] : []);
    window.ids = (id) => __shq.panels[id].regions.map((r) => r.id);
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

  // Count screen-sized texture uploads per rendered frame inside a session. Several in one
  // frame is a visible hitch in the headset. This counts work; it does not time it.
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype,
      log = new Map();
    const note = (w, h) => {
      const r = window.__shq?.renderer;
      if (!r?.xr.isPresenting || !(w * h >= 512 * 512)) return;
      const f = r.info.render.frame;
      log.set(f, [...(log.get(f) || []), w + 'x' + h]);
    };
    const size = (a, i) => (a.length >= i + 5 ? [a[i], a[i + 1]] : [a[a.length - 1]?.width, a[a.length - 1]?.height]);
    const { texImage2D, texSubImage2D } = gl;
    gl.texImage2D = function (...a) {
      note(...size(a, 3));
      return texImage2D.apply(this, a);
    };
    gl.texSubImage2D = function (...a) {
      note(...size(a, 4));
      return texSubImage2D.apply(this, a);
    };
    // Largest number of big uploads in one frame since the last call, with their sizes.
    window.uploadPeak = () => {
      const worst = [...log.values()].reduce((m, v) => (v.length > m.length ? v : m), []);
      const total = [...log.values()].reduce((n, v) => n + v.length, 0);
      log.clear();
      return { peak: worst.length, sizes: worst, total };
    };
  });
  async function uploads(label) {
    const u = await page.evaluate(() => uploadPeak());
    console.log('uploads', label, JSON.stringify(u));
    // Room art (1024 px) arrives once per room. Screens and the dock must not stack up.
    const screens = u.sizes.filter((s) => s !== '1024x1024').length;
    assert(screens <= 2, 'More than two screens uploaded in one frame during ' + label);
  }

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
    await uploads(mode + ' entry');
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
    else {
      // A moving panel can leave the previous highlight under the pointer for a frame.
      if (region === '__focus' || region.startsWith('focus-')) await frames(2);
      await wait(([id, region]) => {
        const p = id === 'dock' ? __shq.dock : __shq.panels[id];
        return p.mesh.visible && p.isHovered(region) && !p.hoverNext;
      }, [id, region]);
    }
  }
  async function press(value) {
    await page.evaluate((v) => {
      if (device.primaryInputMode === 'hand') device.hands.right.updatePinchValue(v);
      else device.controllers.right.updateButtonValue('trigger', v);
    }, value);
  }
  async function tap(id, region) {
    await aim(id, region);
    if (region === 'exit') {
      await press(1);
      await wait(() => !__shq.renderer.xr.isPresenting && !__shq.state.mode);
      await press(0);
      return;
    }
    // Synchronize each trigger/pinch with native XR events. Extra frame
    // sleeps on every control make the full software-rendered run very slow.
    await page.evaluate(async () => {
      const session = __shq.renderer.xr.getSession();
      for (const [event, value] of [
        ['selectstart', 1],
        ['selectend', 0],
      ]) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('Missing ' + event)), 30000);
          session.addEventListener(
            event,
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true },
          );
          if (device.primaryInputMode === 'hand') device.hands.right.updatePinchValue(value);
          else device.controllers.right.updateButtonValue('trigger', value);
        });
      }
    });
    // A press paints its own screen at once; the others follow one per frame.
    await wait(() => !(__shq.pending?.() > 0));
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
  // Also sample opaque furniture and shell blockers in immersive VR. A dock
  // drawn as a foreground overlay is intentionally exempt from scene depth.
  async function sightlines(mode, room) {
    phase = mode + ' ' + room + ' panel overlap';
    const overlaps = await page.evaluate(async () => {
      const { Raycaster, Vector3 } = await import(new URL('vendor/three.module.js', location.href));
      const eye = __shq.camera.getWorldPosition(new Vector3()),
        ray = new Raycaster();
      const meshes = [__shq.dock, ...Object.values(__shq.panels)].map((p) => p.mesh).filter((m) => m.visible);
      const visible = (mesh, v) => mesh !== __shq.dock.mesh || __shq.state.tools || !!__shq.state.focus || v < 0.76;
      const blocked = {},
        solids = [];
      __shq.rooms.root.traverseVisible((m) => {
        if (m.isMesh && m.material?.visible && !m.material.transparent && m.material.depthWrite) solids.push(m);
      });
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
            if (solids.length && x % 3 === 1 && y % 3 === 1) {
              const foreground = !mesh.material.depthTest && mesh.renderOrder > 0;
              const obstruction = foreground ? null : ray.intersectObjects(solids, false)[0]?.object;
              if (obstruction) {
                const key =
                  mesh.userData.panel.id + ' behind room ' + (obstruction.name || obstruction.geometry.type);
                blocked[key] = (blocked[key] || 0) + 1;
              }
            }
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
    sports: ['board', 'league', 'game', 'sportsdesk'],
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
    await frames(30);
    await tap(id, '__focus');
    assert.equal(await page.evaluate(() => __shq.state.focus), null);
    await visiblePanels(panels[room]);
  }
  async function returnToPair(id, expected, side, byDock) {
    const activate = () => byDock ? tap('dock', 'focus-' + id) : tap(id, '__focus');
    await activate();
    await visiblePanels([id]);
    await frames(3);
    await activate();
    await visiblePanels(expected);
    assert(await page.evaluate((side) => {
      const s = __shq.state;
      return s.focus === null && s.paired && s.sideView === side && !s.focusOrigin;
    }, side), 'Return to original reading preset');
  }
  async function pair(mode, room) {
    const paired = {
      invest: ['hero', 'desk'],
      ops: ['health', 'needs'],
      sports: ['board', 'sportsdesk'],
      study: ['deck', 'session'],
    };
    await tap('dock', 'pair');
    assert(await page.evaluate(() => __shq.state.paired && !__shq.state.focus), 'Pair mode');
    await visiblePanels(paired[room]);
    await sightlines(mode, room + ' paired');
    await returnToPair(paired[room][0], paired[room], false, false);
    const sides = { invest: ['apex', 'agentic'], ops: ['needs', 'today'], sports: ['league', 'game'] };
    if (sides[room]) {
      await tap('dock', 'sides');
      await visiblePanels(sides[room]);
      await sightlines(mode, room + ' side by side');
      if (room === 'invest') await returnToPair('apex', sides[room], true, false);
      await returnToPair(sides[room][1], sides[room], true, true);
      await tap('dock', 'pair');
      await visiblePanels(paired[room]);
    }
    await tap('dock', 'all');
    assert(await page.evaluate(() => !__shq.state.paired), 'Exit Pair mode');
    await visiblePanels(panels[room]);
  }
  async function study(mode) {
    const before = await page.evaluate(() => __shq.state.study.got.size);
    await tap('deck', 'flip');
    assert.equal(await page.evaluate(() => __shq.state.study.flipped), true, 'Reveal answer');
    await tap('deck', 'again');
    assert.equal(await page.evaluate(() => __shq.state.study.missed.size), 1, 'Record missed card');
    await tap('session', 'timer-missed');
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
    if (mode === 'vr') {
      await tap('deck', 'study-courses');
      await wait(() => ids('deck').some((id) => id === 'course-FP513' || id === 'course-retry'));
      if (await page.evaluate(() => ids('deck').includes('course-retry'))) fallback('courses');
      else {
        await controls('deck', 'course-FP511', 'course-FP512');
        await tap('deck', 'course-FP513');
        await tap('deck', 'practice-quiz');
        for (let i = 0; i < 20 && !(await page.evaluate(() => ids('deck').includes('choice-0'))); i++)
          await tap('deck', 'read-next');
        await tap('deck', 'choice-0');
        await controls('deck', 'quiz-next');
        await tap('deck', 'courses-home');
      }
      await tap('deck', 'quick-cards');
      await controls('deck', 'study-courses', 'flip');
    }
  }
  async function archive() {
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
  async function controls(id, ...expected) {
    const actual = await page.evaluate((id) => ids(id), id);
    for (const key of expected) assert(actual.includes(key), 'Missing ' + id + '/' + key);
  }
  async function label(id, pattern) {
    assert(
      await page.evaluate(([id, re]) => drawn(id).some((t) => new RegExp(re, 'i').test(t)), [id, pattern]),
      id + ' should display ' + pattern,
    );
  }
  async function ranked(table, key, source = leagues[key] + '-board') {
    const slate = await page.evaluate(
      ([table, key]) => {
        const e = testScores[table][key];
        return e?.state === 'ok'
          ? {
              date: e.date,
              ids: e.data.games.map((g) => String(g.id)).sort(),
              ranked: e.data.games.every((g) =>
                [g.awayRank, g.homeRank].some((n) => Number.isInteger(n) && n >= 1 && n <= 25),
              ),
            }
          : null;
      },
      [table, key],
    );
    if (!slate) return;
    const expected = await rankedBoards.get(source + (slate.date || '').replaceAll('-', ''));
    assert.deepEqual(slate.ids, expected, key + ' ' + table + ' must contain exactly the ESPN Top 25 matchups');
    assert(slate.ranked, 'Every college game needs a verified Top 25 rank');
    if (table !== 'today') {
      await label('league', 'Top 25');
      const visible = await page.evaluate(() =>
        ids('league')
          .filter((id) => id.startsWith('game-'))
          .map((id) => id.slice(5)),
      );
      assert(
        visible.every((id) => expected.includes(id)),
        'Unranked matchup was selectable',
      );
    }
  }
  async function scores(table, key, source) {
    phase = 'read ' + table + '/' + key;
    await wait(
      ([table, key]) => {
        const e = testScores[table][key];
        return e && e.state !== 'loading' && !e.refreshing;
      },
      [table, key],
    );
    await frames(1); // Paint the settled feed before inspecting canvas text and controls.
    const entry = await page.evaluate(
      ([table, key]) => {
        const e = testScores[table][key],
          rows = e.data?.games ?? e.data?.rows;
        return { state: e.state, error: !!e.error, count: rows?.length, day: e.date };
      },
      [table, key],
    );
    if (entry.error) {
      await label('league', entry.state === 'ok' ? 'Stale' : 'unavailable');
      if (entry.state === 'error') await controls('league', 'league-refresh', 'open-archive');
      fallback(source);
    }
    if (entry.state === 'error') {
      assert(entry.error, 'Unexpected feed error without reason');
      return 'offline';
    }
    assert.equal(entry.state, 'ok', source);
    assert(Number.isInteger(entry.count), 'Missing row list ' + source);
    const standings = table === 'standings';
    if (!standings && /^(cfb|cbb)(:|$)/.test(key)) await ranked(table, key, source);
    if (!entry.count)
      await label(
        'league',
        standings ? 'No standings' : 'No .*games|No published schedule|No .*ranked|No .*matchups',
      );
    else {
      const item = await page.evaluate(
        (standings) => ids('league').find((id) => (standings ? /^standing-\d/ : /^game-/).test(id)),
        standings,
      );
      assert(item, source + ' has data but no selectable rows');
      if (!standings) {
        await tap('league', item);
        assert.equal(await page.evaluate(() => String(__shq.state.scoreGame)), item.slice(5), 'Selected game');
        if (entry.count === 1 && (await page.evaluate(() => ids('board').includes('schedule-away'))))
          await controls('board', 'schedule-home');
        else await controls('board', 'pick-' + item.slice(5));
        // Match both visible team abbreviations to the selected ESPN record.
        assert(
          await page.evaluate(
            ([table, key]) => {
              const g = testScores[table][key].data.games.find(
                (g) => String(g.id) === String(__shq.state.scoreGame),
              );
              return g && [g.home, g.away].every((code) => drawn('board').includes(code));
            },
            [table, key],
          ),
          'Game detail did not match the selected teams',
        );
      }
    }
    return entry.count;
  }
  async function modelStatus(kind) {
    await wait(() => ['ready', 'empty', 'error'].includes(__shq.state.modelStatus));
    const status = await page.evaluate(() => __shq.state.modelStatus);
    await controls('sportsdesk', 'model-hub', 'model-refresh');
    if (status === 'error') {
      await label('sportsdesk', 'unavailable');
      fallback('models');
    } else if (kind === 'results') {
      assert.equal(status, 'ready', 'Published model results');
      if (await page.evaluate(() => drawn('sportsdesk').includes('Feed unavailable'))) fallback('models');
      const college = await page.evaluate(() => ['cfb', 'cbb'].includes(__shq.state.sportsKey));
      const records = await page.evaluate(() => ids('sportsdesk').some((id) => id.startsWith('model-record-')));
      if (college) {
        await label('sportsdesk', 'Full model');
        await label('sportsdesk', ' W ');
        assert(!records, 'College results must not expose unfiltered individual games');
      } else assert(records, 'Missing graded results');
    } else if (status === 'empty') await label('sportsdesk', 'No saved forecast');
    else if (kind === 'forecast')
      assert(
        await page.evaluate(() => ids('sportsdesk').some((id) => id.startsWith('model-market-'))),
        'Missing forecast markets',
      );
    return status;
  }
  async function sports(mode) {
    phase = 'Sports Today';
    await page.evaluate(async () => {
      // Observe the same module instance as the app, including its deployed revision.
      const src = performance
        .getEntriesByType('resource')
        .find((e) => new URL(e.name).pathname.endsWith('/src/scorefeed.js'));
      if (!src) throw Error('App did not load scorefeed.js');
      window.testScores = (await import(src.name)).scorefeed;
    });
    assert(await page.evaluate(() => __shq.state.sportsToday), 'Sports should start on Today');
    await controls('board', ...Object.keys(leagues).map((k) => 'today-' + k));
    await wait(
      (keys) => keys.every((k) => ['ok', 'error'].includes(testScores.today[k]?.state)),
      Object.keys(leagues),
    );
    await frames(1);
    for (const key of ['cfb', 'cbb']) await ranked('today', key);
    const today = await page.evaluate(() =>
      Object.values(testScores.today).reduce((sum, e) => sum + (e.data?.games.length || 0), 0),
    );
    if (today) {
      await tap('board', 'today-game-0');
      assert(
        await page.evaluate(
          () =>
            !__shq.state.sportsToday &&
            testScores.today[__shq.state.sportsKey].data.games.some((g) => g.id === __shq.state.scoreGame),
        ),
        'Today must open a current matchup',
      );
      if (mode === 'vr') {
        await tap('board', 'compare-teams');
        await label('board', 'Before this game');
        await wait(() =>
          ['away', 'home'].every((side) => ['ok', 'error'].includes(testScores.comparison[side]?.state)),
        );
        await frames(1);
        if (await page.evaluate(() => Object.values(testScores.comparison).some((e) => e.state === 'error'))) {
          await label('board', 'Schedule unavailable');
          fallback('comparison');
        }
        await tap('board', 'compare-back');
        await controls('board', 'compare-teams');
      }
      await tap('league', 'all-today');
    } else {
      await controls('board', 'today-retry');
      await label('board', 'No .*games|Scores unavailable');
    }
    console.log('Today matchups', today);
    // Repeat the main paths with hand input. The seated controller pass
    // already covers each league, favorite, standings table and club tab.
    if (mode === 'ar') {
      await tap('board', 'today-nba');
      await scores('boards', 'nba', 'nba-board');
      await tap('sportsdesk', 'model-results');
      await modelStatus('results');
      await tap('league', 'open-archive');
      await controls('game', 'toggle-rates');
      await tap('sportsdesk', 'archive-live');
      assert(await page.evaluate(() => __shq.state.sportsToday), 'Return to Today with hand input');
      return;
    }
    await tap('game', 'club-fantasy');
    for (const [tab, source] of [
      ['published', 'club'],
      ['archive', 'history'],
    ]) {
      await tap('game', 'club-' + tab);
      await wait(
        () =>
          ids('game').includes('club-retry') ||
          ids('game').includes('club-team-0') ||
          drawn('game').some((t) => /No regular-season results/i.test(t)),
      );
      await controls('game', 'open-matchup', 'open-history', 'open-caddie', 'open-sports');
      if (await page.evaluate(() => ids('game').includes('club-retry'))) {
        await label('game', 'Standings unavailable');
        fallback(source);
      } else if (await page.evaluate(() => ids('game').includes('club-team-0'))) {
        await tap('game', 'club-team-0');
        await tap('game', 'club-back');
      }
    }
    await tap('game', 'club-survivor');
    await controls('game', 'open-survivor');
    await tap('game', 'club-pickem');
    await controls('game', 'read-picks', 'open-pickem');
    await tap('game', 'club-fantasy');
    for (const [key, name] of Object.entries(leagues)) {
      if (key === 'nfl') await tap('board', 'today-nfl');
      else await tap('league', 'sport-' + key);
      assert(
        await page.evaluate((key) => __shq.state.sportsKey === key && !__shq.state.sportsToday, key),
        'Switch to ' + key,
      );
      const games = await scores('boards', key, name + '-board');
      let forecast = 'no game';
      if (Number(games) > 0) {
        await tap('sportsdesk', 'model-forecast');
        forecast = await modelStatus('forecast');
      }
      await tap('sportsdesk', 'model-results');
      const results = await modelStatus('results');
      if (key === 'nfl') {
        if (results === 'ready') {
          const record = await page.evaluate(() => ids('sportsdesk').find((id) => id.startsWith('model-record-')));
          await tap('sportsdesk', record);
          await tap('sportsdesk', 'model-overview');
        }
        await tap('sportsdesk', 'model-research');
        await modelStatus('research');
      }
      await tap('league', 'tab-standings');
      const standings = await scores('standings', key, name + '-stand');
      console.log(key, JSON.stringify({ games, standings, forecast, results }));
      // Team IDs depend on the day's standings. Live runs also check the
      // first team's full schedule against ESPN's per-game ranks.
      if (!feeds && ['cfb', 'cbb'].includes(key) && Number(standings) > 0) {
        const row = await page.evaluate(() => ids('league').find((id) => /^standing-\d/.test(id)));
        const id = row.slice('standing-'.length);
        await tap('league', row);
        console.log(key, 'ranked schedule', await scores('teams', key + ':' + id, name + '-team-' + id));
        await tap('league', 'day-today');
      }
    }
    await tap('league', 'tab-games');
    await tap('league', 'day-prev');
    assert(await page.evaluate(() => !!__shq.state.sportsDate), 'Previous date');
    await scores('boards', 'cbb', leagues.cbb + '-board');
    await tap('league', 'day-today');
    assert.equal(await page.evaluate(() => __shq.state.sportsDate), null, 'Return to current date');
    for (const [key, team] of [
      ['nfl', 'PHI'],
      ['mlb', 'BOS'],
    ]) {
      await tap('league', 'favorite-' + team);
      assert.equal(await page.evaluate(() => __shq.state.sportsTeam), team);
      console.log(team, 'schedule', await scores('teams', key + ':' + team, team.toLowerCase() + 'sched'));
    }
    await tap('league', 'open-archive');
    assert(await page.evaluate(() => __shq.state.sportsArchive), 'Open NFL archive');
    await archive();
    await tap('sportsdesk', 'archive-live');
    assert(await page.evaluate(() => !__shq.state.sportsArchive && __shq.state.sportsToday), 'Return to Today');
    await controls('league', 'sport-nba', 'open-archive');
  }

  async function ops(mode) {
    // Choose an area with actual tasks, independent of today's pass/fail mix.
    const area = await page.evaluate(() => __shq.live.ops.data.areas.slice(0, 6).findIndex((a) => a.tasks.length));
    assert(area >= 0, 'Need an Operations area with tasks');
    await tap('health', 'area-' + area);
    await tap('health', 'task-0');
    if (mode === 'vr') {
      await tap('health', 'task-pin');
      await label('health', 'Unpin');
      await tap('health', 'task-review');
      await label('health', 'Undo review');
      await tap('health', 'task-review');
      await tap('health', 'task-back');
      await tap('health', 'tasks-back');
      await tap('health', 'watchlist');
      await tap('health', 'task-0');
      await label('health', 'Unpin');
      await tap('health', 'task-pin');
      if (await page.evaluate(() => __shq.live.ops.data.needs.length)) {
        await tap('needs', 'item-0');
        await tap('needs', 'item-pin');
        await tap('needs', 'queue-back');
        await tap('needs', 'queue-pinned');
        await tap('needs', 'item-0');
        await label('needs', 'Unpin');
        await tap('needs', 'item-pin');
        await tap('needs', 'queue-back');
        await label('needs', 'No pinned actions');
        await tap('needs', 'queue-needs');
      }
      await tap('today', 'projects');
      if (await page.evaluate(() => __shq.live.ops.data.projects?.length)) {
        await tap('today', 'project-0');
        await controls('today', 'project-source');
        await tap('today', 'project-back');
      } else await label('today', 'Project notes unavailable');
      await tap('today', 'rooms');
    }
    await tap('health', 'task-back');
    await tap('health', 'tasks-back');
    assert(
      await page.evaluate(() => __shq.panels.health.regions.some((r) => r.id === 'area-0')),
      'Return to Operations overview',
    );
  }
  async function invest(mode) {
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
    await tap('agentic', 'open-allocation');
    await controls('hero', 'sector-0', 'open-factors');
    await tap('hero', 'open-factors');
    await tap('hero', 'sort-momentum');
    await controls('hero', 'sort-weight', 'sort-quality', 'sort-growth');
    await tap('hero', 'open-allocation');
    if (mode === 'vr') {
      await tap('hero', 'sector-0');
      await tap('hero', 'sector-back');
    }
    await tap('apex', 'open-paper-results');
    await label('hero', 'paper');
    await tap('hero', 'back-stock');
    await label('hero', sel.id);
  }
  const exercise = { study, sports, ops, invest };
  const pose = () => page.evaluate(() => __shq.panels.agentic.mesh.position.toArray());
  const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const saved = {};
  await load();
  for (const mode of ['vr', 'ar']) {
    await enter(mode);
    for (const room of sportsOnly ? ['sports'] : ['study', 'sports', 'ops', 'invest']) {
      await tap('dock', 'zone-' + room);
      await wait((id) => __shq.state.dock === id, room);
      await visiblePanels(panels[room]);
      await measure(mode, room);
      await sightlines(mode, room);
      await focus(mode, room);
      await pair(mode, room);
      await exercise[room](mode);
      await uploads(mode + ' ' + room);
      console.log('PASS', mode, room, 'focus and controls');
    }
    if (sportsOnly) {
      await tap('dock', 'exit');
      console.log('PASS', mode, 'Sports navigation and exit');
      continue;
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
    await tap('dock', 'hand');
    await sightlines(mode, 'left dock with layout controls');
    await tap('dock', 'sides');
    await returnToPair('agentic', ['apex', 'agentic'], true, true);
    await tap('dock', 'all');
    assert(distance(await pose(), saved[mode]) < 0.005, 'Pair changed the moved position');
    await tap('dock', 'hand');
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
  if (!sportsOnly) {
    phase = 'reload';
    const graded = await page.evaluate(() => __shq.state.study.got.size);
    await load();
    assert.equal(
      await page.evaluate(() => __shq.state.study.got.size),
      graded,
      'Study grades must survive reload',
    );
    for (const mode of ['vr', 'ar']) {
      await enter(mode);
      assert(distance(await pose(), saved[mode]) < 0.005, mode + ' did not restore panel position');
      await tap('dock', 'exit');
      console.log('PASS', mode, 're-entry and layout restoration after reload');
    }
  }
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('shq.')));
  assert(
    keys.length && keys.every((k) => k.startsWith('shq.lab.') === isLab),
    'Local storage leaked across builds',
  );
  if (outages.size)
    console.log(feeds ? 'Simulated outages' : 'DEGRADED optional providers', Object.fromEntries(outages));
  for (const key of outages.keys())
    assert(verifiedFallback.has(key), 'Outage without a verified fallback: ' + key);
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
