// Spatial HQ: four rooms (or mixed reality), each with its own screens showing live data.
// Plain three.js + WebXR so it runs in Quest Browser, any desktop browser, and future headsets.
import * as THREE from 'three';
import { Panel, C, HOVER_SETTLE_MS } from './panel.js';
import { appById } from './content.js';
import { restoreStudy, serializeStudy, TIMER_RECT } from './study.js';
import { live, onLive, loadLive, isStale, stamp } from './live.js';
import { onScores, scorefeed, todayET } from './scorefeed.js';
import { sports, todaysGames } from './slate.js';
import { makeViews } from './views.js';
import { buildRooms, SPOTS } from './rooms.js';
import { FOCUS_DISTANCE, pairs, sidePairs, previewFrame, readingPose } from './framing.js';
import { findHeadset, launcherStatus } from './launch.js';
import { flatStage } from './flatstage.js';
import { readingView } from './reading.js';
import { SAMPLE, ESPN, say, startSamples } from './samplemode.js';
if (SAMPLE) await startSamples(); // before anything reads a feed
const BUILD_BASE = '2.4.4';
const buildId = () => BUILD_BASE;
// Samples keep their own settings and grades, apart from the visitor's.
const prefix = SAMPLE
  ? 'shq.sample.'
  : location.pathname.includes('/lab/') || BUILD_BASE.endsWith('-lab')
    ? 'shq.lab.'
    : 'shq.';
const LAYOUT_KEY = prefix + 'layout.v3',
  LOG_KEY = prefix + 'testlog.v1';
const STUDY_KEY = prefix + 'study.v1',
  ROOM_KEY = prefix + 'room';
const params = new URLSearchParams(location.search);
const legacyLink = params.has('look');
const validRooms = ['ops', 'invest', 'sports', 'study'];
const requestedRoom = params.get('room');
const QUALITY_KEY = prefix + 'quality';
const SPORT_KEY = prefix + 'league';
const requestedLeague = params.get('league');
const favorite = params.get('team')?.toUpperCase();
const favoriteKey = favorite === 'PHI' ? 'nfl' : favorite === 'BOS' ? 'mlb' : null;
const linkedKey = favoriteKey || (Object.hasOwn(sports, requestedLeague) ? requestedLeague : null);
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
  dock: validRooms.includes(requestedRoom) ? requestedRoom : legacyLink ? 'invest' : store.get(ROOM_KEY, 'invest'),
  look: 'a',
  scale: 1,
  tools: false,
  paired: false,
  sideView: false,
  mode: null, // 'immersive-ar' | 'immersive-vr' while in a session
  lastMode: 'immersive-vr',
  pendingApp: null,
  roundTrip: false,
  focus: null, // id of the screen pulled up close, if any
  sel: null, // selected name: { kind: 'apex' (paper candidate) | 'pos' (paper position) | 'agentic', id }
  game: null, // selected NFL archive game
  sportsKey: linkedKey || store.get(SPORT_KEY, 'nfl'),
  sportsTeam: favoriteKey ? favorite : null,
  sportsToday: !linkedKey,
  sportsArchive: false,
  ...restoreStudy(store.get(STUDY_KEY, null)),
};
try {
  const resume = JSON.parse(sessionStorage.getItem(prefix + 'return'));
  sessionStorage.removeItem(prefix + 'return');
  // A discarded browser tab may reload after visiting a protected source app.
  // Restore only public view choices. Never serialize private league summaries.
  if (
    resume?.dock === state.dock &&
    state.dock === 'invest' &&
    ['allocation', 'factors', 'paper', null].includes(resume.wall)
  )
    state.investWall = resume.wall;
  const previous = resume?.sport;
  if (
    state.dock === 'sports' &&
    resume?.dock === 'sports' &&
    previous &&
    Object.hasOwn(sports, previous.key) &&
    (!linkedKey || linkedKey === previous.key) &&
    (!favoriteKey || favorite === previous.team)
  ) {
    state.sportsKey = previous.key;
    state.sportsArchive = previous.archive === true;
    state.sportsToday = previous.today === true;
    state.sportsDate = typeof previous.date === 'string' ? previous.date : null;
    state.sportsTeam = /^[a-z0-9]{1,12}$/i.test(previous.team || '') ? previous.team : null;
    state.scoreGame =
      typeof previous.game === 'string' || typeof previous.game === 'number' ? previous.game : null;
  }
  if (
    resume?.dock === 'sports' &&
    state.dock === 'sports' &&
    Number.isInteger(resume.week) &&
    Number.isInteger(resume.season)
  ) {
    state.game = resume.game;
    state.sportsWeek = resume.week;
    state.sportsSeason = resume.season;
  }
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
if (validRooms.includes(requestedRoom)) store.set(ROOM_KEY, state.dock);
let layout = store.get(LAYOUT_KEY, null);
if (!layout?.t || typeof layout.t !== 'object') layout = { scale: 1, t: {} };
state.scale = Math.min(1.25, Math.max(0.8, Number(layout.scale) || 1));
let undo = null;
let refreshLabel = 'Refresh',
  refreshReset;
let previousStudy = '';
function saveStudy() {
  const value = serializeStudy(state);
  const serialized = JSON.stringify(value);
  if (serialized !== previousStudy) {
    store.set(STUDY_KEY, value);
    previousStudy = serialized;
  }
}

// ---------- renderer, scene, camera ----------
const canvasHost = document.getElementById('scene');
let renderer,
  flatOnly = false; // true when this browser cannot draw 3D: launcher and flat panels only
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
} catch {
  flatOnly = true;
  renderer = flatStage();
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 3)); // phones are 3×; capping at 2 blurred the preview
// Sharpness in the headset: render above the browser's default eye-buffer size, keep foveation light, filter textures at the GPU's best.
const qualityLevels = { native: 1, balanced: 1.15, sharp: 1.4 };
let quality = store.get(QUALITY_KEY, 'sharp');
if (!Object.hasOwn(qualityLevels, quality)) quality = 'sharp';
renderer.xr.setFramebufferScaleFactor(qualityLevels[quality]);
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
  ['invest', 'Investments'],
  ['ops', 'Operations'],
  ['sports', 'Sports'],
  ['study', 'Study'],
];
const SCREENS = {
  ops: [
    ['health', 1600, 907],
    ['needs', 900, 850],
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
    ['league', 1000, 1100],
    ['game', 1100, 1028],
    ['sportsdesk', 1300, 560],
  ],
  study: [
    ['deck', 1100, 1028],
    ['session', 900, 850],
  ],
};

const act = {
  storagePrefix: prefix,
  openApp,
  openLink,
  setDock,
  redrawZone,
  onPick() {
    if (state.focus || (state.paired && state.sideView)) focusPanel('hero');
    else if (!state.mode) resetView();
    reader.scrollTop = 0;
  },
  focusPanel,
  showPanel,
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
  health: 'Overview',
  today: 'Today',
  board: 'Wall',
  league: 'Leagues',
  game: 'My leagues',
  sportsdesk: 'Research',
  deck: 'Practice',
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
  state.paired = false;
  state.focus = null;
  saveLayout();
  if (!state.mode) resetView();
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
const sideNames = { invest: 'Compare', ops: 'Daily', sports: 'Clubs' };
const readingLayout = () => (state.sideView ? sidePairs[state.dock] : pairs[state.dock]);
function sideName() {
  return state.dock === 'sports' && state.sportsArchive ? 'Archive' : sideNames[state.dock];
}
function drawDock(ctx, p) {
  function row(y, items) {
    // Keep the largest hit areas for longer names. The room row uses a
    // distinct accent so it cannot be mistaken for a panel or layout.
    const weight = (label) => Math.max(6, label.length + 1);
    const unit = (p.W - 32 - (items.length - 1) * 12) /
      items.reduce((sum, [, label]) => sum + weight(label), 0);
    let x = 16;
    for (const [id, label, fn, on] of items) {
      const w = unit * weight(label);
      const accent = { invest: '#74dcff', ops: '#bcb8ff', sports: '#79e6ad', study: '#ffd19a' }[
        id.startsWith('zone-') ? id.slice(5) : state.dock
      ];
      const hover = p.isHovered(id);
      ctx.beginPath();
      ctx.roundRect(x, y, w, 84, 18);
      ctx.fillStyle = on ? accent : hover ? '#34506a' : y === 16 ? '#1e344b' : '#17283d';
      ctx.fill();
      if (hover || (y === 16 && !on)) {
        ctx.strokeStyle = hover ? '#fff' : accent;
        ctx.lineWidth = hover ? 5 : 2;
        ctx.stroke();
      }
      ctx.font = '600 32px "Inter","Segoe UI",system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = on ? '#081522' : y === 16 ? accent : C.ink;
      ctx.fillText(label, x + w / 2, y + 42, w - 14);
      p.region(id, x, y, w, 84, fn);
      x += w + 12;
    }
  }
  row(
    16,
    ZONES.map(([id, label]) => ['zone-' + id, label, () => setDock(id), state.dock === id]),
  );
  row(112, [
    ['all', 'Room', () => focusPanel(null), !state.focus && !state.paired],
    ['pair', 'Pair', () => togglePair(), state.paired && !state.sideView],
    ...SCREENS[state.dock].map(([id]) => ['focus-' + id, labels[id], () => focusPanel(id), state.focus === id]),
  ]);
  row(208, [
    ...(sideName() ? [['sides', sideName(), () => togglePair(true), state.paired && state.sideView]] : []),
    ['refresh', refreshLabel, refreshSources],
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
    drawDock(ctx, p);
  },
});
// The controller targets the dock even when a desk edge crosses the ray.
// Render the controls above room geometry so visible and selectable areas agree.
dock.mesh.material.depthTest = false;
dock.mesh.material.depthWrite = false;
dock.mesh.renderOrder = 100;
stage.add(dock.mesh);

const space = () => (state.mode === 'immersive-ar' ? 'mr' : 'room');
// The new layouts move Study up from the desk, widen Operations and add a Sports panel.
// Keep old positions intact but use the new geometry for those rooms on first entry.
const slot = (id) => space() + ':' + (zoneOf[id] === 'invest' ? '' : 'v21:') + id;
const _e = new THREE.Euler();

function defaultSpot(id) {
  const zone = zoneOf[id],
    spot = SPOTS[zone][id];
  if (space() === 'room') return spot;
  // mixed reality: the room's screens side by side in an arc at eye level, spaced so none overlap
  // Investments keeps its room order (Apex · wall · Agentic) with the research desk tilted below the wall
  if (zone === 'study')
    return id === 'deck'
      ? { p: [0, EYE + 0.056, -1.85], ry: 0, rx: 0, w: 1.5 }
      : { p: [1.47, EYE, -1.4], ry: -0.8, rx: 0, w: 1.09 };
  if (id === 'desk' || id === 'sportsdesk') return { p: [0, EYE - 0.46, -0.8], ry: 0, rx: -0.6, w: 0.8 };
  const row =
      {
        invest: ['apex', 'hero', 'agentic'],
        ops: ['needs', 'health', 'today'],
        sports: ['league', 'board', 'game'],
      }[zone] || SCREENS[zone].map((s) => s[0]),
    // Comfort spacing: the arc sat at 1.3-1.5 m. Widths and gaps grow by the same
    // ratio as the radius, so every screen covers the angle it did before.
    R = row.length > 2 ? 2 : 1.9,
    K = R / (row.length > 2 ? 1.5 : 1.3),
    GAP = 0.08 * K;
  const wOf = (k) =>
    K * (['board', 'health'].includes(k) ? 1.3 : k === 'hero' ? 1.5 : Math.min(SPOTS[zone][k].w, 0.8));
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
  if (state.paired) {
    const [x, y, z, width, yaw = 0] = readingLayout()[p.id];
    p.goal.p.set(x, EYE + y, z);
    p.goal.q.setFromEuler(_e.set(0, yaw, 0, 'YXZ'));
    p.goal.s = width;
  } else if (state.focus === p.id) {
    const { width, rise } = readingPose(p.id, p.H / p.W, state.scale, space() === 'mr');
    p.goal.p.set(0, EYE + rise, -FOCUS_DISTANCE);
    p.goal.q.identity();
    p.goal.s = width;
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
      // A passthrough screen the wearer already pulled closer keeps the angular
      // size it had there instead of growing with the wider default arc.
      if (space() === 'mr') {
        const near = Math.hypot(saved.p[0], saved.p[1] - EYE, saved.p[2]) / Math.hypot(d.p[0], d.p[1] - EYE, d.p[2]);
        d.w *= THREE.MathUtils.clamp(near, 0.6, 1);
      }
    } else {
      p.goal.p.fromArray(d.p);
      p.goal.q.setFromEuler(_e.set(d.rx, d.ry, 0, 'YXZ'));
    }
    p.goal.s = d.w;
  }
  p.focused = state.focus === p.id;
  p.fixed = state.paired || p.focused;
  // Reading views stay visible when the wearer leans or uses a low seat.
  // Free room placements still respect the desk and other solid geometry.
  p.mesh.material.depthTest = !p.fixed;
  p.mesh.material.depthWrite = !p.fixed;
  p.mesh.renderOrder = p.fixed ? 90 : 0;
  p.setCurve(space() === 'room' && !state.paired && !p.focused ? d.curve || 0 : 0);
}

// Painting a screen and uploading its texture (up to 4096 px) costs several
// headset frames. In a session, repaints wait in this queue and the frame loop
// draws one per frame, so a minute tick or feed refresh cannot stall the room.
// The desktop preview still paints at once.
// A press paints the pressed screen at once. The other screens it changes
// follow one per frame, and a press on a waiting screen paints it first, so a
// control is always current when it is used.
const repaint = new Set();
let pressing = false,
  pressed = null;
function requestRepaint(p) {
  if (renderer.xr.isPresenting && !(pressing && p === pressed)) repaint.add(p);
  else {
    repaint.delete(p);
    p.redraw();
  }
}
// Every full repaint raises its texture version. If the sum moved since the
// last frame, a press already painted a screen in this frame, so the queue
// waits: never more than one screen is sent to the headset per frame.
let paintedSum = 0;
const paintSum = () => Object.values(panels).reduce((n, p) => n + p.tex.version, dock.tex.version);
function paintQueued() {
  const sum = paintSum();
  if (sum !== paintedSum) {
    paintedSum = sum;
    return;
  }
  paintedSum = sum + 1;
  let pick = null;
  for (const p of repaint) {
    if (!p.mesh.visible && !p.waiting) repaint.delete(p);
    else if (!pick || (pointers.some((q) => q.hit?.panel === p) && !pointers.some((q) => q.hit?.panel === pick)))
      pick = p;
  }
  if (!pick) {
    paintedSum = sum;
    return;
  }
  repaint.delete(pick);
  pick.redraw();
  if (pick.waiting) {
    pick.waiting = false;
    pick.mesh.visible = true;
    interactive.push(pick.mesh);
  }
}
let interactive = [dock.mesh];
function applyZone({ snap = false } = {}) {
  if (!state.paired) state.sideView = false;
  const staged = renderer.xr.isPresenting;
  for (const p of Object.values(panels)) {
    const on =
      zoneOf[p.id] === state.dock &&
      (state.paired ? Object.hasOwn(readingLayout(), p.id) : !state.focus || state.focus === p.id);
    if (on) {
      setGoal(p);
      if (!p.mesh.visible || snap) {
        p.mesh.position.copy(p.goal.p);
        p.mesh.quaternion.copy(p.goal.q);
        p.mesh.scale.setScalar(p.goal.s);
      }
      // In a session only the pressed screen paints now. A screen that already
      // has a picture keeps it for a frame or two; a returning screen has none,
      // so it stays hidden until the frame loop has painted it (one per frame).
      const blank = !p.mesh.visible || p.canvas.width === 1;
      if (staged && !(pressing && p === pressed)) {
        repaint.add(p);
        p.waiting = blank;
      } else {
        p.waiting = false;
        if (snap || blank) {
          repaint.delete(p);
          p.redraw();
        } else requestRepaint(p);
      }
    }
    if (!on) {
      repaint.delete(p);
      p.waiting = false;
      p.release();
    }
    p.mesh.visible = on && !p.waiting;
  }
  syncSportsLabels();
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
  // In a session the dock waits its turn too, unless it is the screen being pressed.
  requestRepaint(dock);
  rig.updateMatrixWorld(true);
  updateFlat();
  syncMenu();
  if (rooms) {
    if (state.dock === 'sports') rooms.setSportsTicker(views.sports.ticker());
    rooms.root.visible = space() === 'room';
    rooms.setZone(state.dock);
    rooms.setReading(state.paired || !!state.focus);
  }
  // Use the shared environment for all four virtual rooms. Keep passthrough transparent.
  const realOn = !!(rooms?.real && rooms.real.zone === state.dock && space() === 'room');
  renderer.toneMapping = realOn ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.toneMappingExposure = realOn ? rooms.real.exposure : 1;
  scene.environment = realOn ? rooms.real.env : null;
}

let archiveLabels = false;
function syncSportsLabels() {
  if (archiveLabels === state.sportsArchive) return false;
  archiveLabels = state.sportsArchive;
  Object.assign(
    labels,
    archiveLabels
      ? { board: 'NFL', league: 'Weeks', game: 'Offense', sportsdesk: 'Return' }
      : { board: 'Wall', league: 'Leagues', game: 'My leagues', sportsdesk: 'Research' },
  );
  for (const [id] of SCREENS.sports) {
    const p = panels[id];
    p.canvas.setAttribute('aria-label', labels[id]);
    p.article.querySelector('header').firstChild.nodeValue = labels[id];
  }
  return true;
}
let lastLeague = store.get(SPORT_KEY, 'nfl');
function redrawZone() {
  if (state.dock === 'sports') {
    if (lastLeague !== state.sportsKey) store.set(SPORT_KEY, (lastLeague = state.sportsKey));
    if (syncSportsLabels()) {
      dock.redraw();
      updateFlat();
    }
  }
  if (state.dock === 'study') saveStudy();
  for (const [id] of SCREENS[state.dock]) if (panels[id].mesh.visible) requestRepaint(panels[id]);
}
function setDock(id) {
  if (!validRooms.includes(id)) return;
  for (const ptr of pointers) endDrag(ptr);
  if (state.dock === 'sports' && id !== 'sports') views.sports.clearPrivate();
  if (state.dock !== id) returnView = null;
  state.dock = id;
  store.set(ROOM_KEY, id);
  // Keep an explicit room link in sync on reload and after an app round trip.
  if (validRooms.includes(requestedRoom) || legacyLink) {
    const url = new URL(location.href);
    url.searchParams.delete('look');
    url.searchParams.set('room', id);
    if (id !== 'sports') {
      url.searchParams.delete('league');
      url.searchParams.delete('team');
    }
    history.replaceState(history.state, '', url);
  }
  state.paired = false;
  state.focus = null;
  if (!state.mode) resetView();
  applyZone({ snap: true });
  if (id === 'sports') views.sports.refresh();
}
function showPanel(id, bringForward = false) {
  if (zoneOf[id] !== state.dock) return;
  if (onePanel()) {
    if (id !== shownPanel()) return focusPanel(id);
    reader.scrollTop = 0;
    return;
  }
  if (state.paired && !Object.hasOwn(readingLayout(), id)) return focusPanel(id);
  if (state.focus || (!state.paired && bringForward && reader.hidden)) focusPanel(id);
  else if (!reader.hidden) {
    const card = panels[id].article;
    reader.scrollTop += card.getBoundingClientRect().top - reader.getBoundingClientRect().top - 28;
  }
}
function togglePair(side = false) {
  if (side && !sidePairs[state.dock]) return;
  for (const ptr of pointers) endDrag(ptr);
  state.paired = !state.paired || state.sideView !== side;
  state.sideView = state.paired && side;
  state.focus = null;
  if (!state.mode) resetView();
  applyZone({ snap: true });
}
function focusPanel(id) {
  if (id && zoneOf[id] !== state.dock) return;
  for (const ptr of pointers) endDrag(ptr);
  state.paired = false;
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
  line.renderOrder = 101;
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
    const hits = raycaster.intersectObjects(interactive, false);
    // Match the foreground dock's draw order, including after a custom panel move.
    const h =
      hits.find((hit) => hit.object === dock.mesh && (state.tools || hit.uv.y > 0.24)) ||
      hits.find((hit) => hit.object !== dock.mesh);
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
  // The mouse is steady, so the preview highlights at once. Headset rays settle first.
  const xr = renderer.xr.isPresenting,
    now = performance.now(),
    settle = xr ? HOVER_SETTLE_MS : 0;
  if (dock.setHover(hovers.get(dock), now, settle)) requestRepaint(dock);
  for (const [id] of SCREENS[state.dock]) {
    const p = panels[id];
    if (p.mesh.visible && p.setHover(hovers.get(p), now, settle)) requestRepaint(p);
  }
}

function press(ptr) {
  updatePointers();
  if (ptr.hit && repaint.delete(ptr.hit.panel)) {
    ptr.hit.panel.redraw();
    updatePointers();
  }
  const h = ptr.hit;
  if (!h || !h.region) return false;
  const a = h.region.action;
  pressing = true;
  pressed = h.panel;
  try {
    pressAction(a, h, ptr);
  } finally {
    pressing = false;
    pressed = null;
  }
  return true;
}
function pressAction(a, h, ptr) {
  if (a === 'focus') toggleFocus(h.panel);
  else if (a === 'grab') {
    if (!state.paired && state.focus !== h.panel.id) {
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
  const active = panels[state.focus];
  yawPitch.pitch = active
    ? Math.atan2(readingPose(active.id, active.H / active.W, state.scale).rise, FOCUS_DISTANCE)
    : state.paired
      ? state.sideView
        ? 0.17
        : state.dock === 'invest'
          ? 0.22
          : state.dock === 'sports'
            ? 0.05
            : 0.04
      : state.dock === 'study'
        ? -0.05
        : 0.012;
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
  const frame = previewFrame(state.dock, camera.aspect, state.paired, state.focus, state.scale);
  camera.position.fromArray(frame.position);
  camera.fov = frame.fov;
  camera.updateProjectionMatrix();
  if (renderer.domElement.clientWidth !== w || renderer.domElement.clientHeight !== h) renderer.setSize(w, h);
}
window.addEventListener('resize', updateFlat);
// ---------- test log: what actually happened on this headset ----------
let session = null,
  rec = null,
  firstEntry = true;
function startRecord(mode, tapAt) {
  rec = {
    start: Date.now(),
    tapAt,
    first: firstEntry,
    quality,
    hz: null,
    mode,
    launchMs: null,
    frames: 0,
    winStart: 0,
    winFrames: 0,
    fpsLow: null,
    slow: 0,
    hzDropped: false,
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
    // A headset that cannot hold 90 Hz judders between 90 and 45. After the first
    // 3 s, two slow seconds in a row move the session to a steady 72 Hz, once.
    if (!rec.hzDropped && t - rec.firstFrame > 3000 && rec.hz >= 89) {
      rec.slow = fps < rec.hz * 0.9 ? rec.slow + 1 : 0;
      const s = session;
      if (rec.slow >= 2 && s?.updateTargetFrameRate && Array.from(s.supportedFrameRates || []).includes(72)) {
        rec.hzDropped = true;
        Promise.resolve()
          .then(() => s.updateTargetFrameRate(72))
          .catch(() => {});
      }
    }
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
    hzDropped: rec.hzDropped,
    device: DEVICE,
    quality: rec.quality,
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
// Returning from an external app or switching mode keeps the reading view
// in the same tab. A normal Exit still starts the next session in Room.
let returnView = null;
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
    camera.position.set(0, EYE, 0);
    camera.rotation.set(0, 0, 0, 'YXZ');
    camera.updateMatrixWorld();
    state.tools = false;
    state.lastMode = mode;
    const back = returnView?.room === state.dock ? returnView : null;
    state.paired = !!back?.paired;
    state.sideView = !!back?.sideView;
    state.focus = back?.focus || null;
    returnView = null;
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
  returnView =
    state.pendingApp || state.nextMode ? { room: state.dock, paired: state.paired, sideView: state.sideView, focus: state.focus } : null;
  views.sports.clearPrivate();
  for (const ptr of pointers) endDrag(ptr);
  finishRecord();
  repaint.clear();
  session = null;
  state.mode = null;
  state.paired = false;
  state.focus = null;
  scene.background = VOID;
  renderer.setClearColor(0x000000, 1);
  camera.position.set(0, EYE, 0);
  resetView();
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
  const app = appById(id);
  if (app) openLink(app.name, app.url);
}
// Only launch known project pages. The wearer confirms in the browser after leaving XR.
function openLink(name, href) {
  let url;
  try {
    url = new URL(href);
  } catch {
    return;
  }
  if (
    url.origin !== 'https://mcdermottj639.github.io' ||
    url.username ||
    url.password ||
    !/^\/(Sports-Hub|League-History|family-survivor|Golf|CFP-Study-Lab|Operations-HQ|portfolio-dashboard)\//.test(
      url.pathname,
    )
  )
    return;
  state.pendingApp = { name, url: url.href };
  // Resume the public selection even if the browser discards the background tab.
  try {
    sessionStorage.setItem(
      prefix + 'return',
      JSON.stringify({
        dock: state.dock,
        sel: state.sel,
        wall: state.investWall,
        game: state.game,
        week: state.sportsWeek,
        season: state.sportsSeason,
        sport: {
          key: state.sportsKey,
          team: state.sportsTeam,
          date: state.sportsDate,
          game: state.scoreGame,
          archive: state.sportsArchive,
          today: state.sportsToday,
        },
      }),
    );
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
const descriptions = {
  invest: 'Compare puts Apex research beside Agentic targets. Pair links the market wall and research desk.',
  ops: 'Daily puts the action queue beside Today. Pair links the queue and overview.',
  sports: 'NFL, NBA, MLB and Top 25 college games. Clubs pairs the league picker with fantasy and pools.',
  study: 'Study FP511–513, take a practice quiz or review the offline FP513 cards.',
};
const sources = { paper: 'Apex paper', agentic: 'Agentic targets', ops: 'Operations', nfl: 'NFL archive' };
for (const [id, name] of ZONES) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.room = id;
  button.textContent = name;
  button.onclick = () => setDock(id);
  $('start-rooms').append(button);
}
$('quality').value = quality;
$('quality').onchange = () => {
  quality = $('quality').value;
  store.set(QUALITY_KEY, quality);
  renderer.xr.setFramebufferScaleFactor(qualityLevels[quality]);
};
$('refresh').onclick = refreshSources;
async function refreshSources() {
  if (refreshLabel === 'Checking…') return;
  clearTimeout(refreshReset);
  refreshLabel = 'Checking…';
  dock.redraw();
  syncMenu();
  await Promise.all([loadLive(), views.sports.refresh(true)]);
  const current = todaysGames(scorefeed.today, todayET());
  const boardsOK = state.dock !== 'sports' || (current.available === 5 && !current.groups.some((x) => x.stale));
  refreshLabel = Object.keys(sources).every((k) => live[k].state === 'ok') && boardsOK ? 'Checked' : 'Check feeds';
  dock.redraw();
  syncMenu();
  refreshReset = setTimeout(() => {
    refreshLabel = 'Refresh';
    dock.redraw();
    syncMenu();
  }, 3500);
}
function syncMenu() {
  for (const b of $('start-rooms').children) {
    const selected = b.dataset.room === state.dock;
    b.setAttribute('aria-pressed', String(selected));
    b.classList.toggle('selected', selected);
  }
  $('room-hint').textContent = descriptions[state.dock];
  $('dock-side').textContent = layout.left ? 'left' : 'right';
  $('refresh').textContent = refreshLabel;
  $('refresh').disabled = refreshLabel === 'Checking…';
  const rows = Object.entries(sources).map(([key, name]) => {
    const el = document.createElement('div'),
      val = document.createElement('strong');
    const s = live[key],
      stale = isStale(key);
    el.textContent = name;
    val.textContent =
      s.state === 'ok'
        ? (stale ? 'Stale · ' : '') + (stamp(s.data.asOf) || 'Undated') + (s.data.partial ? ' · Partial' : '')
        : s.state === 'loading'
          ? 'Loading…'
          : 'Unavailable';
    if (stale || s.state === 'error' || s.data?.partial) val.className = 'warning';
    el.append(val);
    return el;
  });
  if (state.dock === 'sports') {
    const slate = todaysGames(scorefeed.today, todayET());
    for (const group of slate.groups) {
      const el = document.createElement('div'),
        val = document.createElement('strong');
      el.textContent = ESPN + ' · ' + group.name;
      val.textContent = group.status + (group.unverified ? ' · Missing ranks for ' + group.unverified : '');
      if (!group.usable || group.stale || group.unverified) val.className = 'warning';
      el.append(val);
      rows.push(el);
    }
  }
  $('source-list').replaceChildren(...rows);
}
function showError(msg) {
  const e = $('error');
  e.textContent = msg;
  e.hidden = false;
}
function showLanding() {
  ui.scrollTop = 0;
  $('error').hidden = true;
  const app = state.pendingApp;
  $('app-card').hidden = !app;
  if (app) {
    $('app-name').textContent = app.name;
    $('app-link').href = app.url;
    $('app-link').textContent = `Open ${app.name}`;
  }
  syncMenu();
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
      e.hz ? `${e.hz} Hz${e.hzDropped ? ' (dropped from 90)' : ''}` : '–',
      `${e.launch} s`,
      e.page ? `${e.page} s` : '–',
      e.roundTrip ? 'Yes' : 'No',
      e.build ?? '1.0',
      e.quality ?? '–',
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
const phone = () => matchMedia('(max-width: 599.98px)').matches;
const inRoom = () => wideRoom && !flatOnly;
// Under 600 px wide the preview is one panel at a time, laid out as a page (reading.js).
const onePanel = () => preview && !state.mode && phone() && !inRoom();
const shownPanel = () => state.focus || SCREENS[state.dock].map(([id]) => id).find((id) => panels[id].mesh.visible);
const reader = $('reader');
function updateFlat() {
  const active = preview && !state.mode;
  const one = onePanel();
  const stacked = active && !inRoom() && (one || flatOnly || narrow());
  document.body.classList.toggle('stacked', stacked);
  document.body.classList.toggle('no-room', stacked && (one || flatOnly));
  document.body.classList.toggle('one', one);
  $('text-size').hidden = !one;
  $('flatdock').hidden = $('menu-pill').hidden = $('paneldock').hidden = !active;
  $('scene-toggle').hidden = !active || flatOnly || !(narrow() || phone());
  $('scene-toggle').textContent = wideRoom ? 'Panel view' : 'Full room';
  reader.hidden = !stacked;
  for (const b of document.querySelectorAll('#flatdock button')) {
    b.classList.toggle('primary', b.dataset.zone === state.dock);
    b.setAttribute('aria-pressed', String(b.dataset.zone === state.dock));
  }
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
  add('All', () => focusPanel(null), !state.focus && !state.paired);
  add('Pair', () => togglePair(), state.paired && !state.sideView);
  if (sideName()) add(sideName(), () => togglePair(true), state.paired && state.sideView);
  const cards = [];
  for (const [id] of SCREENS[state.dock]) {
    add(labels[id], () => focusPanel(state.focus === id ? null : id), state.focus === id);
    if (stacked && panels[id].mesh.visible) cards.push(panels[id].article);
  }
  if (one) {
    // Only the panels' own names stay on the dock. All, Pair and the side pair show several at once.
    const id = shownPanel();
    while (nav.childElementCount > SCREENS[state.dock].length) nav.firstChild.remove();
    SCREENS[state.dock].forEach(([name], i) => {
      nav.children[i].onclick = () => focusPanel(name);
      nav.children[i].className = name === id ? 'primary' : '';
      nav.children[i].setAttribute('aria-pressed', String(name === id));
    });
    cards.splice(0, cards.length, panels[id].article);
  }
  if (reader.firstChild !== cards[0] || reader.childElementCount !== cards.length) {
    reader.replaceChildren(...cards);
    reader.scrollTop = 0;
  }
  if (stacked) for (const [id] of SCREENS[state.dock]) panels[id].layCard();
  resize();
}
// On portrait screens the same interactive textures double as a scrollable panel reader.
// On a phone, and for any card that is enlarged, the page version takes the picture's place.
// None of this changes the saved headset layout.
for (const p of Object.values(panels)) {
  const card = document.createElement('article'),
    bar = document.createElement('header'),
    zoom = document.createElement('button'),
    scroller = document.createElement('div');
  const page = readingView(p, () => {
    if (onePanel()) reader.scrollTop = 0;
  });
  let large = false,
    follows = false;
  bar.textContent = labels[p.id];
  zoom.type = 'button';
  zoom.textContent = 'Enlarge';
  zoom.onclick = () => {
    large = !large;
    zoom.textContent = large ? 'Fit' : 'Enlarge';
    zoom.setAttribute('aria-pressed', String(large));
    p.layCard();
  };
  p.layCard = () => {
    if (!card.isConnected || reader.hidden) return;
    const one = onePanel(),
      read = one || large;
    card.classList.toggle('reading', read);
    if (!read) return;
    if (!follows) {
      // From the first use on, the page version follows every repaint of the picture.
      follows = true;
      p.redraw = (upload) => {
        Panel.prototype.redraw.call(p, upload);
        p.layCard();
      };
    }
    page.show(scroller.clientWidth - 28, (one ? bigText : large) ? 1.3 : 1);
  };
  p.canvas.setAttribute('aria-label', labels[p.id]);
  p.canvas.addEventListener('click', (e) => {
    const r = p.canvas.getBoundingClientRect(),
      hit = p.hit({ x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height });
    if (hit?.action === 'focus') toggleFocus(p);
    else if (typeof hit?.action === 'function') hit.action();
  });
  bar.append(zoom);
  scroller.append(p.canvas, page.root);
  card.append(bar, scroller);
  p.article = card;
}
// On a phone one Enlarge button in the top bar serves every panel.
let bigText = false;
$('text-size').onclick = () => {
  bigText = !bigText;
  $('text-size').textContent = bigText ? 'Fit' : 'Enlarge';
  $('text-size').setAttribute('aria-pressed', String(bigText));
  updateFlat();
};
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
// A link that names a room, look or league opens it straight away in a browser with no
// headset. A bare link stops at the launcher, which says so and offers the preview.
const directLink = legacyLink || validRooms.includes(requestedRoom) || !!linkedKey;
function checkSupport() {
  return findHeadset(navigator.xr, (answer) => {
    const { found, title, note } = launcherStatus(answer, !flatOnly);
    // A browser that has not answered yet keeps its Enter buttons, so a slow headset is never locked out.
    if ('ar' in answer) $('enter-ar').disabled = !answer.ar || flatOnly;
    if ('vr' in answer) $('enter-vr').disabled = !answer.vr || flatOnly;
    $('launch').classList.toggle('no-headset', !found);
    const lead = document.createElement('strong');
    lead.textContent = title;
    $('support').replaceChildren(lead, note);
    if (!found && !answer.slow && directLink && !preview) flat(true);
  });
}

// ---------- live data ----------
function onLiveNow() {
  syncMenu();
  const t = views.tickerText();
  if (rooms) rooms.setTicker(t || say('PAPER SCAN UNAVAILABLE', 'SAMPLE SCAN'));
  if (rooms && state.dock === 'sports') rooms.setSportsTicker(views.sports.ticker());
}
// Coalesce near-simultaneous feed completions. Avoid repainting large wall
// textures when an unrelated room receives data.
let feedsDirty = false,
  sportsDirty = false;
onScores(() => {
  sportsDirty = true;
});
function refreshSports() {
  if (state.dock !== 'sports' || (!session && document.hidden)) return;
  views.sports.refresh();
}
setInterval(refreshSports, 60000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshSports();
});
window.addEventListener('pageshow', refreshSports);

const seen = {};
onLive(() => {
  feedsDirty = true;
});
function flushFeeds() {
  feedsDirty = false;
  const changed = Object.keys(sources).filter((k) => seen[k] !== live[k]);
  for (const k of changed) seen[k] = live[k];
  const dependencies = { invest: ['agentic', 'paper'], ops: ['ops', 'paper', 'nfl'], sports: ['nfl'], study: [] };
  if (changed.some((k) => dependencies[state.dock].includes(k))) redrawZone();
  onLiveNow();
}
loadLive();
const refreshPeriod = 10 * 60 * 1000;
setInterval(() => {
  if (session || !document.hidden) loadLive();
}, refreshPeriod);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - live.loadedAt >= refreshPeriod) loadLive();
});

// ---------- frame loop ----------
let lastTick = 0,
  lastT = 0;
renderer.setAnimationLoop((t) => {
  // Keep the full headset cadence. A static preview needs much less GPU work.
  if (!renderer.xr.isPresenting && !look && !mouse.drag && t >= lastT && t - lastT < (preview ? 32 : 80)) return;
  if (feedsDirty) flushFeeds();
  if (sportsDirty) {
    sportsDirty = false;
    if (state.dock === 'sports') {
      redrawZone();
      onLiveNow();
    }
  }
  const dt = Math.min(0.1, (t - lastT) / 1000) || 0;
  lastT = t;
  if (renderer.xr.isPresenting) {
    recordFrame(t);
    if (pendingRecenter > 0 && --pendingRecenter === 0) recenter();
  }
  if (t - lastTick >= 1000 || t < lastTick) {
    lastTick = t;
    const tm = state.timer;
    if (tm.running) {
      tm.left = Math.max(0, (tm.endAt - Date.now()) / 1000);
      if (tm.left <= 0) {
        tm.running = false;
        saveStudy();
      }
      // While it runs only the ring and clock change, so send that part alone
      // (0.25 megapixels, not 1.7). Finishing changes the buttons: full repaint.
      const ps = panels.session;
      if (ps.mesh.visible && !(tm.running && !repaint.has(ps) && ps.patch(renderer, ...TIMER_RECT)))
        requestRepaint(ps);
    }
    const minute = new Date().getMinutes();
    if (minute !== state.minute) {
      state.minute = minute;
      if (state.dock !== 'study') redrawZone();
      onLiveNow();
    }
  }
  // ease every visible screen toward where it should be
  const k = 1 - Math.exp(-dt * 12);
  for (const [id] of SCREENS[state.dock]) {
    const p = panels[id];
    if (!p.mesh.visible || pointers.some((q) => q.drag?.panel === p)) continue;
    p.mesh.position.lerp(p.goal.p, k);
    p.mesh.quaternion.slerp(p.goal.q, k);
    p.mesh.scale.setScalar(p.mesh.scale.x + (p.goal.s - p.mesh.scale.x) * k);
  }
  rooms?.tick(dt);
  updatePointers();
  if (repaint.size) paintQueued();
  else paintedSum = paintSum();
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
if (SAMPLE) {
  document.title = 'Sample · ' + document.title;
  $('sample-tag').hidden = false;
  $('source-note').textContent =
    'Everything here is made up for a test copy. No feed, account or saved record is read.';
}
renderLog();
showLanding();
checkSupport();
if ($('hide-menu').dataset.early) flat(true); // tapped before this script had loaded
refreshSports();
// Without 3D there is no room to stand in, so do not download one.
if (!flatOnly)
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
  pending: () => repaint.size,
};
Object.assign(window.__shq, { state, panels, dock, live, toggleFocus, enterXR, recenter, renderer, camera });
Object.defineProperty(window.__shq, 'rooms', { get: () => rooms });
