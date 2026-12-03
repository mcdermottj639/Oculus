// Spatial HQ: four rooms (or mixed reality), each with its own screens showing live data.
// Plain three.js + WebXR so it runs in Quest Browser, any desktop browser, and future headsets.
import * as THREE from 'three';
import { Panel, C, text } from './panel.js';
import { APPS, appById, CARDS } from './content.js';
import { live, onLive, loadLive } from './live.js';
import { makeViews } from './views.js';
import { buildRooms, SPOTS } from './rooms.js';
import { LOOK, LOOKS, LOOK_IDS } from './realroom.js';

const BUILD_BASE = '1.4.2-lab';
const buildId = () => `${BUILD_BASE}-${state.look}`; // test rows record which look was on screen
const LOOK_SHORT = { a: 'Penthouse', b: 'Library', c: 'Daylight' };
const LAYOUT_KEY = 'shq.layout.v2';
const LOG_KEY = 'shq.testlog.v1';
const EYE = 1.2; // the seated eye height the rooms are designed around, in metres

// ---------- storage (best effort: private windows or cleared data must not break the app) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

// ---------- state ----------
const state = {
  dock: LOOK ? 'invest' : 'ops', // which room you are in: a ?look= link opens straight into Investments
  look: LOOK || 'a',      // which lab look the Investments room shows
  lookBusy: null,         // look being built right now, if any
  scale: 1,               // text size multiplier
  mode: null,             // 'immersive-ar' | 'immersive-vr' while in a session
  lastMode: 'immersive-vr',
  pendingApp: null, roundTrip: false,
  focus: null,            // id of the screen pulled up close, if any
  sel: null,              // selected stock: { kind: 'apex' | 'agentic', id }
  game: null,             // selected NFL game id
  study: { order: CARDS.map((_, i) => i), pos: 0, flipped: false, got: new Set() },
  timer: { total: 25 * 60, left: 25 * 60, running: false, endAt: 0 },
};
let layout = store.get(LAYOUT_KEY, { scale: 1, t: {} });
state.scale = layout.scale ?? 1;

// ---------- renderer, scene, camera ----------
const canvasHost = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 3)); // phones are 3×; capping at 2 blurred the preview
// Sharpness in the headset: render above the browser's default eye-buffer size, keep foveation light, filter textures at the GPU's best.
renderer.xr.setFramebufferScaleFactor(1.4);
THREE.Texture.DEFAULT_ANISOTROPY = renderer.capabilities.getMaxAnisotropy();
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
canvasHost.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const VOID = new THREE.Color('#05070d');
scene.background = VOID;
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 200);
camera.position.set(0, EYE, 0);

// An emulator can copy the Quest's browser name but not its graphics chip, so the chip decides the label.
let DEVICE = 'Desktop';
{
  const UA_QUEST = /OculusBrowser|Quest/i.test(navigator.userAgent);
  let gpu = '';
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  } catch { /* leave blank */ }
  const chip = (gpu.match(/Adreno[^,)]*/i) || [''])[0].replace(/\(TM\)\s*/i, '').trim();
  if (chip) DEVICE = `Quest (${chip})`;
  else if (UA_QUEST) DEVICE = /swiftshader|llvmpipe|software|angle/i.test(gpu) ? 'Emulator' : 'Quest (chip not reported)';
}

// ---------- stage: everything is placed relative to your seat; recentering moves the stage to you ----------
const stage = new THREE.Group();
scene.add(stage);
let rooms = null; // built after the furniture loads; screens work before that

// ---------- screens ----------
const ZONES = [['ops', 'Operations'], ['invest', 'Investments'], ['sports', 'Sports'], ['study', 'Study']];
const SCREENS = {
  ops: [['needs', 900, 850], ['health', 1100, 1028], ['today', 900, 850]],
  invest: [['apexChart', 1400, 900], ['agenticChart', 1400, 900], ['apex', 1100, 1028], ['agentic', 1100, 1028], ['detail', 1100, 1028]],
  sports: [['board', 1600, 907], ['game', 1100, 1028]],
  study: [['deck', 1100, 1028], ['session', 900, 850]],
};

const act = {
  openApp, setDock, redrawZone,
  answer(gotIt) {
    const st = state.study, card = st.order[st.pos];
    if (gotIt) { st.got.add(card); st.pos++; }
    else { st.order.splice(st.pos, 1); st.order.splice(Math.min(st.pos + 3, st.order.length), 0, card); }
    st.flipped = false; redrawZone();
  },
  restartDeck() { Object.assign(state.study, { order: CARDS.map((_, i) => i), pos: 0, flipped: false, got: new Set() }); redrawZone(); },
  toggleTimer() {
    const t = state.timer;
    if (t.left <= 0) t.left = t.total;
    if (t.running) { t.left = Math.max(0, (t.endAt - Date.now()) / 1000); t.running = false; }
    else { t.endAt = Date.now() + t.left * 1000; t.running = true; }
    redrawZone();
  },
  resetTimer() { Object.assign(state.timer, { left: state.timer.total, running: false }); redrawZone(); },
};
const views = makeViews({ state, act });

const panels = {};      // id → Panel
const zoneOf = {};      // id → zone
for (const [zone, list] of Object.entries(SCREENS)) for (const [id, px, ph] of list) {
  const p = new Panel({ id, w: 1, h: ph / px, px, draw: views[id] });
  p.goal = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 };
  p.mesh.visible = false;
  panels[id] = p; zoneOf[id] = zone; stage.add(p.mesh);
}

function lookTitle() { return `Look ${state.look.toUpperCase()} · ${LOOKS[state.look].name}`; }
function drawDock(ctx, p) {
  const gap = 12, x0 = 24;
  text(ctx, state.lookBusy ? `Loading Look ${state.lookBusy.toUpperCase()}…` : `Investments: ${lookTitle()}`, x0 + 4, 54, { size: 30, weight: 600, color: C.lamp, display: true });
  const zw = (p.W - x0 * 2 - gap * 3) / 4;
  ZONES.forEach(([id, label], i) => p.button('zone-' + id, x0 + i * (zw + gap), 76, zw, 86, label, () => setDock(id), { active: state.dock === id, size: 28 }));
  const tools = [
    ['recenter', 'Recenter', recenter],
    ['smaller', 'Text −', () => setScale(state.scale - 0.1)],
    ['bigger', 'Text +', () => setScale(state.scale + 0.1)],
    ['mode', state.mode === 'immersive-vr' ? 'Mixed reality' : 'Rooms', switchMode],
    ['exit', 'Exit', exitXR],
  ];
  const tw = (p.W - x0 * 2 - gap * 4) / 5;
  tools.forEach(([id, label, fn], i) => p.button(id, x0 + i * (tw + gap), 176, tw, 76, label, fn, { size: 24 }));
  // lab A/B/C: switches the Investments room in place and takes you there
  const lw = (p.W - x0 * 2 - gap * 2) / 3;
  LOOK_IDS.forEach((id, i) => p.button('look-' + id, x0 + i * (lw + gap), 268, lw, 76, `${id.toUpperCase()} · ${LOOK_SHORT[id]}`, () => setLook(id), { active: state.look === id, size: 26 }));
}
const dock = new Panel({ id: 'dock', w: 0.84, h: 0.84 * 364 / 1100, px: 1100, bg: C.dockBg, radius: 40, grab: false, draw: (ctx, p) => {
  const saved = { face2: C.face2, line: C.line, ink: C.ink };
  Object.assign(C, { face2: '#24305a', line: C.dockLine, ink: C.onDock });
  try { drawDock(ctx, p); } finally { Object.assign(C, saved); }
} });
stage.add(dock.mesh);

// the look's name, big, above the chart wall, so every headset screenshot says which look it is
const banner = new Panel({ id: 'lookBanner', w: 1.6, h: 0.2, px: 1280, grab: false, radius: 28, draw: (ctx, p) => {
  text(ctx, `LOOK ${state.look.toUpperCase()}  ·  ${LOOKS[state.look].name.toUpperCase()}`, p.W / 2, p.H / 2 + 22, { size: 62, weight: 600, color: C.lamp, align: 'center', display: true });
} });
banner.mesh.position.set(0, 2.88, -3.3);
banner.mesh.visible = false;
stage.add(banner.mesh);

// ---------- where screens go ----------
const space = () => (state.mode === 'immersive-ar' ? 'mr' : 'room');
// saved layouts are kept per look, so moving a screen in one lab look does not move it in another
const slot = id => `${space()}${space() === 'room' ? '-' + state.look : ''}:${id}`;
const _e = new THREE.Euler();

function defaultSpot(id) {
  const zone = zoneOf[id], spot = SPOTS[zone][id];
  if (space() === 'room') return spot;
  // mixed reality: the room's screens side by side in an arc at eye level, spaced so none overlap
  const ids = SCREENS[zone].map(s => s[0]), R = ids.length > 3 ? 1.5 : 1.3, GAP = 0.08;
  const wOf = k => (k === 'board' ? 1.3 : /Chart$/.test(k) ? 1.0 : Math.min(SPOTS[zone][k].w, 0.86));
  // in Investments each chart sits next to its own table; other rooms keep their order
  const charts = ids.filter(k => /Chart$/.test(k)), rest = ids.filter(k => !/Chart$/.test(k));
  const row = charts.length ? [rest[0], ...charts, ...rest.slice(1)] : ids; // Apex table · Apex chart · Agentic chart · Agentic table · detail
  const angs = []; let t = 0;
  row.forEach((k, j) => { if (j) t += ((wOf(row[j - 1]) + wOf(k)) / 2 + GAP) / R; angs.push(t); });
  const a = angs[row.indexOf(id)] - t / 2;
  return { p: [R * Math.sin(a), EYE + 0.03, -R * Math.cos(a)], ry: -a, rx: 0, w: wOf(id) };
}

function setGoal(p) {
  const d = defaultSpot(p.id), saved = layout.t[slot(p.id)];
  if (state.focus === p.id) {
    const wide = p.id === 'board';
    p.goal.p.set(0, EYE + 0.04, wide ? -1.35 : -1.0);
    p.goal.q.identity();
    p.goal.s = (wide ? 1.8 : 1.05) * state.scale;
  } else {
    if (saved) { p.goal.p.fromArray(saved.p); p.goal.q.fromArray(saved.q); }
    else { p.goal.p.fromArray(d.p); p.goal.q.setFromEuler(_e.set(d.rx, d.ry, 0, 'YXZ')); }
    p.goal.s = d.w * state.scale;
  }
  p.focused = state.focus === p.id;
  p.setCurve(space() === 'room' && !p.focused ? d.curve || 0 : 0);
}

let interactive = [dock.mesh];
function applyZone({ snap = false } = {}) {
  for (const p of Object.values(panels)) {
    const on = zoneOf[p.id] === state.dock;
    if (on) {
      setGoal(p);
      if (!p.mesh.visible || snap) { p.mesh.position.copy(p.goal.p); p.mesh.quaternion.copy(p.goal.q); p.mesh.scale.setScalar(p.goal.s * (snap ? 1 : 0.9)); }
      p.redraw();
    }
    p.mesh.visible = on;
  }
  const presenting = renderer.xr.isPresenting;
  interactive = [...(presenting ? [dock.mesh] : []), ...SCREENS[state.dock].map(s => panels[s[0]].mesh)];
  // the dock sits by your right hand in the headset; the flat preview uses the buttons at the bottom of the page instead
  dock.mesh.position.set(0.56, 0.84, -0.5);
  dock.mesh.rotation.set(-0.55, -0.75, 0, 'YXZ');
  dock.mesh.visible = presenting;
  dock.redraw();
  for (const b of document.querySelectorAll('#flatdock button')) b.classList.toggle('primary', b.dataset.zone === state.dock);
  const inLab = state.dock === 'invest' && space() === 'room';
  banner.mesh.visible = inLab; banner.redraw();
  showLookUi();
  if (rooms) { rooms.root.visible = space() === 'room'; rooms.setZone(state.dock); }
  // the realistic room is lit from its skyline photo and tone mapped like a camera; everything else stays as it was
  const realOn = !!(rooms?.real && rooms.real.zone === state.dock && space() === 'room');
  renderer.toneMapping = realOn ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = realOn ? rooms.real.exposure : 1;
  scene.environment = realOn ? rooms.real.env : null;
}

function redrawZone() { for (const [id] of SCREENS[state.dock]) panels[id].redraw(); }
function setDock(id) { state.dock = id; state.focus = null; applyZone(); }

// ---------- lab looks: A, B, C of the Investments room, switched in place ----------
async function setLook(id) {
  if (!LOOKS[id]) return;
  state.look = id; state.dock = 'invest'; state.focus = null;
  try { const u = new URL(location.href); u.searchParams.set('look', id); history.replaceState(null, '', u); } catch { /* ignore */ }
  if (rooms) {
    state.lookBusy = id; applyZone({ snap: true });
    await rooms.setLook(id);
    if (state.look !== id) return; // another look was picked while this one loaded
    state.lookBusy = null;
  }
  applyZone({ snap: true });
  $('build').textContent = `Build ${buildId()}`;
}
function showLookUi() {
  const flatOn = !$('flatdock').hidden, inv = state.dock === 'invest' && space() === 'room';
  $('lookbar').hidden = !(flatOn && inv);
  $('lookdock').hidden = !flatOn;
  $('look-name').textContent = state.lookBusy ? `Loading Look ${state.lookBusy.toUpperCase()}…` : lookTitle();
  for (const b of document.querySelectorAll('#lookdock button')) b.classList.toggle('primary', b.dataset.look === state.look);
  for (const a of document.querySelectorAll('a[data-look]')) a.style.fontWeight = a.dataset.look === state.look ? '700' : '400';
}
function toggleFocus(p) { state.focus = state.focus === p.id ? null : p.id; for (const [id] of SCREENS[state.dock]) { setGoal(panels[id]); panels[id].redraw(); } }
function setScale(v) {
  state.scale = Math.round(Math.min(1.6, Math.max(0.7, v)) * 10) / 10;
  layout.scale = state.scale; store.set(LAYOUT_KEY, layout);
  for (const [id] of SCREENS[state.dock]) setGoal(panels[id]);
}

// ---------- recenter: bring the stage to where you sit and face ----------
const _v = new THREE.Vector3(), _f = new THREE.Vector3();
function recenter() {
  camera.getWorldPosition(_v); camera.getWorldDirection(_f);
  stage.position.set(_v.x, _v.y - EYE, _v.z);
  stage.rotation.set(0, Math.atan2(-_f.x, -_f.z), 0);
}

// ---------- pointers: controllers or hands in XR, the mouse on a desktop ----------
const raycaster = new THREE.Raycaster();
const pointers = [];
const _m = new THREE.Matrix4();

function makePointer(source) {
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 8), new THREE.MeshBasicMaterial({ color: C.lamp, depthTest: false }));
  dot.renderOrder = 999; dot.visible = false; scene.add(dot);
  return { source, dot, line: null, hit: null, drag: null, active: true };
}
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: C.lamp, transparent: true, opacity: 0.7 }));
  line.scale.z = 2; ctrl.add(line); scene.add(ctrl);
  const ptr = makePointer('xr'); ptr.ctrl = ctrl; ptr.line = line; ptr.active = false;
  ctrl.addEventListener('connected', () => { ptr.active = true; });
  ctrl.addEventListener('disconnected', () => { ptr.active = false; ptr.dot.visible = false; endDrag(ptr); });
  ctrl.addEventListener('selectstart', () => press(ptr));
  ctrl.addEventListener('selectend', () => endDrag(ptr));
  pointers.push(ptr);
}
const mouse = makePointer('mouse');
mouse.ndc = new THREE.Vector2(9, 9);
pointers.push(mouse);

function rayFor(ptr) {
  if (ptr.source === 'mouse') { raycaster.setFromCamera(ptr.ndc, camera); return raycaster.ray; }
  _m.identity().extractRotation(ptr.ctrl.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(ptr.ctrl.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(_m);
  return raycaster.ray;
}

function updatePointers() {
  const hovers = new Map();
  for (const ptr of pointers) {
    if (!ptr.active || (ptr.source === 'xr') !== renderer.xr.isPresenting) { ptr.dot.visible = false; ptr.hit = null; continue; }
    const ray = rayFor(ptr);
    if (ptr.drag) dragTo(ptr, ray);
    const h = raycaster.intersectObjects(interactive, false)[0];
    if (h) {
      const panel = h.object.userData.panel, region = panel.hit(h.uv);
      ptr.hit = { panel, region, distance: h.distance };
      ptr.dot.position.copy(h.point); ptr.dot.visible = true;
      if (ptr.line) ptr.line.scale.z = h.distance;
      if (region && !hovers.has(panel)) hovers.set(panel, region.id);
    } else { ptr.hit = null; ptr.dot.visible = false; if (ptr.line) ptr.line.scale.z = 3; }
  }
  dock.setHover(hovers.get(dock) ?? null);
  for (const [id] of SCREENS[state.dock]) panels[id].setHover(hovers.get(panels[id]) ?? null);
}

function press(ptr) {
  if (!ptr.hit) updatePointers();
  const h = ptr.hit;
  if (!h || !h.region) return false;
  const a = h.region.action;
  if (a === 'focus') toggleFocus(h.panel);
  else if (a === 'grab') { if (state.focus !== h.panel.id) ptr.drag = { panel: h.panel, dist: h.distance }; }
  else a();
  return true;
}

const _t = new THREE.Vector3(), _head = new THREE.Vector3();
function dragTo(ptr, ray) {
  const p = ptr.drag.panel, mesh = p.mesh;
  _t.copy(ray.direction).multiplyScalar(ptr.drag.dist).add(ray.origin);
  _t.y -= (p.h * mesh.scale.y) / 2 - 0.03; // keep the grab bar under the pointer
  stage.worldToLocal(_t);
  camera.getWorldPosition(_head); stage.worldToLocal(_head);
  p.goal.p.copy(_t);
  p.goal.q.setFromEuler(_e.set(0, Math.atan2(_head.x - _t.x, _head.z - _t.z), 0, 'YXZ'));
  mesh.position.copy(p.goal.p); mesh.quaternion.copy(p.goal.q);
}
function endDrag(ptr) {
  if (!ptr.drag) return;
  const p = ptr.drag.panel; ptr.drag = null;
  layout.t[slot(p.id)] = { p: p.goal.p.toArray(), q: p.goal.q.toArray() };
  store.set(LAYOUT_KEY, layout);
}

// Flat preview: click screens with the mouse or a finger, drag empty space to look around.
let look = null;
const yawPitch = { yaw: 0, pitch: -0.08 };
const setNdc = e => mouse.ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
renderer.domElement.addEventListener('pointermove', e => {
  setNdc(e);
  if (look) {
    yawPitch.yaw = look.yaw + (e.clientX - look.x) * 0.004;
    yawPitch.pitch = Math.max(-1.2, Math.min(1.2, look.pitch + (e.clientY - look.y) * 0.004));
    camera.rotation.set(yawPitch.pitch, yawPitch.yaw, 0, 'YXZ');
  }
});
renderer.domElement.addEventListener('pointerdown', e => {
  setNdc(e); updatePointers();
  if (!press(mouse)) look = { x: e.clientX, y: e.clientY, yaw: yawPitch.yaw, pitch: yawPitch.pitch };
});
window.addEventListener('pointerup', () => { look = null; endDrag(mouse); });
renderer.domElement.addEventListener('pointerleave', () => mouse.ndc.set(9, 9));
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- test log: what actually happened on this headset ----------
let session = null, rec = null, firstEntry = true;
function startRecord(mode, tapAt) {
  rec = { start: Date.now(), tapAt, first: firstEntry, hz: null, mode, launchMs: null, frames: 0, winStart: 0, winFrames: 0, fpsLow: null, roundTrip: state.roundTrip };
}
function recordFrame(t) {
  if (!rec) return;
  if (rec.launchMs === null) {
    rec.launchMs = Math.round(performance.now() - rec.tapAt);          // tap (before the permission prompt) to first headset frame
    rec.pageMs = rec.first ? Math.round(performance.now()) : null;     // page load to first headset frame, first entry only
    firstEntry = false; rec.firstFrame = t; rec.winStart = t;
  }
  rec.frames++; rec.winFrames++;
  if (t - rec.winStart >= 1000) {
    const fps = rec.winFrames * 1000 / (t - rec.winStart);
    if (t - rec.firstFrame > 2000) rec.fpsLow = rec.fpsLow === null ? fps : Math.min(rec.fpsLow, fps);
    rec.winStart = t; rec.winFrames = 0;
    if (session && typeof session.frameRate === 'number') rec.hz = session.frameRate; // the rate the headset reports
  }
  rec.lastFrame = t;
}
function finishRecord() {
  if (!rec || rec.launchMs === null) { rec = null; return; }
  const secs = (rec.lastFrame - rec.firstFrame) / 1000;
  const entry = {
    at: rec.start, mode: rec.mode === 'immersive-ar' ? 'Mixed reality' : 'Rooms',
    minutes: Math.round(secs / 6) / 10,
    fps: secs > 0 ? Math.round(rec.frames / secs) : null,
    low: rec.fpsLow === null ? null : Math.round(rec.fpsLow),
    launch: Math.round(rec.launchMs / 100) / 10,
    page: rec.pageMs === null ? null : Math.round(rec.pageMs / 100) / 10,
    hz: rec.hz === null ? null : Math.round(rec.hz),
    device: DEVICE, build: buildId(), roundTrip: rec.roundTrip,
  };
  const log = store.get(LOG_KEY, []);
  log.unshift(entry); store.set(LOG_KEY, log.slice(0, 30));
  rec = null; renderLog();
}

// ---------- entering and leaving the headset ----------
let pendingRecenter = 0;
async function enterXR(mode) {
  if (!navigator.xr) return;
  const tapAt = performance.now();
  try {
    const s = await navigator.xr.requestSession(mode, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] });
    session = s; state.mode = mode; state.lastMode = mode; state.focus = null;
    const ar = mode === 'immersive-ar';
    scene.background = ar ? null : VOID;
    renderer.setClearColor(0x000000, ar ? 0 : 1);
    startRecord(mode, tapAt); state.roundTrip = false;
    s.addEventListener('end', onSessionEnd);
    await renderer.xr.setSession(s);
    renderer.xr.setFoveation(0.2); // three.js defaults to full foveation, which blurs everything away from the centre of view
    try { // ask for 90 Hz when the headset offers it and isn't already there
      const rates = s.supportedFrameRates ? Array.from(s.supportedFrameRates) : [];
      if (s.updateTargetFrameRate && rates.includes(90) && s.frameRate < 90) await s.updateTargetFrameRate(90);
    } catch { /* keep the default rate */ }
    pendingRecenter = 8;
    applyZone({ snap: true });
    ui.hidden = true; $('menu-pill').hidden = true; $('flatdock').hidden = true;
  } catch (err) {
    showError(`The headset didn't start: ${err.message || err}. Try again, or restart the Quest browser.`);
  }
}
function onSessionEnd() {
  finishRecord();
  session = null; state.mode = null; state.focus = null;
  scene.background = VOID; renderer.setClearColor(0x000000, 1);
  camera.position.set(0, EYE, 0); camera.rotation.set(yawPitch.pitch, yawPitch.yaw, 0, 'YXZ');
  stage.position.set(0, 0, 0); stage.rotation.set(0, 0, 0);
  applyZone({ snap: true });
  ui.hidden = false; showLanding();
}
function exitXR() { if (session) session.end(); }
function switchMode() { state.nextMode = state.mode === 'immersive-ar' ? 'immersive-vr' : 'immersive-ar'; exitXR(); }
function openApp(id) { state.pendingApp = id; if (session) session.end(); else { flat(false); showLanding(); } }

// ---------- 2D page (outside the headset view) ----------
const ui = document.getElementById('ui');
const $ = id => document.getElementById(id);
function showError(msg) { const e = $('error'); e.textContent = msg; e.hidden = false; }
function showLanding() {
  $('error').hidden = true;
  const app = state.pendingApp ? appById(state.pendingApp) : null;
  $('app-card').hidden = !app;
  if (app) { $('app-name').textContent = app.name; $('app-link').href = app.url; $('app-link').textContent = `Open ${app.name}`; }
  const want = state.nextMode || state.lastMode;
  $('enter-ar').classList.toggle('primary', want === 'immersive-ar');
  $('enter-vr').classList.toggle('primary', want === 'immersive-vr');
  state.nextMode = null;
}
function renderLog() {
  const log = store.get(LOG_KEY, []), body = $('log-rows');
  body.innerHTML = '';
  $('log-empty').hidden = log.length > 0; $('log-table').hidden = log.length === 0;
  for (const e of log) {
    const tr = document.createElement('tr');
    const when = new Date(e.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const cells = [when, e.device ?? '–', e.mode, `${e.minutes} min`, e.fps ?? '–', e.low ?? '–', e.hz ? `${e.hz} Hz` : '–', `${e.launch} s`, e.page ? `${e.page} s` : '–', e.roundTrip ? 'Yes' : 'No', e.build ?? '1.0'];
    for (const c of cells) { const td = document.createElement('td'); td.textContent = c; tr.appendChild(td); }
    body.appendChild(tr);
  }
}
const enter = mode => { state.roundTrip = !!state.pendingApp; state.pendingApp = null; enterXR(mode); };
$('enter-ar').addEventListener('click', () => enter('immersive-ar'));
$('enter-vr').addEventListener('click', () => enter('immersive-vr'));
$('app-dismiss').addEventListener('click', () => { state.pendingApp = null; showLanding(); });
$('reset-layout').addEventListener('click', () => { layout = { scale: 1, t: {} }; state.scale = 1; store.set(LAYOUT_KEY, layout); applyZone({ snap: true }); $('reset-done').hidden = false; });
$('clear-log').addEventListener('click', () => { store.del(LOG_KEY); renderLog(); });
const flat = on => { ui.hidden = on; $('menu-pill').hidden = !on; $('flatdock').hidden = !on; showLookUi(); };
$('hide-menu').addEventListener('click', () => flat(true));
$('menu-pill').addEventListener('click', () => flat(false));
for (const b of document.querySelectorAll('#flatdock button')) b.addEventListener('click', () => setDock(b.dataset.zone));
for (const b of document.querySelectorAll('#lookdock button')) b.addEventListener('click', () => setLook(b.dataset.look));
// the landing links switch in place (no reload) and go straight into the Investments room
for (const a of document.querySelectorAll('a[data-look]')) a.addEventListener('click', e => { e.preventDefault(); setLook(a.dataset.look); if (!xrReady) flat(true); });

let xrReady = false;
async function checkSupport() {
  const status = $('support');
  // a ?look= link on a phone or desktop goes straight into that look's room; in a headset you still tap Enter
  const autoFlat = () => { if (LOOK) flat(true); };
  if (!navigator.xr) {
    autoFlat();
    status.textContent = 'This device has no headset mode. Tap "Look around" for the flat preview.';
    $('enter-ar').disabled = true; $('enter-vr').disabled = true; return;
  }
  const [ar, vr] = await Promise.all([
    navigator.xr.isSessionSupported('immersive-ar').catch(() => false),
    navigator.xr.isSessionSupported('immersive-vr').catch(() => false),
  ]);
  $('enter-ar').disabled = !ar; $('enter-vr').disabled = !vr;
  xrReady = ar || vr;
  if (!xrReady) autoFlat();
  status.textContent = ar || vr ? 'Headset ready.' : 'No headset on this device. Tap "Look around" for the flat preview.';
}

// ---------- live data ----------
onLive(() => {
  redrawZone();
  if (rooms && live.paper.state === 'ok') {
    rooms.setTicker(live.paper.data.qualified.slice(0, 12).map(q => `${q.sym}  $${Number(q.last).toFixed(2)}  R/R ${Number(q.rr).toFixed(1)}`).join('    ·    ') + '    ·    APEX PAPER SCAN');
  }
});
loadLive();
setInterval(() => { if (document.visibilityState === 'visible') loadLive(); }, 10 * 60 * 1000);

// ---------- frame loop ----------
let lastTick = 0, lastT = 0;
renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.1, (t - lastT) / 1000) || 0; lastT = t;
  if (renderer.xr.isPresenting) {
    recordFrame(t);
    if (pendingRecenter > 0 && --pendingRecenter === 0) recenter();
  }
  if (t - lastTick > 1000) {
    lastTick = t;
    const tm = state.timer;
    if (tm.running) {
      tm.left = Math.max(0, (tm.endAt - Date.now()) / 1000);
      if (tm.left <= 0) tm.running = false;
      if (state.dock === 'study') panels.session.redraw();
    }
    const minute = new Date().getMinutes();
    if (minute !== state.minute) { state.minute = minute; if (state.dock === 'ops') panels.today.redraw(); }
  }
  // ease every visible screen toward where it should be
  const k = 1 - Math.exp(-dt * 12);
  for (const [id] of SCREENS[state.dock]) {
    const p = panels[id];
    if (pointers.some(q => q.drag?.panel === p)) continue;
    p.mesh.position.lerp(p.goal.p, k); p.mesh.quaternion.slerp(p.goal.q, k);
    p.mesh.scale.setScalar(p.mesh.scale.x + (p.goal.s - p.mesh.scale.x) * k);
  }
  rooms?.tick(dt);
  updatePointers();
  renderer.render(scene, camera);
});

// ---------- start ----------
camera.rotation.set(yawPitch.pitch, yawPitch.yaw, 0, 'YXZ');
applyZone({ snap: true });
if (document.fonts) document.fonts.ready.then(() => { redrawZone(); dock.redraw(); });
$('build').textContent = `Build ${buildId()}`;
renderLog(); showLanding(); checkSupport();
buildRooms(renderer).then(async r => {
  rooms = r; stage.add(r.root);
  if (r.real?.id !== state.look) await r.setLook(state.look); // a look picked while the rooms were loading
  applyZone({ snap: true }); onLiveNow();
  // build the other two looks in the background so switching is instant and side by side
  setTimeout(() => LOOK_IDS.forEach(id => r.preload(id)), 1500);
}).catch(e => console.error('Rooms failed to build', e));

// lab test hook: fixed camera views for comparison screenshots (read only, no data)
window.__shq = {
  setLook, setDock,
  view(yaw, pitch = -0.08) { yawPitch.yaw = yaw; yawPitch.pitch = pitch; camera.rotation.set(pitch, yaw, 0, 'YXZ'); },
  status: () => ({ look: state.look, dock: state.dock, busy: state.lookBusy, built: rooms?.real?.id ?? null, name: rooms?.real?.name ?? null, build: buildId() }),
};
function onLiveNow() { if (live.paper.state === 'ok') rooms.setTicker(live.paper.data.qualified.slice(0, 12).map(q => `${q.sym}  $${Number(q.last).toFixed(2)}  R/R ${Number(q.rr).toFixed(1)}`).join('    ·    ') + '    ·    APEX PAPER SCAN'); }
Object.assign(window.__shq, { state, panels, dock, live, toggleFocus, enterXR, recenter });
Object.defineProperty(window.__shq, 'rooms', { get: () => rooms });
