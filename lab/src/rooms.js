// Four distinct rooms for the immersive mode. The seat is at the origin, eyes about 1.2 m up, looking down -z.
// Shells, skylines and light are drawn in code (painted textures stand in for baked lighting);
// furniture is the CC0 KayKit Furniture Bits pack, recoloured to a muted palette.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MEDIA, buildRealInvest } from './realroom.js?v=d589df7';

const MODELS = [
  'couch',
  'armchair',
  'table_medium',
  'table_low',
  'table_small',
  'shelf_B_large_decorated',
  'cabinet_medium_decorated',
  'lamp_standing',
  'lamp_table',
  'rug_rectangle_A',
  'rug_oval_A',
  'cactus_medium_A',
  'pictureframe_large_A',
  'book_set',
];

// Where each room's screens live: position, yaw (ry), tilt (rx) and width in metres.
const arc = (a, r, y, w) => ({ p: [r * Math.sin(a), y, -r * Math.cos(a)], ry: -a, rx: 0, w });
export const SPOTS = {
  ops: { needs: arc(-0.72, 3.3, 1.85, 1.75), health: arc(0, 3.5, 1.9, 2.3), today: arc(0.72, 3.3, 1.85, 1.75) },
  invest: {
    hero: { ...arc(0, MEDIA.R, MEDIA.y, MEDIA.R * MEDIA.span), curve: MEDIA.span },
    apex: arc(-0.955, 2.6, 1.71, 1.54),
    agentic: arc(0.955, 2.6, 1.71, 1.54),
    desk: { p: [0, 0.925, -1.06], ry: 0, rx: -0.68, w: 0.91 },
  },
  sports: {
    board: { p: [0, 2.05, -4.2], ry: 0, rx: 0, w: 4.7 },
    game: { p: [2.9, 1.45, -2.3], ry: -0.85, rx: 0, w: 1.4 },
  },
  study: {
    deck: { p: [0, 0.86, -0.72], ry: 0, rx: -0.85, w: 0.7 },
    session: { p: [1.45, 1.6, -2.1], ry: -0.5, rx: 0, w: 1.3 },
  },
};

// ---------- small helpers ----------
function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = THREE.Texture.DEFAULT_ANISOTROPY;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}
const basic = (o) => new THREE.MeshBasicMaterial(o);
const rnd = (
  (seed) => () =>
    (seed = (seed * 16807) % 2147483647) / 2147483647
)(20261203);

function grad(ctx, w, h, stops, vertical = true) {
  const g = vertical ? ctx.createLinearGradient(0, 0, 0, h) : ctx.createLinearGradient(0, 0, w, 0);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// A city at night or dusk, painted once. Wraps around the room far outside the windows.
function skyline(theme) {
  const sky = {
    night: [
      [0, '#03060f'],
      [0.45, '#0a1836'],
      [0.74, '#1c3a78'],
      [0.8, '#2f5aa8'],
    ],
    dusk: [
      [0, '#0a0e24'],
      [0.45, '#2b2a5c'],
      [0.7, '#8c5873'],
      [0.8, '#e0946a'],
    ],
  }[theme];
  const lit = { night: ['#ffd98a', '#9fd4ff', '#fff3cf'], dusk: ['#ffd98a', '#ffe9bd', '#a8d1ff'] }[theme];
  return tex(
    4096,
    1024,
    (c, w, h) => {
      grad(c, w, h, sky);
      if (theme === 'night') {
        c.fillStyle = '#ffffff';
        for (let i = 0; i < 500; i++) {
          c.globalAlpha = rnd() * 0.8;
          c.fillRect(rnd() * w, rnd() * h * 0.55, 2, 2);
        }
        c.globalAlpha = 1;
      }
      const base = h * 0.8;
      const layers = [
        [0.5, '#16264d', 0.25],
        [0.38, '#0e1a36', 0.5],
        [0.27, '#070d1e', 0.85],
      ];
      layers.forEach(([maxH, col, litP], li) => {
        let x = 0;
        while (x < w) {
          const bw = 36 + rnd() * 90,
            bh = h * maxH * (0.25 + rnd() * rnd() * 1.1) + 30;
          c.fillStyle = col;
          c.fillRect(x, base - bh, bw, bh + 4);
          if (rnd() < 0.18) c.fillRect(x + bw / 2 - 3, base - bh - 40 - rnd() * 60, 6, 100);
          const cw = 6 + li * 2,
            ch = 9 + li * 3;
          for (let wy = base - bh + 10; wy < base - 8; wy += ch + 6)
            for (let wx = x + 6; wx < x + bw - cw; wx += cw + 5) {
              if (rnd() < litP * 0.5) {
                c.globalAlpha = 0.35 + rnd() * 0.6;
                c.fillStyle = lit[Math.floor(rnd() * lit.length)];
                c.fillRect(wx, wy, cw, ch);
              }
            }
          c.globalAlpha = 1;
          x += bw + rnd() * 14;
        }
      });
      grad(c, w, h, [
        [0.8, 'rgba(4,8,18,0)'],
        [0.83, '#04070f'],
        [1, '#02040a'],
      ]);
    },
    [1, 1],
  );
}

const FLOORS = {
  stone: (accent) =>
    tex(1024, 1024, (c, w, h) => {
      c.fillStyle = '#0b0f1a';
      c.fillRect(0, 0, w, h);
      const g = c.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.55);
      g.addColorStop(0, accent);
      g.addColorStop(0.35, 'rgba(40,60,110,0.25)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,255,255,0.045)';
      c.lineWidth = 2;
      for (let i = 0; i <= 8; i++) {
        c.beginPath();
        c.moveTo((i * w) / 8, 0);
        c.lineTo((i * w) / 8, h);
        c.moveTo(0, (i * h) / 8);
        c.lineTo(w, (i * h) / 8);
        c.stroke();
      }
    }),
  wood: (tone) =>
    tex(1024, 1024, (c, w, h) => {
      const [r, g, b] = tone;
      for (let y = 0; y < h; y += 64) {
        let x = -rnd() * 200;
        while (x < w) {
          const len = 180 + rnd() * 260,
            k = 0.75 + rnd() * 0.5;
          c.fillStyle = `rgb(${(r * k) | 0},${(g * k) | 0},${(b * k) | 0})`;
          c.fillRect(x, y, len - 2, 62);
          c.fillStyle = 'rgba(0,0,0,0.25)';
          c.fillRect(x + len - 2, y, 2, 64);
          x += len;
        }
        c.fillStyle = 'rgba(0,0,0,0.3)';
        c.fillRect(0, y + 62, w, 2);
      }
      const v = c.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, w * 0.7);
      v.addColorStop(0, 'rgba(255,220,170,0.16)');
      v.addColorStop(1, 'rgba(0,0,0,0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    }),
};

function wallTex(top, mid, slats) {
  return tex(
    512,
    512,
    (c, w, h) => {
      grad(c, w, h, [
        [0, top],
        [0.55, mid],
        [1, top],
      ]);
      if (slats) {
        c.fillStyle = 'rgba(0,0,0,0.28)';
        for (let x = 0; x < w; x += 32) c.fillRect(x, 0, 5, h);
        c.fillStyle = 'rgba(255,255,255,0.04)';
        for (let x = 6; x < w; x += 32) c.fillRect(x, 0, 2, h);
      }
    },
    slats ? [slats, 1] : null,
  );
}

function glow(color, size = 256) {
  return tex(size, size, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

// ---------- shell: floor, ceiling, and per side either a wall or a window with mullions ----------
function shell(g, { w, zf, zb, h, floor, ceil = '#080a12', sides, frame = '#0a0c14' }) {
  const d = zb - zf,
    zc = (zf + zb) / 2;
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), basic({ map: floor }));
  f.rotation.x = -Math.PI / 2;
  f.position.set(0, 0, zc);
  g.add(f);
  const c = new THREE.Mesh(new THREE.PlaneGeometry(w, d), basic({ color: ceil }));
  c.rotation.x = Math.PI / 2;
  c.position.set(0, h, zc);
  g.add(c);
  const defs = {
    front: [w, [0, h / 2, zf], 0],
    back: [w, [0, h / 2, zb], Math.PI],
    left: [d, [-w / 2, h / 2, zc], Math.PI / 2],
    right: [d, [w / 2, h / 2, zc], -Math.PI / 2],
  };
  for (const [side, [len, pos, ry]] of Object.entries(defs)) {
    const s = sides[side];
    const grp = new THREE.Group();
    grp.position.set(...pos);
    grp.rotation.y = ry;
    g.add(grp);
    if (s.wall) {
      grp.add(new THREE.Mesh(new THREE.PlaneGeometry(len, h), basic({ map: s.wall })));
      continue;
    }
    // window: floor-to-ceiling glass with slim mullions and a sill
    const fm = basic({ color: frame });
    const n = Math.round(len / 1.8);
    for (let i = 0; i <= n; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.08), fm);
      m.position.x = -len / 2 + (i * len) / n;
      grp.add(m);
    }
    for (const y of [-h / 2 + 0.12, h / 2 - 0.1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(len, 0.24, 0.1), fm);
      b.position.y = y;
      grp.add(b);
    }
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(len, h),
      basic({ color: '#9fc4ff', transparent: true, opacity: 0.045, depthWrite: false }),
    );
    grp.add(glass);
  }
}

function strip(g, w, h, d, color, p, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic({ color }));
  m.position.set(...p);
  m.rotation.y = ry;
  g.add(m);
  return m;
}
function pool(g, color, r, p) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 2, r * 2),
    basic({ map: glow(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(p[0], p[1] + 0.01, p[2]);
  g.add(m);
  return m;
}

export async function buildRooms(renderer) {
  const root = new THREE.Group();
  const hemi = new THREE.HemisphereLight('#bcd0ff', '#1a1420', 1.1);
  const sun = new THREE.DirectionalLight('#ffffff', 0.9);
  sun.position.set(-2, 5, 3);
  root.add(hemi, sun);

  const skylineRoom = buildRealInvest(renderer).catch((e) => {
    console.warn('Skyline failed. Panels remain available.', e);
    return null;
  });

  // Other rooms can populate their furniture after entry. A single missing
  // model should never prevent the rest of the room from opening.
  const templates = {},
    waiting = new Map();
  let furnTex = null;
  const loader = new GLTFLoader().setPath('./assets/furniture/');
  for (const m of MODELS) {
    loader
      .loadAsync(m + '.gltf')
      .then((r) => {
        templates[m] = r.scene;
        if (!furnTex) preparePalette(r.scene);
        for (const args of waiting.get(m) || []) insert(...args);
      })
      .catch((e) => console.warn('Optional furnishing unavailable', m, e))
      .finally(() => waiting.delete(m));
  }
  function preparePalette(src) {
    // All models in this pack share a palette. Mute the brightest colours once.
    let img = null;
    src.traverse((o) => {
      if (o.isMesh && o.material.map && !img) img = o.material.map.image;
    });
    if (img) {
      furnTex = tex(img.width, img.height, (c, w, h) => {
        c.drawImage(img, 0, 0);
        const d = c.getImageData(0, 0, w, h),
          a = d.data;
        for (let i = 0; i < a.length; i += 4) {
          const l = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
          for (let k = 0; k < 3; k++) a[i + k] = Math.min(255, (l + (a[i + k] - l) * 0.38) * 0.82);
        }
        c.putImageData(d, 0, 0);
      });
      furnTex.flipY = false;
    }
  }
  const mats = {};
  const mat = (tint) => mats[tint] || (mats[tint] = new THREE.MeshLambertMaterial({ map: furnTex, color: tint }));
  function put(group, name, ...rest) {
    if (!waiting.has(name)) waiting.set(name, []);
    waiting.get(name).push([group, name, ...rest]);
  }
  function insert(g, name, p, { ry = 0, s = 1, tint = '#ffffff' } = {}) {
    const t = templates[name];
    if (!t) return null;
    const o = t.clone(true);
    o.traverse((m) => {
      if (m.isMesh) m.material = mat(tint);
    });
    o.position.set(...p);
    o.rotation.y = ry;
    if (Array.isArray(s)) o.scale.set(...s);
    else o.scale.setScalar(s);
    g.add(o);
    return o;
  }

  // one far skyline cylinder per theme, shared by the rooms that use it
  const skies = {};
  const skyFor = (theme) => {
    if (!skies[theme]) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(60, 60, 44, 48, 1, true),
        basic({ map: skyline(theme), side: THREE.BackSide }),
      );
      m.position.y = 22 - 44 * 0.2 - 1.5;
      skies[theme] = m;
      root.add(m);
    }
    return skies[theme];
  };

  const zones = {};

  // ===== Operations: a high-rise command centre at night =====
  {
    const g = (zones.ops = new THREE.Group());
    g.userData = { sky: 'night', hemi: ['#a9c4ff', '#0b1020', 1.15], sun: ['#cfe0ff', 0.7] };
    shell(g, {
      w: 13,
      zf: -7,
      zb: 4.5,
      h: 5.2,
      floor: FLOORS.stone('rgba(70,150,255,0.5)'),
      sides: { front: {}, left: {}, right: {}, back: { wall: wallTex('#0a0d18', '#151b2e', 10) } },
    });
    // ceiling light rings
    for (const [r, col] of [
      [1.7, '#bfe0ff'],
      [2.8, '#5aa2ff'],
      [3.9, '#2b5fbf'],
    ]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 8, 96), basic({ color: col }));
      t.rotation.x = Math.PI / 2;
      t.position.set(0, 5.05, -1.2);
      g.add(t);
    }
    // curved command desk wrapping the seat, with a lit front edge
    const a0 = Math.PI / 2 - 1.25,
      len = 2.5;
    const top = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.5, 64, 1, a0, len), basic({ color: '#141a2c' }));
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.74;
    g.add(top);
    const front = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.42, 0.74, 64, 1, true, Math.PI - 1.25, len),
      basic({ color: '#0d1220', side: THREE.DoubleSide }),
    );
    front.position.y = 0.37;
    g.add(front);
    const edge = new THREE.Mesh(
      new THREE.CylinderGeometry(1.505, 1.505, 0.03, 64, 1, true, Math.PI - 1.25, len),
      basic({ color: '#4fc3ff', side: THREE.DoubleSide }),
    );
    edge.position.y = 0.72;
    g.add(edge);
    const under = new THREE.Mesh(
      new THREE.CylinderGeometry(1.44, 1.44, 0.025, 64, 1, true, Math.PI - 1.25, len),
      basic({ color: '#2a7fff', side: THREE.DoubleSide }),
    );
    under.position.y = 0.05;
    g.add(under);
    pool(g, 'rgba(60,150,255,0.55)', 2.6, [0, 0, -0.4]);
    // light rails above and below the video wall; the city shows through around the screens
    for (const y of [0.48, 3.42]) {
      const l = new THREE.Mesh(
        new THREE.CylinderGeometry(3.74, 3.74, 0.03, 64, 1, true, Math.PI - 1.25, 2.5),
        basic({ color: '#4fc3ff', side: THREE.DoubleSide }),
      );
      l.position.y = y;
      g.add(l);
    }
    // lounge corner behind, for depth
    put(g, 'armchair', [-3.6, 0, 2.2], { ry: 2.4, s: 0.62, tint: '#8fa0c0' });
    put(g, 'armchair', [-2.2, 0, 3.0], { ry: 2.9, s: 0.62, tint: '#8fa0c0' });
    put(g, 'table_low', [-2.7, 0, 1.9], { ry: 0.4, s: 0.45, tint: '#7888a8' });
    put(g, 'lamp_standing', [4.6, 0, 2.6], { s: 0.75, tint: '#b0c0e0' });
    pool(g, 'rgba(255,220,160,0.35)', 1.4, [4.6, 0, 2.6]);
    put(g, 'cabinet_medium_decorated', [3.2, 0, 3.5], { ry: Math.PI, s: 0.6, tint: '#8090b0' });
  }

  // ===== Sports: a den with a wall-sized scoreboard =====
  {
    const g = (zones.sports = new THREE.Group());
    g.userData = { sky: 'night', hemi: ['#ffcfa0', '#140c08', 1.05], sun: ['#ffc890', 0.8] };
    const slat = wallTex('#120b07', '#2c1c12', 18);
    shell(g, {
      w: 10.5,
      zf: -4.5,
      zb: 4.2,
      h: 3.7,
      floor: FLOORS.wood([70, 46, 30]),
      frame: '#0c0806',
      sides: {
        front: { wall: slat },
        left: { wall: wallTex('#140d09', '#2a1c14', 12) },
        right: { wall: wallTex('#140d09', '#2a1c14', 12) },
        back: {},
      },
    });
    // warm cove light around the ceiling and a glow frame around the big screen
    for (const [w, d, p] of [
      [10.3, 0.06, [0, 3.62, -4.4]],
      [10.3, 0.06, [0, 3.62, 4.1]],
      [0.06, 8.5, [-5.15, 3.62, 0]],
      [0.06, 8.5, [5.15, 3.62, 0]],
    ])
      strip(g, w, 0.05, d, '#ffa24a', p);
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 4.0),
      basic({
        map: glow('rgba(255,150,60,0.5)'),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    halo.position.set(0, 2.05, -4.44);
    g.add(halo);
    // built-in shelving either side of the screen
    for (const x of [-4.1, 4.1])
      for (const y of [0.9, 1.6, 2.3, 3.0])
        put(g, 'shelf_B_large_decorated', [x, y, -4.3], { s: [0.72, 0.8, 0.7], tint: '#a08068' });
    // seating: sofa to the left, armchair to the right, coffee table and rug in front
    put(g, 'rug_oval_A', [0, 0, -1.7], { s: [1.5, 1, 1.5], tint: '#5c4a44' });
    put(g, 'table_low', [0, 0, -1.9], { s: [0.62, 0.78, 0.6], tint: '#8a6a52' });
    put(g, 'book_set', [0.3, 0.42, -1.9], { ry: 0.5, s: 0.4, tint: '#b09070' });
    put(g, 'couch', [-2.5, 0, -1.2], { ry: 1.15, s: 0.74, tint: '#8a7468' });
    put(g, 'armchair', [2.55, 0, -0.6], { ry: -1.3, s: 0.7, tint: '#8a7468' });
    put(g, 'table_small', [3.4, 0, -1.9], { s: 0.5, tint: '#8a6a52' });
    put(g, 'lamp_table', [3.4, 0.5, -1.9], { s: 0.45, tint: '#e0c8a0' });
    pool(g, 'rgba(255,170,90,0.4)', 1.5, [3.4, 0, -1.9]);
    put(g, 'lamp_standing', [-4.5, 0, -3.6], { s: 0.78, tint: '#e0c8a0' });
    pool(g, 'rgba(255,170,90,0.4)', 1.6, [-4.5, 0, -3.6]);
    pool(g, 'rgba(255,140,60,0.28)', 3.4, [0, 0, -2.4]);
  }

  // ===== Study: a library desk beside a window at dusk =====
  {
    const g = (zones.study = new THREE.Group());
    g.userData = { sky: 'dusk', hemi: ['#ffe0b8', '#1c140e', 1.25], sun: ['#ffd0a0', 1.0] };
    const panel = wallTex('#1e150e', '#4a3422');
    shell(g, {
      w: 8,
      zf: -3.0,
      zb: 4,
      h: 3.6,
      floor: FLOORS.wood([120, 82, 52]),
      frame: '#1a120c',
      sides: {
        front: { wall: panel },
        left: {},
        right: { wall: wallTex('#221810', '#4a3626') },
        back: { wall: wallTex('#221810', '#4a3626') },
      },
    });
    // a full wall of books, lit from above
    for (let c = -4; c <= 4; c++)
      for (let r = 0; r < 7; r++)
        put(g, 'shelf_B_large_decorated', [c * 0.86, 0.5 + r * 0.42, -2.82], {
          s: [0.425, 0.45, 0.5],
          tint: (r + c) % 2 ? '#c8a078' : '#b08868',
        });
    strip(g, 7.6, 0.03, 0.05, '#ffcf8a', [0, 3.42, -2.7]);
    // desk, lamp and the study tablet (the screen itself is placed by SPOTS.study.deck)
    put(g, 'table_medium', [0, 0, -1.2], { s: [1.05, 0.74, 0.5], tint: '#b88a62' });
    put(g, 'lamp_table', [-0.82, 0.74, -1.5], { s: 0.34, tint: '#f0d8b0' });
    pool(g, 'rgba(255,200,120,0.5)', 0.75, [-0.82, 0.745, -1.5]);
    put(g, 'book_set', [0.8, 0.83, -1.52], { ry: -0.25, s: 0.36, tint: '#c8a078' });
    put(g, 'cactus_medium_A', [0.9, 0.74, -1.2], { s: 0.18, tint: '#a8c090' });
    put(g, 'rug_rectangle_A', [0, 0, -0.3], { s: [1.3, 1, 1.7], tint: '#7a5a4a' });
    put(g, 'armchair', [2.7, 0, 1.4], { ry: -2.3, s: 0.66, tint: '#a08a70' });
    put(g, 'lamp_standing', [3.4, 0, 2.6], { s: 0.78, tint: '#f0d8b0' });
    pool(g, 'rgba(255,200,120,0.4)', 1.6, [3.4, 0, 2.6]);
    put(g, 'pictureframe_large_A', [3.94, 1.9, -0.6], { ry: -Math.PI / 2, s: 0.9, tint: '#c8a078' });
    put(g, 'pictureframe_large_A', [3.94, 1.9, 0.7], { ry: -Math.PI / 2, s: 0.9, tint: '#c8a078' });
    pool(g, 'rgba(255,190,120,0.3)', 3, [0, 0, -0.8]);
  }

  const real = await skylineRoom;
  zones.invest = real?.group ?? new THREE.Group();
  if (!real) zones.invest.userData = { sky: 'night', hemi: ['#c4cdf0', '#3a2a1c', 1], sun: ['#ffffff', 0.5] };
  for (const g of Object.values(zones)) {
    g.visible = false;
    root.add(g);
  }

  // The source and age stay pinned while only the quote strip moves.
  // Fit a complete price cycle into one texture so no names are cropped.
  let current = null,
    tickTex = null,
    lastTicker = null,
    speed = 0;
  function applyTexture(mesh, texture) {
    mesh.material.map?.dispose();
    mesh.material.map = texture;
    mesh.material.color.set('#ffffff');
    mesh.material.needsUpdate = true;
  }
  function setTicker(value) {
    if (!real) return;
    const source = value?.label || 'APEX PAPER SCAN';
    const text = value?.text || (typeof value === 'string' && value) || 'Market data unavailable';
    const key = JSON.stringify([source, text]);
    if (key === lastTicker) return;
    lastTicker = key;
    const aspect = (MEDIA.R * MEDIA.span) / MEDIA.tickerHeight;
    const height = 112;
    const labelWidth = Math.round(MEDIA.labelFraction * aspect * height);
    applyTexture(
      real.tickerLabel,
      tex(labelWidth, height, (c, w, h) => {
        c.fillStyle = '#202736';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#ffcb8d';
        c.textBaseline = 'middle';
        c.textAlign = 'center';
        c.font = '600 59px "Space Grotesk","Segoe UI",sans-serif';
        c.fillText(source, w / 2, h / 2 + 3, w - 48);
      }),
    );
    const font = '600 72px "Space Grotesk","Segoe UI",sans-serif';
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = font;
    const visible = aspect * height - labelWidth;
    const scroll = !!value?.text && ctx.measureText(text).width > visible - 72;
    const line = scroll ? text + '      •      ' : text;
    const width = scroll ? ctx.measureText(line).width : visible;
    tickTex = tex(
      Math.min(4096, Math.ceil(width)),
      height,
      (c, w, h) => {
        c.fillStyle = '#101723';
        c.fillRect(0, 0, w, h);
        c.scale(w / width, 1);
        c.font = font;
        c.fillStyle = '#f1ede5';
        c.textBaseline = 'middle';
        c.fillText(line, 36, h / 2 + 3, width - 72);
      },
      [visible / width, 1],
    );
    speed = scroll ? 126 / width : 0;
    applyTexture(real.ticker, tickTex);
  }

  function setZone(id) {
    current = id;
    for (const [k, g] of Object.entries(zones)) g.visible = k === id;
    const u = zones[id].userData;
    for (const [k, m] of Object.entries(skies)) m.visible = false;
    if (u.sky) skyFor(u.sky).visible = true;
    hemi.color.set(u.hemi[0]);
    hemi.groundColor.set(u.hemi[1]);
    hemi.intensity = u.hemi[2];
    sun.color.set(u.sun[0]);
    sun.intensity = u.sun[1];
  }
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function tick(dt) {
    if (tickTex && root.visible && current === 'invest' && !reducedMotion) {
      tickTex.offset.x = (tickTex.offset.x + dt * speed) % 1;
    }
  }
  return {
    root,
    setZone,
    tick,
    setTicker,
    setEyeHeight: (m) => real?.setEyeHeight(m),
    get furniture() {
      return Object.keys(templates).length;
    },
    real: real && {
      zone: 'invest',
      id: 'a',
      env: real.env,
      exposure: real.exposure,
      name: real.name,
      degraded: real.degraded,
    },
  };
}
