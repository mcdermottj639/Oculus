// Skyline penthouse. All assets are CC0, listed in assets/real/CREDITS.txt.
// Nearby furniture and architecture have real depth. Only the distant city uses a panorama.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = './assets/real/';
const W = 9,
  ZF = -4.2,
  ZB = 4.5,
  H = 4.35,
  R = 3.2;
export const MEDIA = { R, y: 2.04, span: 1.22, tickerHeight: 0.18, labelFraction: 0.36 };
const loader = new THREE.TextureLoader();
const gltf = new GLTFLoader();
const cache = new Map();

// A late or missing surface keeps its plain finish. Neither furniture nor surface
// downloads are on the critical path for opening a room.
function surface(set, rep, color, roughness = 0.75, envMapIntensity = 0.8) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, envMapIntensity });
  mat.normalScale.setScalar(0.55);
  for (const [file, slot] of [
    ['color', 'map'],
    ['normal', 'normalMap'],
    ['rough', 'roughnessMap'],
  ]) {
    const url = BASE + 'tex/' + set + '/' + file + '.jpg';
    if (!cache.has(url))
      cache.set(
        url,
        loader.loadAsync(url).catch(() => null),
      );
    cache.get(url).then((src) => {
      if (!src) return;
      const t = src.clone();
      if (file === 'color') t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(8, THREE.Texture.DEFAULT_ANISOTROPY);
      t.repeat.set(rep, rep);
      t.needsUpdate = true;
      mat[slot] = t;
      mat.needsUpdate = true;
    });
  }
  return mat;
}

const flat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
function mount(g, geo, mat, x, y, z, rx = 0, ry = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0, 'YXZ');
  g.add(m);
  return m;
}
// Box UVs scaled to real size so tiled textures keep their scale on every face.
function sizedBox(w, h, d, mat) {
  const g = new THREE.BoxGeometry(w, h, d),
    uv = g.attributes.uv,
    n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i)),
      ay = Math.abs(n.getY(i));
    const [su, sv] = ax > 0.5 ? [d, h] : ay > 0.5 ? [w, d] : [w, h];
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  return new THREE.Mesh(g, mat);
}
function plane(w, h, mat) {
  const g = new THREE.PlaneGeometry(w, h),
    uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  return new THREE.Mesh(g, mat);
}

function slab(g, m, w, h, d, x, y, z) {
  const a = sizedBox(w, h, d, m);
  a.position.set(x, y, z);
  g.add(a);
  return a;
}

// Precompute a soft falloff once. The same texture gives contact shadows, diffuse
// light on the stone, and warm downlight scallops without per-eye shadow maps.
function falloff() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d'),
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [k, a] of [
    [0, 1],
    [0.2, 0.82],
    [0.5, 0.37],
    [0.78, 0.08],
    [1, 0],
  ])
    grad.addColorStop(k, 'rgba(255,255,255,' + a + ')');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function lighting() {
  const map = falloff();
  return (g, x, y, z, w, d, color, opacity, rx = -Math.PI / 2, ry = 0) =>
    mount(
      g,
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({
        map,
        color,
        opacity,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: color === 0 ? THREE.NormalBlending : THREE.AdditiveBlending,
      }),
      x,
      y,
      z,
      rx,
      ry,
    );
}

// The rail follows the same arc as the wall, so both ends stay in view.
// Front-facing UVs are laid out by arc length to keep type undistorted.
function rail(g, mat, radius, height, y, span = MEDIA.span) {
  const geo = new THREE.PlaneGeometry(radius * span, height, 48);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) / radius;
    p.setXYZ(i, radius * Math.sin(a), p.getY(i), -radius * Math.cos(a));
  }
  geo.computeVertexNormals();
  return mount(g, geo, mat, 0, y, 0);
}

async function panorama(g, renderer) {
  let timer;
  try {
    const sky = await Promise.race([
      loader.loadAsync(BASE + 'sky/bund_river_4k.jpg'),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Skyline timed out')), 12000);
      }),
    ]);
    sky.colorSpace = THREE.SRGBColorSpace;
    // Frame only the riverbank portion of the source. Put the panorama seam behind
    // the opaque back wall. The low horizon leaves a strip of city between screens.
    const geo = new THREE.SphereGeometry(90, 80, 40);
    const uv = geo.attributes.uv;
    // Compress the distant side azimuths smoothly to keep the nearby yellow
    // riverfront outside the glass. The towers sit just left of the wall.
    const cityU = (u) => 0.682 + 0.36 * Math.tanh((u - 0.5) * 2.65);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, cityU(uv.getX(i)), 0.054 + 0.954 * uv.getY(i));
    const sphere = mount(
      g,
      geo,
      new THREE.MeshBasicMaterial({ map: sky, color: 0xc1cbe1, side: THREE.BackSide, toneMapped: false }),
      0,
      1.2,
      0,
      0,
      -Math.PI / 2,
    );
    sphere.scale.x = -1;
    sphere.renderOrder = -1;
    // A smaller copy is sufficient for rough reflections. Keep the visible city at 4K.
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d');
    // Move the reflected skyline into the same forward hemisphere as the window.
    for (let x = 0; x < c.width; x++) {
      const u = (x / c.width + 0.75) % 1;
      ctx.drawImage(sky.image, cityU(u) * sky.image.width, 0, 4, 0.946 * sky.image.height, x, 0, 1, c.height);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    try {
      return pm.fromEquirectangular(t).texture;
    } finally {
      pm.dispose();
      t.dispose();
    }
  } catch (e) {
    console.warn('Skyline lighting unavailable. Using the simple room finish.', e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function buildRealInvest(renderer) {
  const g = new THREE.Group(),
    pool = lighting();
  const sky = panorama(g, renderer);
  const D = ZB - ZF,
    zc = (ZB + ZF) / 2,
    deskZ = -1.05;
  const wood = surface('Wood066', 0.42, '#c4a289', 0.8);
  const marble = surface('Marble016', 0.42, '#b5b7c3', 0.96, 0.46);
  const metal = new THREE.MeshStandardMaterial({ color: '#22272d', roughness: 0.4, metalness: 0.65 });
  const brass = new THREE.MeshStandardMaterial({ color: '#c99869', roughness: 0.3, metalness: 0.6 });
  const lamp = flat('#ffdbab'),
    dark = flat('#101723');
  const floor = plane(W, D, surface('WoodFloor064', 0.36, '#d3bda4'));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = zc;
  g.add(floor);
  mount(
    g,
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ color: '#928572', roughness: 0.94 }),
    0,
    H,
    zc,
    Math.PI / 2,
  );

  // Continuous corner glazing. Leave the central sightline clear of mullions.
  function windows(width, x, z, ry) {
    const side = new THREE.Group();
    side.position.set(x, 0, z);
    side.rotation.y = ry;
    g.add(side);
    slab(side, marble, width, 0.3, 0.24, 0, 0.15, 0);
    slab(side, brass, width, 0.009, 0.25, 0, 0.305, 0);
    for (let i = 0; i <= 5; i++) slab(side, metal, 0.033, H, 0.067, width * (i / 5 - 0.5), H / 2, 0);
    slab(side, wood, width, 0.21, 0.26, 0, H - 0.105, 0);
    slab(side, lamp, width, 0.018, 0.015, 0, H - 0.205, 0.136);
    pool(side, 0, 0.003, 0.12, width * 1.35, 0.64, 0, 0.65);
  }
  windows(W, 0, ZF, 0);
  windows(D, -W / 2, zc, Math.PI / 2);

  // Walnut panels and inset brass seams, lit with overlapping warm wall washes.
  function wall(width, x, z, ry) {
    const side = new THREE.Group();
    side.position.set(x, 0, z);
    side.rotation.y = ry;
    g.add(side);
    side.add(plane(width, H, wood));
    side.children[0].position.y = H / 2;
    slab(side, metal, width, 0.13, 0.025, 0, 0.065, 0);
    slab(side, lamp, width, 0.014, 0.023, 0, H - 0.22, 0);
    for (let i = 0; i < 5; i++) {
      const u = width * ((i + 0.5) / 5 - 0.5);
      if (i) slab(side, brass, 0.009, H, 0.008, u - width / 10, H / 2, 0);
      pool(side, u, H - 1.18, 0.006, width * 0.32, 2.33, '#ffd199', 0.23, 0);
      pool(side, u, H - 2.13, 0.007, width * 0.34, 3.9, '#ffb16b', 0.09, 0);
    }
  }
  wall(D, W / 2, zc, -Math.PI / 2);
  wall(W, 0, ZB, Math.PI);

  // Raise the desk and ticker with the working height. The shell, floor, and
  // seating stay fixed to local-floor when a standing user recenters.
  const lift = new THREE.Group();
  g.add(lift);
  const tickerY = MEDIA.y + (MEDIA.span * R * 740) / 2200 / 2 + 0.147;
  rail(lift, dark, R + 0.012, 0.224, tickerY, MEDIA.span + 0.014);
  rail(lift, lamp, R + 0.004, 0.005, tickerY + 0.11);
  const labelSpan = MEDIA.span * MEDIA.labelFraction;
  const tickerLabel = rail(lift, flat('#101723'), R, MEDIA.tickerHeight, tickerY, labelSpan);
  tickerLabel.rotation.y = (MEDIA.span - labelSpan) / 2;
  const ticker = rail(lift, flat('#101723'), R, MEDIA.tickerHeight, tickerY, MEDIA.span - labelSpan);
  ticker.rotation.y = -labelSpan / 2;
  const legs = [];
  for (const x of [-1.04, 1.04]) {
    legs.push(slab(g, wood, 0.18, 1, 0.84, x, 0, deskZ));
    pool(g, x, 0.004, deskZ, 0.72, 1.55, 0, 0.92);
  }
  slab(lift, wood, 2.34, 0.064, 1.01, 0, 0.7, deskZ);
  slab(lift, brass, 2.36, 0.009, 1.03, 0, 0.726, deskZ);
  slab(lift, marble, 2.38, 0.033, 1.04, 0, 0.744, deskZ);
  slab(lift, surface('Leather037', 1.3, '#493a32', 0.96, 0.28), 1.13, 0.005, 0.58, 0, 0.763, deskZ + 0.05);
  pool(lift, 0, 0.766, deskZ + 0.05, 1.12, 0.57, '#76b6ef', 0.095);
  pool(g, 0, 0.003, deskZ, 3.5, 2.3, 0, 0.6);
  pool(lift, -0.88, 0.762, deskZ - 0.16, 0.64, 0.65, '#ffbf76', 0.16);
  function setEyeHeight(m) {
    lift.position.y = THREE.MathUtils.clamp(m, 0.8, 2.2) - 1.2;
    for (const leg of legs) {
      leg.scale.y = 0.69 + lift.position.y;
      leg.position.y = leg.scale.y / 2;
    }
  }
  setEyeHeight(1.2);

  g.add(new THREE.HemisphereLight('#ceddff', '#50392b', 1.05));
  const key = new THREE.DirectionalLight('#a9c6ff', 0.66);
  key.position.set(-5, 4, -5);
  g.add(key);
  const deskLight = new THREE.PointLight('#ffd6a7', 0.85, 2.2, 2);
  deskLight.position.set(-0.91, 1.11, deskZ - 0.2);
  lift.add(deskLight);
  const lounge = new THREE.PointLight('#ffe0b8', 9, 6, 2);
  lounge.position.set(2.3, 2.5, 2.3);
  g.add(lounge);
  const rug = plane(3.2, 2.4, surface('Fabric028', 1.2, '#82766e', 1));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(2.4, 0.006, 2.3);
  g.add(rug);
  for (const x of [-2.3, 2.3]) {
    mount(g, new THREE.CircleGeometry(0.055, 16), lamp, x, H - 0.006, 2.3, Math.PI / 2);
    pool(g, x, 0.009, 2.3, 3.4, 3.4, '#ffcf96', 0.13);
  }

  // The desk and floor are usable while optional models stream in. Dependent
  // objects (such as a vase on a table) only appear after their support exists.
  const models = new Map();
  async function place(group, name, x, y, z, ry = 0, scale = 1) {
    if (!models.has(name))
      models.set(
        name,
        gltf
          .loadAsync(BASE + 'models/' + name + '/' + name + '.gltf')
          .then((r) => r.scene)
          .catch((e) => {
            console.warn('Optional furnishing unavailable', name, e);
            return null;
          }),
      );
    const src = await models.get(name);
    if (!src) return null;
    const m = src.clone(true);
    m.rotation.y = ry;
    m.scale.setScalar(scale);
    const bb = new THREE.Box3().setFromObject(m),
      c = bb.getCenter(new THREE.Vector3()),
      sz = bb.getSize(new THREE.Vector3());
    m.position.set(x - c.x, y - bb.min.y, z - c.z);
    group.add(m);
    pool(group, x, y + 0.001, z, sz.x * 1.4, sz.z * 1.4, 0, 0.88);
    return y + sz.y;
  }
  place(lift, 'desk_lamp_arm_01', -0.93, 0.761, deskZ - 0.39, 2.4, 0.4);
  place(lift, 'potted_plant_04', 1.0, 0.761, deskZ - 0.27, 0, 0.92);
  place(g, 'calathea_orbifolia_01', -3.96, 0, ZF + 0.55, 0, 1.38);
  place(g, 'modern_wooden_cabinet', 0, 0, ZB - 0.4, Math.PI).then((y) => {
    if (y != null) place(g, 'marble_bust_01', 0, y, ZB - 0.4, Math.PI, 1.05);
  });
  place(g, 'modern_arm_chair_01', 3.63, 0.006, 2.27, -Math.PI / 2 - 0.12);
  place(g, 'modern_arm_chair_01', 1.15, 0.006, 2.48, Math.PI / 2 + 0.14);
  place(g, 'modern_arm_chair_01', -3.28, 0, 1.63, Math.PI / 2 + 0.6);
  place(g, 'modern_coffee_table_01', 2.4, 0.006, 2.3, Math.PI / 2).then((y) => {
    if (y != null) place(g, 'brass_vase_01', 2.4, y, 2.3, 0, 1.1);
  });

  const env = await sky;
  if (!env && !g.children.some((m) => m.geometry?.type === 'SphereGeometry')) {
    // A sky download error still leaves a softly lit room, with the retry
    // affordance driven by the degraded flag below.
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 128;
    const ctx = c.getContext('2d'),
      bg = ctx.createLinearGradient(0, 0, 0, 128);
    for (const [at, color] of [
      [0, '#0c1426'],
      [0.44, '#273c55'],
      [0.52, '#444057'],
      [0.58, '#17263d'],
      [1, '#081321'],
    ])
      bg.addColorStop(at, color);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 4, 128);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    mount(
      g,
      new THREE.SphereGeometry(90, 24, 16),
      new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, toneMapped: false }),
      0,
      1.2,
      0,
    );
  }
  g.userData = { sky: null, hemi: ['#000000', '#000000', 0], sun: ['#000000', 0], real: true };
  return {
    group: g,
    env,
    ticker,
    tickerLabel,
    setEyeHeight,
    exposure: 1.14,
    name: 'Skyline penthouse',
    degraded: !env,
  };
}
