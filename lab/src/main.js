// Spatial HQ: four rooms (or mixed reality), each with its own screens showing live data.
// Plain three.js + WebXR so it runs in Quest Browser, any desktop browser, and future headsets.
import * as THREE from 'three';
import { Panel, C } from './panel.js?v=d589df7';
import { appById, CARDS } from './content.js?v=d589df7';
import { live, onLive, loadLive } from './live.js?v=d589df7';
import { makeViews } from './views.js?v=d589df7';
import { buildRooms, SPOTS } from './rooms.js?v=d589df7';
const BUILD_BASE = '2.0.0-lab';
const buildId = () => BUILD_BASE;
const prefix = location.pathname.includes('/lab/') || BUILD_BASE.endsWith('-lab') ? 'shq.lab.' : 'shq.';
const LAYOUT_KEY = prefix + 'layout.v3',
  LOG_KEY = prefix + 'testlog.v1';
const STUDY_KEY = prefix + 'study.v1',
  ROOM_KEY = prefix + 'room';
const legacyLink = new URLSearchParams(location.search).has('look');
const EYE = 1.2; // the seated eye height the rooms are designed around, in metres

// ---------- storage (best effort: private windows or cleared data must not break the app) ----------
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* ignore */
    }
  },
  del(k) {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

// ---------- state ----------
const state = {
  dock: legacyLink ? 'invest' : store.get(ROOM_KEY, 'invest'),
  look: 'a',
  scale: 1,
  tools: false,
  mode: null, // 'immersive-ar' | 'immersive-vr' while in a session
  lastMode: 'immersive-vr',
  pendingApp: null,
  roundTrip: false,
  focus: null, // id of the screen pulled up close, if any
  sel: null, // selected name: { kind: 'apex' (paper candidate) | 'pos' (paper position) | 'agentic', id }
  game: null, // selected NFL game id
  study: { order: CARDS.map((_, i) => i), pos: 0, flipped: false, got: new Set() },
  timer: { total: 25 * 60, left: 25 * 60, running: false, endAt: 0 },
};
const validRooms = ['ops', 'invest', 'sports', 'study'];
try {
  const resume = JSON.parse(sessionStorage.getItem(prefix + 'return'));
  sessionStorage.removeItem(prefix + 'return');
  if (
    !legacyLink &&
    validRooms.includes(resume?.dock) &&
    resume.dock === state.dock &&
    ['pos', 'apex', 'agentic'].includes(resume.sel?.kind) &&
    typeof resume.sel.id === 'string'
  )
    state.sel = resume.sel;
} catch {}
if (!validRooms.includes(state.dock)) state.dock = 'invest';
let layout = store.get(LAYOUT_KEY, null);
if (!layout?.t || typeof layout.t !== 'object') layout = { scale: 1, t: {} };
state.scale = Math.min(1.25, Math.max(0.8, Number(layout.scale) || 1));
let undo = null;
const saved = store.get(STUDY_KEY, null);
const validCard = (n) => Number.isInteger(n) && n >= 0 && n < CARDS.length;
if (
  Array.isArray(saved?.order) &&
  saved.order.length === CARDS.length &&
  new Set(saved.order).size === CARDS.length &&
  saved.order.every(validCard) &&
  Number.isInteger(saved.pos) &&
  saved.pos >= 0 &&
  saved.pos <= CARDS.length
) {
  state.study = {
    order: saved.order,
    pos: saved.pos,
    flipped: !!saved.flipped,
    got: new Set(saved.order.slice(0, saved.pos)),
  };
  const t = saved.timer;
  if (Number.isFinite(t?.left) && Number.isFinite(t.endAt)) {
    const left = Math.max(0, Math.min(1500, t.running ? (t.endAt - Date.now()) / 1000 : t.left));
    state.timer = { total: 1500, left, running: !!t.running && left > 0, endAt: t.endAt };
  }
}
function saveStudy() {
  const { order, pos, flipped } = state.study;
  store.set(STUDY_KEY, { order, pos, flipped, timer: state.timer });
}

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
  } catch {
    /* leave blank */
  }
  const chip = (gpu.match(/Adreno[^,)]*/i) || [''])[0].replace(/\(TM\)\s*/i, '').trim();
  if (chip) DEVICE = `Quest (${chip})`;
  else if (UA_QUEST)
    DEVICE = /swiftshader|llvmpipe|software|angle/i.test(gpu) ? 'Emulator' : 'Quest (chip not reported)';
}

// ---------- stage: everything is placed relative to your seat; recentering moves the stage to you ----------
const stage = new THREE.Group();
const rig = new THREE.Group();
scene.add(rig);
rig.add(stage);
let rooms = null; // built after the furniture loads; screens work before that

// ---------- screens ----------
const ZONES = [
  ['ops', 'Operations'],
  ['invest', 'Investments'],
  ['sports', 'Sports'],
  ['study', 'Study'],
];
const SCREENS = {
  ops: [
    ['needs', 900, 850],
    ['health', 1100, 1028],
    ['today', 900, 850],
  ],
  invest: [
    ['hero', 2200, 740],
    ['apex', 1000, 1100],
    ['agentic', 1000, 1100],
    ['desk', 1300, 560],
  ], // market wall, Apex left, Agentic right, research desk
  sports: [
    ['board', 1600, 907],
    ['game', 1100, 1028],
  ],
  study: [
    ['deck', 1100, 1028],
    ['session', 900, 850],
  ],
};

const act = {
  openApp,
  setDock,
  redrawZone,
  onPick() {
    if (state.focus) focusPanel('hero');
    else if (!state.mode) resetView();
    reader.scrollTop = 0;
  },
  answer(gotIt) {
    const st = state.study,
      card = st.order[st.pos];
    if (gotIt) {
      st.got.add(card);
      st.pos++;
    } else {
      st.order.splice(st.pos, 1);
      st.order.splice(Math.min(st.pos + 3, st.order.length), 0, card);
    }
    st.flipped = false;
    redrawZone();
  },
  restartDeck() {
    Object.assign(state.study, { order: CARDS.map((_, i) => i), pos: 0, flipped: false, got: new Set() });
    redrawZone();
  },
  toggleTimer() {
    const t = state.timer;
    if (t.left <= 0) t.left = t.total;
    if (t.running) {
      t.left = Math.max(0, (t.endAt - Date.now()) / 1000);
      t.running = false;
    } else {
      t.endAt = Date.now() + t.left * 1000;
      t.running = true;
    }
    redrawZone();
  },
  resetTimer() {
    Object.assign(state.timer, { left: state.timer.total, running: false });
    redrawZone();
  },
};
const views = makeViews({ state, act });

const panels = {}; // id → Panel
const zoneOf = {}; // id → zone
for (const [zone, list] of Object.entries(SCREENS))
  for (const [id, px, ph] of list) {
    const p = new Panel({ id, w: 1, h: ph / px, px, draw: views[id] });
    p.goal = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 };
    p.mesh.visible = false;
    panels[id] = p;
    zoneOf[id] = zone;
    stage.add(p.mesh);
  }

const labels = {
  hero: 'Wall',
  apex: 'Apex',
  agentic: 'Agentic',
  desk: 'Research',
  needs: 'Queue',
  health: 'Status',
  today: 'Today',
  board: 'Scores',
  game: 'Game',
  deck: 'Cards',
  session: 'Timer',
};
function saveLayout() {
  layout.scale = state.scale;
  store.set(LAYOUT_KEY, layout);
}
function resetLayout(all = false) {
  undo = structuredClone(layout);
  if (all) layout = { t: {} };
  else for (const [id] of SCREENS[state.dock]) delete layout.t[slot(id)];
  state.scale = 1;
  state.focus = null;
  saveLayout();
  applyZone({ snap: true });
}
function undoLayout() {
  if (!undo) return;
  layout = undo;
  undo = null;
  state.scale = layout.scale || 1;
  saveLayout();
  applyZone({ snap: true });
}
function drawDock(ctx, p) {
  function row(y, items) {
    const w = (p.W - 32 - (items.length - 1) * 12) / items.length;
    items.forEach(([id, label, fn, on], i) =>
      p.button(id, 16 + i * (w + 12), y, w, 84, label, fn, { active: on, size: 31 }),
    );
  }
  row(
    16,
    ZONES.map(([id, label]) => ['zone-' + id, label, () => setDock(id), state.dock === id]),
  );
  row(112, [
    ['all', 'Room view', () => focusPanel(null), !state.focus],
    ...SCREENS[state.dock].map(([id]) => ['focus-' + id, labels[id], () => focusPanel(id), state.focus === id]),
  ]);
  row(208, [
    ['recenter', 'Recenter', recenter],
    [
      'layout',
      state.tools ? 'Done' : 'Layout',
      () => {
        state.tools = !state.tools;
        applyZone();
      },
      state.tools,
    ],
    ['mode', state.mode === 'immersive-vr' ? 'Passthrough' : 'Virtual room', switchMode],
    ['exit', 'Exit', exitXR],
  ]);
  if (state.tools)
    row(304, [
      ['smaller', 'Focus −', () => setScale(state.scale - 0.1)],
      ['bigger', 'Focus +', () => setScale(state.scale + 0.1)],
      [
        'hand',
        layout.left ? 'Dock right' : 'Dock left',
        () => {
          layout.left = !layout.left;
          saveLayout();
          applyZone();
        },
      ],
      ['undo', undo ? 'Undo' : 'No undo', undoLayout],
      ['reset', 'Reset room', () => resetLayout()],
    ]);
}
const dock = new Panel({
  id: 'dock',
  w: 0.68,
  h: (0.68 * 404) / 1100,
  px: 1100,
  bg: 'rgba(0,0,0,0)',
  radius: 0,
  grab: false,
  draw: (ctx, p) => {
    ctx.fillStyle = '#0c182af5';
    ctx.beginPath();
    ctx.roundRect(0, 0, p.W, state.tools ? 404 : 308, 28);
    ctx.fill();
    const saved = { face2: C.face2, line: C.line, ink: C.ink };
    Object.assign(C, { face2: '#24305a', line: C.dockLine, ink: C.onDock });
    try {
      drawDock(ctx, p);
    } finally {
      Object.assign(C, saved);
    }
  },
});
stage.add(dock.mesh);

const space = () => (state.mode === 'immersive-ar' ? 'mr' : 'room');
const slot = (id) => space() + ':' + id;
const _e = new THREE.Euler();

function defaultSpot(id) {
  const zone = zoneOf[id],
    spot = SPOTS[zone][id];
  if (space() === 'room') return spot;
  // mixed reality: the room's screens side by side in an arc at eye level, spaced so none overlap
  // Investments keeps its room order (Apex · wall · Agentic) with the research desk tilted below the wall
  if (id === 'desk') return { p: [0, EYE - 0.46, -0.8], ry: 0, rx: -0.6, w: 0.8 };
  const row = zone === 'invest' ? ['apex', 'hero', 'agentic'] : SCREENS[zone].map((s) => s[0]),
    R = row.length > 2 ? 1.5 : 1.3,
    GAP = 0.08;
  const wOf = (k) => (k === 'board' ? 1.3 : k === 'hero' ? 1.5 : Math.min(SPOTS[zone][k].w, 0.8));
  const angs = [];
  let t = 0;
  row.forEach((k, j) => {
    if (j) t += ((wOf(row[j - 1]) + wOf(k)) / 2 + GAP) / R;
    angs.push(t);
  });
  const a = angs[row.indexOf(id)] - t / 2;
  return { p: [R * Math.sin(a), EYE + 0.03, -R * Math.cos(a)], ry: -a, rx: 0, w: wOf(id) };
}

function setGoal(p) {
  const d = defaultSpot(p.id),
    saved = layout.t[slot(p.id)];
  if (state.focus === p.id) {
    const wide = p.id === 'board' || p.id === 'hero' || p.id === 'desk';
    p.goal.p.set(0, EYE + 0.04, -1.22);
    p.goal.q.identity();
    p.goal.s = (wide ? 1.82 : 1.14) * state.scale;
  } else {
    if (
      Array.isArray(saved?.p) &&
      saved.p.length === 3 &&
      saved.p.every(Number.isFinite) &&
      Array.isArray(saved.q) &&
      saved.q.length === 4 &&
      saved.q.every(Number.isFinite)
    ) {
      p.goal.p.fromArray(saved.p);
      p.goal.q.fromArray(saved.q).normalize();
    } else {
      p.goal.p.fromArray(d.p);
      p.goal.q.setFromEuler(_e.set(d.rx, d.ry, 0, 'YXZ'));
    }
    p.goal.s = d.w;
  }
  p.focused = state.focus === p.id;
  p.setCurve(space() === 'room' && !p.focused ? d.curve || 0 : 0);
}

let interactive = [dock.mesh];
function applyZone({ snap = false } = {}) {
  for (const p of Object.values(panels)) {
    const on = zoneOf[p.id] === state.dock && (!state.focus || state.focus === p.id);
    if (on) {
      setGoal(p);
      if (!p.mesh.visible || snap) {
        p.mesh.position.copy(p.goal.p);
        p.mesh.quaternion.copy(p.goal.q);
        p.mesh.scale.setScalar(p.goal.s);
      }
      p.redraw();
    }
    if (zoneOf[p.id] !== state.dock) p.release();
    p.mesh.visible = on;
  }
  const presenting = !!state.mode;
  interactive = [
    ...(presenting ? [dock.mesh] : []),
    ...Object.values(panels)
      .filter((p) => p.mesh.visible)
      .map((p) => p.mesh),
  ];
  // Beside the desk, angled toward the eye and below the side screens.
  const side = layout.left ? -1 : 1;
  dock.mesh.position.set(side * 0.7, 0.65, -0.46);
  dock.mesh.rotation.set(-0.58, -side * 0.99, 0, 'YXZ');
  dock.mesh.visible = presenting;
  dock.redraw();
  rig.updateMatrixWorld(true);
  updateFlat();
  if (rooms) {
    rooms.root.visible = space() === 'room';
    rooms.setZone(state.dock);
  }
  // the realistic room is lit from its skyline photo and tone mapped like a camera; everything else stays as it was
  const realOn = !!(rooms?.real && rooms.real.zone === state.dock && space() === 'room');
  renderer.toneMapping = realOn ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = realOn ? rooms.real.exposure : 1;
  scene.environment = realOn ? rooms.real.env : null;
}

function redrawZone() {
  if (state.dock === 'study') saveStudy();
  for (const [id] of SCREENS[state.dock]) if (panels[id].mesh.visible) panels[id].redraw();
}
function setDock(id) {
  if (!validRooms.includes(id)) return;
  state.dock = id;
  store.set(ROOM_KEY, id);
  state.focus = null;
  if (!state.mode) resetView();
  applyZone({ snap: true });
}
function focusPanel(id) {
  if (id && zoneOf[id] !== state.dock) return;
  state.focus = id;
  if (!state.mode) resetView();
  applyZone({ snap: true });
}
function toggleFocus(p) {
  focusPanel(state.focus === p.id ? null : p.id);
}
function setScale(v) {
  state.scale = Math.round(Math.min(1.25, Math.max(0.8, v)) * 100) / 100;
  saveLayout();
  focusPanel(state.focus || SCREENS[state.dock][0][0]);
}
// ---------- recenter: bring the stage to where you sit and face ----------
const _v = new THREE.Vector3(),
  _f = new THREE.Vector3();
function recenter() {
  camera.getWorldPosition(_v);
  camera.getWorldDirection(_f);
  rig.position.set(_v.x, 0, _v.z);
  rig.rotation.set(0, Math.atan2(-_f.x, -_f.z), 0);
  const eye = THREE.MathUtils.clamp(_v.y, 0.8, 2.2);
  stage.position.y = eye - EYE;
  rooms?.setEyeHeight?.(eye);
}

// ---------- pointers: controllers or hands in XR, the mouse on a desktop ----------
const raycaster = new THREE.Raycaster();
const pointers = [];
const _m = new THREE.Matrix4();

function makePointer(source) {
  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(0.008, 12, 8),
    new THREE.MeshBasicMaterial({ color: C.lamp, depthTest: false }),
  );
  dot.renderOrder = 999;
  dot.visible = false;
  scene.add(dot);
  return { source, dot, line: null, hit: null, drag: null, active: true };
}
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const line = new THREE.Line(
    geo,
    new THREE.LineBasicMaterial({ color: C.lamp, transparent: true, opacity: 0.7 }),
  );
  line.scale.z = 2;
  ctrl.add(line);
  scene.add(ctrl);
  const ptr = makePointer('xr');
  ptr.ctrl = ctrl;
  ptr.line = line;
  ptr.active = false;
  ctrl.addEventListener('connected', () => {
    ptr.active = true;
  });
  ctrl.addEventListener('disconnected', () => {
    ptr.active = false;
    ptr.dot.visible = false;
    endDrag(ptr);
  });
  ctrl.addEventListener('selectstart', () => press(ptr));
  ctrl.addEventListener('selectend', () => endDrag(ptr));
  pointers.push(ptr);
}
const mouse = makePointer('mouse');
mouse.ndc = new THREE.Vector2(9, 9);
pointers.push(mouse);

function rayFor(ptr) {
  if (ptr.source === 'mouse') {
    raycaster.setFromCamera(ptr.ndc, camera);
    return raycaster.ray;
  }
  _m.identity().extractRotation(ptr.ctrl.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(ptr.ctrl.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(_m);
  return raycaster.ray;
}

function updatePointers() {
  const hovers = new Map();
  for (const ptr of pointers) {
    if (!ptr.active || (ptr.source === 'xr') !== renderer.xr.isPresenting) {
      ptr.dot.visible = false;
      ptr.hit = null;
      continue;
    }
    const ray = rayFor(ptr);
    if (ptr.drag) dragTo(ptr, ray);
    const h = raycaster
      .intersectObjects(interactive, false)
      .find((hit) => hit.object !== dock.mesh || state.tools || hit.uv.y > 0.24);
    if (h) {
      const panel = h.object.userData.panel,
        region = panel.hit(h.uv);
      ptr.hit = { panel, region, distance: h.distance };
      ptr.dot.position.copy(h.point);
      ptr.dot.visible = true;
      if (ptr.line) ptr.line.scale.z = h.distance;
      if (region) {
        if (!hovers.has(panel)) hovers.set(panel, []);
        hovers.get(panel).push(region.id);
      }
    } else {
      ptr.hit = null;
      ptr.dot.visible = false;
      if (ptr.line) ptr.line.scale.z = 3;
    }
  }
  dock.setHover(hovers.get(dock));
  for (const [id] of SCREENS[state.dock]) if (panels[id].mesh.visible) panels[id].setHover(hovers.get(panels[id]));
}

function press(ptr) {
  updatePointers();
  const h = ptr.hit;
  if (!h || !h.region) return false;
  const a = h.region.action;
  if (a === 'focus') toggleFocus(h.panel);
  else if (a === 'grab') {
    if (state.focus !== h.panel.id) {
      undo = structuredClone(layout);
      const ray = rayFor(ptr);
      const grab = stage.worldToLocal(ray.at(h.distance, new THREE.Vector3()));
      ptr.drag = {
        panel: h.panel,
        dist: h.distance,
        offset: grab.sub(h.panel.mesh.position),
        tilt: new THREE.Euler().setFromQuaternion(h.panel.mesh.quaternion, 'YXZ').x,
      };
    }
  } else a();
  return true;
}

const _t = new THREE.Vector3(),
  _head = new THREE.Vector3();
function dragTo(ptr, ray) {
  const p = ptr.drag.panel,
    mesh = p.mesh;
  _t.copy(ray.direction).multiplyScalar(ptr.drag.dist).add(ray.origin);
  stage.worldToLocal(_t).sub(ptr.drag.offset);
  camera.getWorldPosition(_head);
  stage.worldToLocal(_head);
  p.goal.p.copy(_t);
  p.goal.q.setFromEuler(_e.set(ptr.drag.tilt, Math.atan2(_head.x - _t.x, _head.z - _t.z), 0, 'YXZ'));
  mesh.position.copy(p.goal.p);
  mesh.quaternion.copy(p.goal.q);
}
function endDrag(ptr) {
  if (!ptr.drag) return;
  const p = ptr.drag.panel;
  ptr.drag = null;
  layout.t[slot(p.id)] = { p: p.goal.p.toArray(), q: p.goal.q.toArray() };
  saveLayout();
  dock.redraw();
}

// Flat preview: click screens with the mouse or a finger, drag empty space to look around.
let look = null;
const yawPitch = { yaw: 0, pitch: 0 };
function resetView() {
  yawPitch.yaw = 0;
  yawPitch.pitch = state.focus ? 0 : state.dock === 'study' ? -0.37 : state.dock === 'sports' ? 0.12 : 0;
  camera.rotation.set(yawPitch.pitch, 0, 0, 'YXZ');
  camera.updateMatrixWorld();
}
const setNdc = (e) => {
  const r = renderer.domElement.getBoundingClientRect();
  mouse.ndc.set((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height);
};
renderer.domElement.addEventListener('pointermove', (e) => {
  setNdc(e);
  if (look) {
    yawPitch.yaw = look.yaw + (e.clientX - look.x) * 0.004;
    yawPitch.pitch = Math.max(-1.2, Math.min(1.2, look.pitch + (e.clientY - look.y) * 0.004));
    camera.rotation.set(yawPitch.pitch, yawPitch.yaw, 0, 'YXZ');
  }
});
renderer.domElement.addEventListener('pointerdown', (e) => {
  setNdc(e);
  updatePointers();
  if (!press(mouse)) look = { x: e.clientX, y: e.clientY, yaw: yawPitch.yaw, pitch: yawPitch.pitch };
});
window.addEventListener('pointerup', () => {
  look = null;
  endDrag(mouse);
});
window.addEventListener('pointercancel', () => {
  look = null;
  endDrag(mouse);
});
renderer.domElement.addEventListener('pointerleave', () => mouse.ndc.set(9, 9));
function resize() {
  if (state.mode || renderer.xr.isPresenting) return;
  const w = canvasHost.clientWidth,
    h = canvasHost.clientHeight;
  if (!w || !h) return;
  camera.aspect = w / h;
  camera.fov = Math.max(74, THREE.MathUtils.radToDeg(2 * Math.atan(0.84 / camera.aspect)));
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener('resize', () => {
  updateFlat();
  resize();
});
// ---------- test log: what actually happened on this headset ----------
let session = null,
  rec = null,
  firstEntry = true;
function startRecord(mode, tapAt) {
  rec = {
    start: Date.now(),
    tapAt,
    first: firstEntry,
    hz: null,
    mode,
    launchMs: null,
    frames: 0,
    winStart: 0,
    winFrames: 0,
    fpsLow: null,
    roundTrip: state.roundTrip,
  };
}
function recordFrame(t) {
  if (!rec) return;
  if (rec.launchMs === null) {
    rec.launchMs = Math.round(performance.now() - rec.tapAt); // tap (before the permission prompt) to first headset frame
    rec.pageMs = rec.first ? Math.round(performance.now()) : null; // page load to first headset frame, first entry only
    firstEntry = false;
    rec.firstFrame = t;
    rec.winStart = t;
  }
  rec.frames++;
  rec.winFrames++;
  if (t - rec.winStart >= 1000) {
    const fps = (rec.winFrames * 1000) / (t - rec.winStart);
    if (t - rec.firstFrame > 2000) rec.fpsLow = rec.fpsLow === null ? fps : Math.min(rec.fpsLow, fps);
    rec.winStart = t;
    rec.winFrames = 0;
    if (session && typeof session.frameRate === 'number') rec.hz = session.frameRate; // the rate the headset reports
  }
  rec.lastFrame = t;
}
function finishRecord() {
  if (!rec || rec.launchMs === null) {
    rec = null;
    return;
  }
  const secs = (rec.lastFrame - rec.firstFrame) / 1000;
  const entry = {
    at: rec.start,
    mode: rec.mode === 'immersive-ar' ? 'Mixed reality' : 'Rooms',
    minutes: Math.round(secs / 6) / 10,
    fps: secs > 0 ? Math.round(rec.frames / secs) : null,
    low: rec.fpsLow === null ? null : Math.round(rec.fpsLow),
    launch: Math.round(rec.launchMs / 100) / 10,
    page: rec.pageMs === null ? null : Math.round(rec.pageMs / 100) / 10,
    hz: rec.hz === null ? null : Math.round(rec.hz),
    device: DEVICE,
    build: buildId(),
    roundTrip: rec.roundTrip,
  };
  const log = store.get(LOG_KEY, []);
  log.unshift(entry);
  store.set(LOG_KEY, log.slice(0, 30));
  rec = null;
  renderLog();
}

// ---------- entering and leaving the headset ----------
let pendingRecenter = 0,
  entering = false;
async function enterXR(mode) {
  if (!navigator.xr || session || entering) return;
  entering = true;
  const tapAt = performance.now();
  try {
    const s = await navigator.xr.requestSession(mode, {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['hand-tracking'],
    });
    session = s;
    state.mode = mode;
    state.lastMode = mode;
    state.focus = null;
    const ar = mode === 'immersive-ar';
    scene.background = ar ? null : VOID;
    renderer.setClearColor(0x000000, ar ? 0 : 1);
    startRecord(mode, tapAt);
    state.roundTrip = false;
    s.addEventListener(
      'end',
      () => {
        if (session === s) onSessionEnd();
      },
      { once: true },
    );
    await renderer.xr.setSession(s);
    renderer.xr.setFoveation(0.2); // three.js defaults to full foveation, which blurs everything away from the centre of view
    try {
      // ask for 90 Hz when the headset offers it and isn't already there
      const rates = s.supportedFrameRates ? Array.from(s.supportedFrameRates) : [];
      if (s.updateTargetFrameRate && rates.includes(90) && s.frameRate < 90) await s.updateTargetFrameRate(90);
    } catch {
      /* keep the default rate */
    }
    if (session !== s) return;
    pendingRecenter = 8;
    applyZone({ snap: true });
    ui.hidden = true;
    $('menu-pill').hidden = true;
    $('flatdock').hidden = true;
  } catch (err) {
    if (session) {
      const s = session;
      await s.end().catch(() => {});
      if (session === s) onSessionEnd();
    }
    showError(`The headset didn't start: ${err.message || err}. Try again, or restart the Quest browser.`);
  } finally {
    entering = false;
  }
}
function onSessionEnd() {
  for (const ptr of pointers) endDrag(ptr);
  finishRecord();
  session = null;
  state.mode = null;
  state.focus = null;
  scene.background = VOID;
  renderer.setClearColor(0x000000, 1);
  camera.position.set(0, EYE, 0);
  camera.rotation.set(yawPitch.pitch, yawPitch.yaw, 0, 'YXZ');
  rig.position.set(0, 0, 0);
  rig.rotation.set(0, 0, 0);
  stage.position.set(0, 0, 0);
  rooms?.setEyeHeight?.(EYE);
  applyZone({ snap: true });
  flat(false);
  showLanding();
  requestAnimationFrame(resize);
}
function exitXR() {
  const s = session;
  if (s)
    s.end().catch(() => {
      if (session === s) showError('Use the headset menu to leave this session.');
    });
}
function switchMode() {
  state.nextMode = state.mode === 'immersive-ar' ? 'immersive-vr' : 'immersive-ar';
  exitXR();
}
function openApp(id) {
  state.pendingApp = id;
  // Resume the public selection even if the browser discards the background tab.
  try {
    sessionStorage.setItem(prefix + 'return', JSON.stringify({ dock: state.dock, sel: state.sel }));
  } catch {}
  if (session) exitXR();
  else {
    flat(false);
    showLanding();
  }
}

// ---------- 2D page (outside the headset view) ----------
const ui = document.getElementById('ui');
const $ = (id) => document.getElementById(id);
function showError(msg) {
  const e = $('error');
  e.textContent = msg;
  e.hidden = false;
}
function showLanding() {
  $('error').hidden = true;
  const app = state.pendingApp ? appById(state.pendingApp) : null;
  $('app-card').hidden = !app;
  if (app) {
    $('app-name').textContent = app.name;
    $('app-link').href = app.url;
    $('app-link').textContent = `Open ${app.name}`;
  }
  const want = state.nextMode || state.lastMode;
  $('enter-ar').classList.toggle('primary', want === 'immersive-ar');
  $('enter-vr').classList.toggle('primary', want === 'immersive-vr');
  $('enter-vr').textContent = rec || store.get(LOG_KEY, []).length ? 'Resume in VR' : 'Enter Skyline';
  state.nextMode = null;
}
function renderLog() {
  const log = store.get(LOG_KEY, []),
    body = $('log-rows');
  body.innerHTML = '';
  $('log-empty').hidden = log.length > 0;
  $('log-table').hidden = log.length === 0;
  for (const e of log) {
    const tr = document.createElement('tr');
    const when = new Date(e.at).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    const cells = [
      when,
      e.device ?? '–',
      e.mode,
      `${e.minutes} min`,
      e.fps ?? '–',
      e.low ?? '–',
      e.hz ? `${e.hz} Hz` : '–',
      `${e.launch} s`,
      e.page ? `${e.page} s` : '–',
      e.roundTrip ? 'Yes' : 'No',
      e.build ?? '1.0',
    ];
    for (const c of cells) {
      const td = document.createElement('td');
      td.textContent = c;
      tr.appendChild(td);
    }
    body.appendChild(tr);
  }
}
const enter = (mode) => {
  state.roundTrip = !!state.pendingApp;
  state.pendingApp = null;
  enterXR(mode);
};
$('enter-ar').addEventListener('click', () => enter('immersive-ar'));
$('enter-vr').addEventListener('click', () => enter('immersive-vr'));
$('app-dismiss').addEventListener('click', () => {
  state.pendingApp = null;
  showLanding();
});
$('reset-layout').addEventListener('click', () => {
  resetLayout(true);
  $('reset-done').hidden = false;
});
$('clear-log').addEventListener('click', () => {
  store.del(LOG_KEY);
  renderLog();
});
let preview = false,
  wideRoom = false;
const narrow = () => matchMedia('(max-aspect-ratio: 1/1)').matches;
const reader = $('reader');
function updateFlat() {
  const active = preview && !state.mode;
  const stacked = active && narrow() && !wideRoom;
  document.body.classList.toggle('stacked', stacked);
  $('flatdock').hidden = $('menu-pill').hidden = $('paneldock').hidden = !active;
  $('scene-toggle').hidden = !active || !narrow();
  $('scene-toggle').textContent = wideRoom ? 'Panel view' : 'Full room';
  reader.hidden = !stacked;
  for (const b of document.querySelectorAll('#flatdock button'))
    b.classList.toggle('primary', b.dataset.zone === state.dock);
  const nav = $('paneldock');
  nav.replaceChildren();
  function add(name, fn, on) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.onclick = fn;
    b.setAttribute('aria-pressed', String(on));
    if (on) b.className = 'primary';
    nav.append(b);
  }
  add('All', () => focusPanel(null), !state.focus);
  const cards = [];
  for (const [id] of SCREENS[state.dock]) {
    add(labels[id], () => focusPanel(state.focus === id ? null : id), state.focus === id);
    if (stacked && panels[id].mesh.visible) cards.push(panels[id].article);
  }
  if (reader.firstChild !== cards[0] || reader.childElementCount !== cards.length) {
    reader.replaceChildren(...cards);
    reader.scrollTop = 0;
  }
  resize();
}
// On portrait phones the same interactive textures double as a scrollable panel reader.
// Native scrolling and zoom work without changing the saved headset layout.
for (const p of Object.values(panels)) {
  const card = document.createElement('article'),
    bar = document.createElement('header'),
    zoom = document.createElement('button'),
    scroller = document.createElement('div');
  bar.textContent = labels[p.id];
  zoom.type = 'button';
  zoom.textContent = 'Enlarge';
  zoom.onclick = () => {
    const large = scroller.classList.toggle('large');
    zoom.textContent = large ? 'Fit' : 'Enlarge';
    scroller.scrollLeft = 0;
  };
  p.canvas.setAttribute('aria-label', labels[p.id]);
  p.canvas.addEventListener('click', (e) => {
    const r = p.canvas.getBoundingClientRect(),
      hit = p.hit({ x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height });
    if (hit?.action === 'focus') toggleFocus(p);
    else if (typeof hit?.action === 'function') hit.action();
  });
  bar.append(zoom);
  scroller.append(p.canvas);
  card.append(bar, scroller);
  p.article = card;
}
function flat(on) {
  preview = on;
  ui.hidden = on;
  updateFlat();
}
$('hide-menu').onclick = () => flat(true);
$('menu-pill').onclick = () => {
  flat(false);
  showLanding();
};
$('scene-toggle').onclick = () => {
  wideRoom = !wideRoom;
  resetView();
  updateFlat();
};
for (const b of document.querySelectorAll('#flatdock button')) b.onclick = () => setDock(b.dataset.zone);
renderer.domElement.addEventListener('webglcontextlost', () => {
  $('retry').hidden = false;
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  redrawZone();
  dock.redraw();
  onLiveNow();
  $('retry').hidden = !!rooms?.real && !rooms.real.degraded;
});
let xrReady = false;
async function checkSupport() {
  const status = $('support');
  // Phones and desktops go straight to preview. Quest requires a user gesture.
  const autoFlat = () => flat(true);
  if (!navigator.xr) {
    autoFlat();
    status.textContent =
      'This device has no headset mode. Use the preview here or open this page in Quest Browser.';
    $('enter-ar').disabled = true;
    $('enter-vr').disabled = true;
    return;
  }
  const [ar, vr] = await Promise.all([
    navigator.xr.isSessionSupported('immersive-ar').catch(() => false),
    navigator.xr.isSessionSupported('immersive-vr').catch(() => false),
  ]);
  $('enter-ar').disabled = !ar;
  $('enter-vr').disabled = !vr;
  xrReady = ar || vr;
  if (!xrReady) autoFlat();
  status.textContent =
    ar || vr
      ? 'Headset ready.'
      : 'No headset on this device. Use the preview here or open this page in Quest Browser.';
}

// ---------- live data ----------
function onLiveNow() {
  const t = views.tickerText();
  if (rooms) rooms.setTicker(t || 'PAPER SCAN UNAVAILABLE');
}
onLive(() => {
  redrawZone();
  onLiveNow();
});
loadLive();
const refreshPeriod = 10 * 60 * 1000;
setInterval(() => {
  if (!document.hidden) loadLive();
}, refreshPeriod);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - live.loadedAt >= refreshPeriod) loadLive();
});

// ---------- frame loop ----------
let lastTick = 0,
  lastT = 0;
renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.1, (t - lastT) / 1000) || 0;
  lastT = t;
  if (renderer.xr.isPresenting) {
    recordFrame(t);
    if (pendingRecenter > 0 && --pendingRecenter === 0) recenter();
  }
  if (t - lastTick > 1000) {
    lastTick = t;
    const tm = state.timer;
    if (tm.running) {
      tm.left = Math.max(0, (tm.endAt - Date.now()) / 1000);
      if (tm.left <= 0) {
        tm.running = false;
        saveStudy();
      }
      if (panels.session.mesh.visible) panels.session.redraw();
    }
    const minute = new Date().getMinutes();
    if (minute !== state.minute) {
      state.minute = minute;
      redrawZone();
      onLiveNow();
    }
  }
  // ease every visible screen toward where it should be
  const k = 1 - Math.exp(-dt * 12);
  for (const [id] of SCREENS[state.dock]) {
    const p = panels[id];
    if (pointers.some((q) => q.drag?.panel === p)) continue;
    p.mesh.position.lerp(p.goal.p, k);
    p.mesh.quaternion.slerp(p.goal.q, k);
    p.mesh.scale.setScalar(p.mesh.scale.x + (p.goal.s - p.mesh.scale.x) * k);
  }
  rooms?.tick(dt);
  updatePointers();
  renderer.render(scene, camera);
});

// ---------- start ----------
resetView();
applyZone({ snap: true });
if (document.fonts)
  document.fonts.ready.then(() => {
    redrawZone();
    dock.redraw();
  });
$('build').textContent = 'Build ' + buildId();
renderLog();
showLanding();
checkSupport();
buildRooms(renderer)
  .then((r) => {
    rooms = r;
    rig.add(r.root);
    r.setEyeHeight?.(EYE + stage.position.y);
    applyZone({ snap: true });
    onLiveNow();
    if (!r.real || r.real.degraded) $('retry').hidden = false;
  })
  .catch((e) => {
    console.error('Rooms failed to build', e);
    $('retry').hidden = false;
  });
$('retry').onclick = () => location.reload();
window.__shq = {
  setDock,
  view(yaw, pitch = 0) {
    yawPitch.yaw = yaw;
    yawPitch.pitch = pitch;
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  },
  status: () => ({
    look: 'a',
    dock: state.dock,
    built: rooms?.real?.id ?? null,
    name: 'Skyline',
    build: buildId(),
  }),
};
Object.assign(window.__shq, { state, panels, dock, live, toggleFocus, enterXR, recenter, renderer, camera });
Object.defineProperty(window.__shq, 'rooms', { get: () => rooms });
