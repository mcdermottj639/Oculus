// Spatial HQ V1: three panels and a dock, in mixed reality (passthrough) or a virtual office.
// Plain three.js + WebXR so it runs in Quest Browser, any desktop browser, and future headsets.
import * as THREE from 'three';
import { Panel, C, text, wrap, pill, rule, roundRect } from './panel.js';
import { APPS, appById, OPS, INVEST, SPORTS, CARDS } from './content.js';

const LAYOUT_KEY = 'shq.layout.v1';
const LOG_KEY = 'shq.testlog.v1';
const BUILD = '1.1.0';
// Real headset or not: emulator and desktop runs must never be mistaken for headset results.
const UA_QUEST = /OculusBrowser|Quest/i.test(navigator.userAgent);
let DEVICE = 'Desktop';

// ---------- storage (best effort: private windows or cleared data must not break the app) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

// ---------- state ----------
const state = {
  dock: 'study',          // which activity the center panel shows
  scale: 1,               // text size multiplier
  mode: null,             // 'immersive-ar' | 'immersive-vr' while in a session
  lastMode: 'immersive-ar',
  pendingApp: null,       // app chosen inside the headset, opened after the session ends
  roundTrip: false,       // true when re-entering after visiting an app
  study: { order: CARDS.map((_, i) => i), pos: 0, flipped: false, got: new Set() },
  timer: { total: 25 * 60, left: 25 * 60, running: false, endAt: 0 },
};

// ---------- renderer, scene, camera ----------
const canvasHost = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
canvasHost.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const ROOM = new THREE.Color('#131a2e');
scene.background = ROOM;
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 100);
camera.position.set(0, 1.2, 0);

// An emulator can copy the Quest's browser name but not its graphics chip, so the chip decides the label.
{
  let gpu = '';
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  } catch { /* leave blank */ }
  const chip = (gpu.match(/Adreno[^,)]*/i) || [''])[0].replace(/\(TM\)\s*/i, '').trim();
  if (chip) DEVICE = `Quest (${chip})`;
  else if (UA_QUEST) DEVICE = /swiftshader|llvmpipe|software|angle/i.test(gpu) ? 'Emulator' : 'Quest (chip not reported)';
  else DEVICE = 'Desktop';
}

// ---------- virtual office environment (hidden in mixed reality) ----------
const env = new THREE.Group();
scene.add(env);
{
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshBasicMaterial({ color: '#1b2440' }));
  floor.rotation.x = -Math.PI / 2;
  env.add(floor);
  for (const r of [1.5, 3, 4.5, 6]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.006, r + 0.006, 96), new THREE.MeshBasicMaterial({ color: '#2c3760' }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002;
    env.add(ring);
  }
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 6, 64, 1, true), new THREE.MeshBasicMaterial({ color: '#161e36', side: THREE.BackSide }));
  wall.position.y = 3;
  env.add(wall);
  // A row of tall window strips far away gives a sense of a room.
  for (let i = -3; i <= 3; i++) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.6), new THREE.MeshBasicMaterial({ color: '#24305a' }));
    const a = i * 0.32;
    win.position.set(Math.sin(a) * 8.3, 2.2, -Math.cos(a) * 8.3);
    win.rotation.y = -a;
    env.add(win);
  }
}

// ---------- workspace: three panels + dock, positioned relative to your head when you recenter ----------
const workspace = new THREE.Group();
workspace.position.set(0, 1.2, 0);
scene.add(workspace);

// Default seated layout: angle (radians, + is right), distance (m), height offset from eye level (m).
const DEFAULTS = {
  ops: { a: -0.72, r: 1.25, y: 0.02 },
  center: { a: 0, r: 1.2, y: 0.04 },
  brief: { a: 0.72, r: 1.25, y: 0.02 },
  dock: { a: 0, r: 0.9, y: -0.42, tilt: -0.45 },
};

function place(mesh, { a, r, y, tilt = 0 }) {
  mesh.position.set(r * Math.sin(a), y, -r * Math.cos(a));
  mesh.rotation.set(tilt, -a, 0, 'YXZ');
}

// ---------- panel drawing ----------
const PAD = 44;

function header(ctx, p, title, tag) {
  text(ctx, title, PAD, 110, { size: 44, weight: 600, display: true, color: C.ink });
  if (tag) {
    ctx.font = '500 24px "Inter",system-ui,sans-serif';
    const w = ctx.measureText(tag).width + 28;
    roundRect(ctx, p.W - PAD - w, 80, w, 40, 20); ctx.fillStyle = C.face2; ctx.fill();
    text(ctx, tag, p.W - PAD - w / 2, 108, { size: 24, weight: 500, color: C.soft, align: 'center' });
  }
}

function groupLabel(ctx, label, y, count, fg, bg) {
  text(ctx, label.toUpperCase(), PAD, y, { size: 24, weight: 600, color: C.soft });
  ctx.font = '600 24px "Inter",system-ui,sans-serif';
  pill(ctx, String(count), PAD + ctx.measureText(label.toUpperCase()).width + 16, y, fg, bg, 24);
}

function listRow(ctx, p, y, left, right) {
  rule(ctx, PAD, y - 40, p.W - PAD * 2);
  text(ctx, left, PAD, y, { size: 30, color: C.ink, max: p.W * 0.58 });
  text(ctx, right, p.W - PAD, y, { size: 24, color: C.soft, align: 'right', max: p.W * 0.34 });
}

function drawOps(ctx, p) {
  header(ctx, p, 'Operations HQ', 'Sample');
  let y = 180;
  groupLabel(ctx, 'Needs you', y, OPS.need.length, C.need, C.needBg); y += 58;
  for (const [l, r] of OPS.need) { listRow(ctx, p, y, l, r); y += 58; }
  y += 14;
  groupLabel(ctx, 'Blocked', y, OPS.blocked.length, C.blocked, C.blockedBg); y += 58;
  for (const [l, r] of OPS.blocked) { listRow(ctx, p, y, l, r); y += 58; }
  y += 14;
  groupLabel(ctx, 'Moving', y, OPS.moving.length, C.moving, C.movingBg); y += 58;
  for (const [l, r] of OPS.moving) { listRow(ctx, p, y, l, r); y += 58; }
  p.button('open-ops', PAD, p.H - PAD - 84, p.W - PAD * 2, 84, 'Open Operations HQ', () => openApp('ops'), { main: true });
}

function fmtClock(s) {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

function drawStudy(ctx, p) {
  const st = state.study, n = CARDS.length;
  header(ctx, p, 'FP513 deck', `${st.got.size} of ${n} learned`);
  // progress bar
  roundRect(ctx, PAD, 140, p.W - PAD * 2, 12, 6); ctx.fillStyle = C.face2; ctx.fill();
  roundRect(ctx, PAD, 140, Math.max(12, (p.W - PAD * 2) * st.got.size / n), 12, 6); ctx.fillStyle = C.ink; ctx.fill();

  const cx = PAD, cy = 180, cw = p.W - PAD * 2, ch = 380;
  if (st.pos >= st.order.length) {
    roundRect(ctx, cx, cy, cw, ch, 28); ctx.fillStyle = C.white; ctx.fill();
    text(ctx, 'Deck complete', cx + cw / 2, cy + 160, { size: 48, weight: 600, display: true, align: 'center' });
    text(ctx, `${st.got.size} of ${n} cards learned`, cx + cw / 2, cy + 220, { size: 30, color: C.soft, align: 'center' });
    p.button('restart', cx + cw / 2 - 180, cy + 260, 360, 80, 'Start over', restartDeck, { main: true });
  } else {
    const [q, a] = CARDS[st.order[st.pos]];
    const hover = p.hoverId === 'flip';
    roundRect(ctx, cx, cy, cw, ch, 28); ctx.fillStyle = C.white; ctx.fill();
    ctx.strokeStyle = hover ? C.lamp : C.line; ctx.lineWidth = hover ? 5 : 2; ctx.stroke();
    text(ctx, st.flipped ? 'ANSWER' : 'QUESTION', cx + 36, cy + 62, { size: 24, weight: 600, color: C.soft });
    wrap(ctx, st.flipped ? a : q, cx + 36, cy + 140, cw - 72, { size: 46, weight: 500, color: C.ink, lineH: 1.3 });
    text(ctx, st.flipped ? 'Tap to flip back' : 'Tap the card to see the answer', cx + 36, cy + ch - 32, { size: 28, color: C.soft });
    p.region('flip', cx, cy, cw, ch, () => { st.flipped = !st.flipped; redrawCenter(); });
    const bw = (cw - 20) / 2;
    p.button('again', cx, cy + ch + 24, bw, 84, 'Again', () => answer(false));
    p.button('got', cx + bw + 20, cy + ch + 24, bw, 84, 'Got it', () => answer(true), { main: true });
  }
  // Focus timer row
  const ty = p.H - PAD - 76;
  rule(ctx, PAD, ty - 24, p.W - PAD * 2);
  const t = state.timer;
  text(ctx, 'Focus', PAD, ty + 50, { size: 28, color: C.soft });
  text(ctx, t.left <= 0 ? 'Done' : fmtClock(t.left), PAD + 100, ty + 52, { size: 44, weight: 600, display: true, color: C.ink });
  p.button('timer', p.W - PAD - 420, ty, 200, 76, t.running ? 'Pause' : 'Start', toggleTimer, { size: 28 });
  p.button('timer-reset', p.W - PAD - 200, ty, 200, 76, 'Reset', resetTimer, { size: 28 });
}

function drawInvest(ctx, p) {
  header(ctx, p, 'Investments', 'Sample numbers');
  const colW = (p.W - PAD * 2 - 24) / 2;
  INVEST.accounts.forEach((acct, i) => {
    const x = PAD + i * (colW + 24), y = 170;
    roundRect(ctx, x, y, colW, 420, 24); ctx.fillStyle = C.white; ctx.fill();
    text(ctx, acct.name, x + 28, y + 58, { size: 32, weight: 600, display: true });
    text(ctx, 'Today', x + 28, y + 112, { size: 24, color: C.soft });
    text(ctx, acct.day, x + colW - 28, y + 112, { size: 32, weight: 600, align: 'right', color: acct.day.startsWith('−') ? C.blocked : C.moving });
    let ry = y + 190;
    for (const [name, chg] of acct.rows) {
      ctx.fillStyle = C.line; ctx.fillRect(x + 28, ry - 44, colW - 56, 2);
      text(ctx, name, x + 28, ry, { size: 28 });
      text(ctx, chg, x + colW - 28, ry, { size: 28, weight: 600, align: 'right', color: chg.startsWith('−') ? C.blocked : C.moving });
      ry += 70;
    }
  });
  wrap(ctx, 'Real Apex and Agentic positions arrive in V2, read only, from the Portfolio Dashboard.', PAD, 650, p.W - PAD * 2, { size: 26, color: C.soft });
  p.button('open-portfolio', PAD, p.H - PAD - 84, p.W - PAD * 2, 84, 'Open Portfolio', () => openApp('portfolio'), { main: true });
}

function drawSports(ctx, p) {
  header(ctx, p, 'Sports', 'Sample');
  let y = 220;
  for (const [l, r] of SPORTS) { listRow(ctx, p, y, l, r); y += 70; }
  const bw = (p.W - PAD * 2 - 40) / 3, by = p.H - PAD - 84;
  p.button('open-sports', PAD, by, bw, 84, 'Sports Hub', () => openApp('sports'), { main: true, size: 28 });
  p.button('open-survivor', PAD + bw + 20, by, bw, 84, 'Survivor', () => openApp('survivor'), { size: 28 });
  p.button('open-caddie', PAD + (bw + 20) * 2, by, bw, 84, 'Caddie HQ', () => openApp('caddie'), { size: 28 });
}

function drawOpsCenter(ctx, p) {
  header(ctx, p, "Today's plan", 'Sample');
  let y = 220;
  const all = [...OPS.need.map(r => [r[0], 'Needs you']), ...OPS.blocked.map(r => [r[0], 'Blocked']), ...OPS.moving.map(r => [r[0], r[1]])];
  for (const [l, r] of all) { listRow(ctx, p, y, l, r); y += 70; }
  p.button('open-ops-c', PAD, p.H - PAD - 84, p.W - PAD * 2, 84, 'Open Operations HQ', () => openApp('ops'), { main: true });
}

function drawCenter(ctx, p) {
  ({ study: drawStudy, invest: drawInvest, sports: drawSports, ops: drawOpsCenter })[state.dock](ctx, p);
}

function drawBrief(ctx, p) {
  const now = new Date();
  header(ctx, p, 'Today', now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  text(ctx, now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }), PAD, 160, { size: 28, color: C.soft });
  let y = 240;
  for (const [l, r] of [['2 items need you', 'Sample'], [`FP513: ${CARDS.length - state.study.got.size} cards to go`, 'Study'], ['Markets open 9:30 AM ET', 'Weekdays']]) {
    listRow(ctx, p, y, l, r); y += 64;
  }
  text(ctx, 'OPEN AN APP', PAD, y + 20, { size: 24, weight: 600, color: C.soft });
  const cols = 2, gap = 16, tw = (p.W - PAD * 2 - gap) / cols, th = 92;
  APPS.forEach((app, i) => {
    const x = PAD + (i % cols) * (tw + gap), ty = y + 44 + Math.floor(i / cols) * (th + gap);
    const hover = p.hoverId === 'app-' + app.id;
    roundRect(ctx, x, ty, tw, th, 18); ctx.fillStyle = hover ? C.line : C.face2; ctx.fill();
    if (hover) { ctx.strokeStyle = C.lamp; ctx.lineWidth = 4; ctx.stroke(); }
    text(ctx, app.name, x + 22, ty + 42, { size: 28, weight: 600, max: tw - 40 });
    text(ctx, app.note, x + 22, ty + 74, { size: 22, color: C.soft });
    p.region('app-' + app.id, x, ty, tw, th, () => openApp(app.id));
  });
}

const ZONES = [['ops', 'Operations'], ['invest', 'Investments'], ['sports', 'Sports'], ['study', 'Study']];

function drawDock(ctx, p) {
  const gap = 12, x0 = 24;
  const zw = (p.W - x0 * 2 - gap * 3) / 4;
  ZONES.forEach(([id, label], i) => {
    p.button('zone-' + id, x0 + i * (zw + gap), 22, zw, 86, label, () => setDock(id), { active: state.dock === id, size: 28 });
  });
  const tools = [
    ['recenter', 'Recenter', recenter],
    ['smaller', 'Text −', () => setScale(state.scale - 0.1)],
    ['bigger', 'Text +', () => setScale(state.scale + 0.1)],
    ['mode', state.mode === 'immersive-vr' ? 'Mixed reality' : 'Virtual office', switchMode],
    ['exit', 'Exit', exitXR],
  ];
  const tw = (p.W - x0 * 2 - gap * 4) / 5;
  tools.forEach(([id, label, fn], i) => p.button(id, x0 + i * (tw + gap), 124, tw, 76, label, fn, { size: 24 }));
}

// ---------- build panels ----------
const panels = {
  ops: new Panel({ id: 'ops', w: 0.72, h: 0.68, px: 900, draw: drawOps }),
  center: new Panel({ id: 'center', w: 0.92, h: 0.86, px: 1100, draw: drawCenter }),
  brief: new Panel({ id: 'brief', w: 0.72, h: 0.68, px: 900, draw: drawBrief }),
  dock: new Panel({ id: 'dock', w: 0.92, h: 0.19, px: 1100, draw: drawDock, bg: C.dockBg, radius: 40, grab: false }),
};
// Dock buttons use dark styling: re-tint the shared button colors for the dock only.
const dockDraw = panels.dock.draw;
panels.dock.draw = (ctx, p) => {
  const saved = { face2: C.face2, line: C.line, ink: C.ink, face: C.face };
  Object.assign(C, { face2: '#24305a', line: C.dockLine, ink: C.onDock });
  try { dockDraw(ctx, p); } finally { Object.assign(C, saved); }
};

const interactive = [];
for (const p of Object.values(panels)) {
  workspace.add(p.mesh);
  interactive.push(p.mesh);
}

function applyLayout() {
  const saved = store.get(LAYOUT_KEY, null);
  state.scale = saved?.scale ?? 1;
  for (const [id, p] of Object.entries(panels)) {
    const s = saved?.panels?.[id];
    if (s) { p.mesh.position.fromArray(s.p); p.mesh.quaternion.fromArray(s.q); }
    else place(p.mesh, DEFAULTS[id]);
  }
  applyScale();
}

function saveLayout() {
  const out = { scale: state.scale, panels: {} };
  for (const [id, p] of Object.entries(panels)) out.panels[id] = { p: p.mesh.position.toArray(), q: p.mesh.quaternion.toArray() };
  store.set(LAYOUT_KEY, out);
}

function applyScale() {
  for (const p of Object.values(panels)) p.mesh.scale.setScalar(state.scale);
}

function setScale(v) {
  state.scale = Math.round(Math.min(1.6, Math.max(0.8, v)) * 10) / 10;
  applyScale(); saveLayout();
}

function setDock(id) { state.dock = id; panels.center.hoverId = null; redrawCenter(); panels.dock.redraw(); }
function redrawCenter() { panels.center.redraw(); }

function answer(gotIt) {
  const st = state.study, card = st.order[st.pos];
  if (gotIt) { st.got.add(card); st.pos++; }
  else { st.order.splice(st.pos, 1); st.order.splice(Math.min(st.pos + 3, st.order.length), 0, card); }
  st.flipped = false;
  redrawCenter(); panels.brief.redraw();
}

function restartDeck() {
  Object.assign(state.study, { order: CARDS.map((_, i) => i), pos: 0, flipped: false, got: new Set() });
  redrawCenter(); panels.brief.redraw();
}

function toggleTimer() {
  const t = state.timer;
  if (t.left <= 0) t.left = t.total;
  if (t.running) { t.left = Math.max(0, (t.endAt - Date.now()) / 1000); t.running = false; }
  else { t.endAt = Date.now() + t.left * 1000; t.running = true; }
  redrawCenter();
}
function resetTimer() { Object.assign(state.timer, { left: state.timer.total, running: false }); redrawCenter(); }

// ---------- recenter: put the workspace in front of where you're looking ----------
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
function recenter() {
  camera.getWorldPosition(_v);
  camera.getWorldDirection(_q.__dir || (_q.__dir = new THREE.Vector3()));
  const f = _q.__dir;
  const yaw = Math.atan2(-f.x, -f.z);
  workspace.position.copy(_v);
  workspace.rotation.set(0, yaw, 0);
  env.position.set(_v.x, 0, _v.z);
  env.rotation.set(0, yaw, 0);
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
  line.scale.z = 2;
  ctrl.add(line);
  scene.add(ctrl);
  const ptr = makePointer('xr');
  ptr.ctrl = ctrl; ptr.line = line; ptr.active = false;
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
    if (ptr.drag) { dragTo(ptr, ray); }
    const hits = raycaster.intersectObjects(interactive, false);
    const h = hits[0];
    if (h) {
      const panel = h.object.userData.panel;
      const region = panel.hit(h.uv);
      ptr.hit = { panel, region, distance: h.distance, point: h.point };
      ptr.dot.position.copy(h.point); ptr.dot.visible = true;
      if (ptr.line) ptr.line.scale.z = h.distance;
      if (region && !hovers.has(panel)) hovers.set(panel, region.id);
    } else {
      ptr.hit = null; ptr.dot.visible = false;
      if (ptr.line) ptr.line.scale.z = 2;
    }
  }
  for (const p of Object.values(panels)) p.setHover(hovers.get(p) ?? null);
}

function press(ptr) {
  if (!ptr.hit) { updatePointers(); }
  const h = ptr.hit;
  if (!h || !h.region) return false;
  if (h.region.action === 'grab') { ptr.drag = { panel: h.panel, dist: h.distance }; return true; }
  h.region.action();
  return true;
}

const _t = new THREE.Vector3(), _head = new THREE.Vector3();
function dragTo(ptr, ray) {
  const mesh = ptr.drag.panel.mesh;
  _t.copy(ray.direction).multiplyScalar(ptr.drag.dist).add(ray.origin);
  // keep the grab bar under the pointer: the bar sits near the top edge
  _t.y -= (ptr.drag.panel.h * state.scale) / 2 - 0.03;
  workspace.worldToLocal(_t);
  mesh.position.copy(_t);
  camera.getWorldPosition(_head);
  workspace.worldToLocal(_head);
  const dx = _head.x - mesh.position.x, dz = _head.z - mesh.position.z;
  mesh.rotation.set(0, Math.atan2(dx, dz), 0, 'YXZ');
}

function endDrag(ptr) {
  if (ptr.drag) { ptr.drag = null; saveLayout(); }
}

// Desktop: click panels with the mouse, drag empty space to look around.
let look = null;
const yawPitch = { yaw: 0, pitch: 0 };
renderer.domElement.addEventListener('pointermove', e => {
  mouse.ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  if (look) {
    yawPitch.yaw = look.yaw - (e.clientX - look.x) * 0.004;
    yawPitch.pitch = Math.max(-1.2, Math.min(1.2, look.pitch - (e.clientY - look.y) * 0.004));
    camera.rotation.set(yawPitch.pitch, yawPitch.yaw, 0, 'YXZ');
  }
});
renderer.domElement.addEventListener('pointerdown', e => {
  mouse.ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  updatePointers();
  if (!press(mouse)) look = { x: e.clientX, y: e.clientY, yaw: yawPitch.yaw, pitch: yawPitch.pitch };
});
window.addEventListener('pointerup', () => { look = null; endDrag(mouse); });
renderer.domElement.addEventListener('pointerleave', () => mouse.ndc.set(9, 9));

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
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
    // Entry time runs from the tap (before the permission prompt) to the first frame in the headset.
    rec.launchMs = Math.round(performance.now() - rec.tapAt);
    // Page-to-VR: from the page starting to load to that first frame. Only meaningful for the first entry.
    rec.pageMs = rec.first ? Math.round(performance.now()) : null;
    firstEntry = false;
    rec.firstFrame = t; rec.winStart = t;
  }
  rec.frames++; rec.winFrames++;
  if (t - rec.winStart >= 1000) {
    const fps = rec.winFrames * 1000 / (t - rec.winStart);
    // ignore the first two seconds while the session settles
    if (t - rec.firstFrame > 2000) rec.fpsLow = rec.fpsLow === null ? fps : Math.min(rec.fpsLow, fps);
    rec.winStart = t; rec.winFrames = 0;
    // The refresh rate the headset says the session is running at (not our own frame count).
    if (session && typeof session.frameRate === 'number') rec.hz = session.frameRate;
  }
  rec.lastFrame = t;
}
function finishRecord() {
  if (!rec || rec.launchMs === null) { rec = null; return; }
  const secs = (rec.lastFrame - rec.firstFrame) / 1000;
  const entry = {
    at: rec.start, mode: rec.mode === 'immersive-ar' ? 'Mixed reality' : 'Virtual office',
    minutes: Math.round(secs / 6) / 10,
    fps: secs > 0 ? Math.round(rec.frames / secs) : null,
    low: rec.fpsLow === null ? null : Math.round(rec.fpsLow),
    launch: Math.round(rec.launchMs / 100) / 10,
    page: rec.pageMs === null ? null : Math.round(rec.pageMs / 100) / 10,
    hz: rec.hz === null ? null : Math.round(rec.hz),
    device: DEVICE,
    build: BUILD,
    roundTrip: rec.roundTrip,
    app: state.pendingApp ? appById(state.pendingApp).name : null,
  };
  const log = store.get(LOG_KEY, []);
  log.unshift(entry);
  store.set(LOG_KEY, log.slice(0, 30));
  rec = null;
  renderLog();
}

// ---------- entering and leaving the headset ----------
async function enterXR(mode) {
  if (!navigator.xr) return;
  const tapAt = performance.now();
  try {
    const s = await navigator.xr.requestSession(mode, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] });
    session = s;
    state.mode = mode; state.lastMode = mode;
    const ar = mode === 'immersive-ar';
    scene.background = ar ? null : ROOM;
    renderer.setClearColor(0x000000, ar ? 0 : 1);
    env.visible = !ar;
    startRecord(mode, tapAt);
    state.roundTrip = false;
    s.addEventListener('end', onSessionEnd);
    await renderer.xr.setSession(s);
    // Ask for 90 Hz when the headset offers it and isn't already there.
    try {
      const rates = s.supportedFrameRates ? Array.from(s.supportedFrameRates) : [];
      if (s.updateTargetFrameRate && rates.includes(90) && s.frameRate < 90) await s.updateTargetFrameRate(90);
    } catch { /* keep the default rate */ }
    pendingRecenter = 8;
    panels.dock.redraw();
    ui.hidden = true;
  } catch (err) {
    showError(`The headset didn't start: ${err.message || err}. Try again, or restart the Quest browser.`);
  }
}

function onSessionEnd() {
  finishRecord();
  session = null; state.mode = null;
  scene.background = ROOM; renderer.setClearColor(0x000000, 1); env.visible = true;
  camera.position.set(0, 1.2, 0); camera.rotation.set(yawPitch.pitch, yawPitch.yaw, 0, 'YXZ');
  workspace.position.set(0, 1.2, 0); workspace.rotation.set(0, 0, 0);
  env.position.set(0, 0, 0); env.rotation.set(0, 0, 0);
  ui.hidden = false;
  showLanding();
}

function exitXR() { if (session) session.end(); }

function switchMode() {
  state.nextMode = state.mode === 'immersive-ar' ? 'immersive-vr' : 'immersive-ar';
  exitXR();
}

function openApp(id) {
  state.pendingApp = id;
  if (session) session.end(); else showLanding();
}

let pendingRecenter = 0;

// ---------- 2D page (outside the headset view) ----------
const ui = document.getElementById('ui');
const $ = id => document.getElementById(id);

function showError(msg) { const e = $('error'); e.textContent = msg; e.hidden = false; }

function showLanding() {
  $('error').hidden = true;
  const app = state.pendingApp ? appById(state.pendingApp) : null;
  $('app-card').hidden = !app;
  if (app) {
    $('app-name').textContent = app.name;
    $('app-link').href = app.url;
    $('app-link').textContent = `Open ${app.name}`;
  }
  // Highlight the mode you asked to switch to, else the one you used last.
  const want = state.nextMode || state.lastMode;
  $('enter-ar').classList.toggle('primary', want === 'immersive-ar');
  $('enter-vr').classList.toggle('primary', want === 'immersive-vr');
  state.nextMode = null;
}

function renderLog() {
  const log = store.get(LOG_KEY, []);
  const body = $('log-rows');
  body.innerHTML = '';
  $('log-empty').hidden = log.length > 0;
  $('log-table').hidden = log.length === 0;
  for (const e of log) {
    const tr = document.createElement('tr');
    const when = new Date(e.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const cells = [when, e.device ?? '–', e.mode, `${e.minutes} min`, e.fps ?? '–', e.low ?? '–', e.hz ? `${e.hz} Hz` : '–', `${e.launch} s`, e.page ? `${e.page} s` : '–', e.roundTrip ? 'Yes' : 'No', e.build ?? '1.0'];
    for (const c of cells) { const td = document.createElement('td'); td.textContent = c; tr.appendChild(td); }
    body.appendChild(tr);
  }
}

$('enter-ar').addEventListener('click', () => { state.roundTrip = !!state.pendingApp; state.pendingApp = null; enterXR('immersive-ar'); });
$('enter-vr').addEventListener('click', () => { state.roundTrip = !!state.pendingApp; state.pendingApp = null; enterXR('immersive-vr'); });
$('app-dismiss').addEventListener('click', () => { state.pendingApp = null; showLanding(); });
$('reset-layout').addEventListener('click', () => { store.del(LAYOUT_KEY); applyLayout(); $('reset-done').hidden = false; });
$('clear-log').addEventListener('click', () => { store.del(LOG_KEY); renderLog(); });

async function checkSupport() {
  const status = $('support');
  if (!navigator.xr) {
    status.textContent = 'No headset found. This is the desktop preview: click panels, drag empty space to look around.';
    $('enter-ar').disabled = true; $('enter-vr').disabled = true;
    return;
  }
  const [ar, vr] = await Promise.all([
    navigator.xr.isSessionSupported('immersive-ar').catch(() => false),
    navigator.xr.isSessionSupported('immersive-vr').catch(() => false),
  ]);
  $('enter-ar').disabled = !ar; $('enter-vr').disabled = !vr;
  status.textContent = ar || vr ? 'Headset ready.' : 'This browser has WebXR but no headset. Desktop preview below.';
}

// ---------- frame loop ----------
let lastTick = 0;
renderer.setAnimationLoop((t, frame) => {
  if (renderer.xr.isPresenting) {
    recordFrame(t);
    if (pendingRecenter > 0 && --pendingRecenter === 0) recenter();
  }
  // once a second: timer and clock
  if (t - lastTick > 1000) {
    lastTick = t;
    const tm = state.timer;
    if (tm.running) {
      tm.left = Math.max(0, (tm.endAt - Date.now()) / 1000);
      if (tm.left <= 0) tm.running = false;
      if (state.dock === 'study') redrawCenter();
    }
    const minute = new Date().getMinutes();
    if (minute !== state.minute) { state.minute = minute; panels.brief.redraw(); }
  }
  updatePointers();
  renderer.render(scene, camera);
});

// ---------- start ----------
applyLayout();
for (const p of Object.values(panels)) p.redraw();
if (document.fonts) document.fonts.ready.then(() => { for (const p of Object.values(panels)) p.redraw(); });
$('build').textContent = `Build ${BUILD}`;
renderLog();
showLanding();
checkSupport();
window.__shq = { state, panels, enterXR, recenter };
