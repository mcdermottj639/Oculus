// Skyline penthouse. All assets are CC0, listed in assets/real/CREDITS.txt.
// Nearby furniture and architecture have real depth. Only the distant city uses a panorama.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
  // Three multiplies the roughness map by this factor, then clamps the result.
  // Low-valued scans need a gain above one to avoid mirror-like wood and leather.
  const mat = new THREE.MeshStandardMaterial({ color, roughness: Math.min(1, roughness), envMapIntensity });
  mat.normalScale.setScalar(0.55);
  for (const [file, slot] of [
    ['color', 'map'],
    ['normal', 'normalMap'],
    ['rough', 'roughnessMap'],
  ]) {
    const url = BASE + 'tex/' + set + '/' + file + '.jpg';
    const key = url + '@' + rep;
    if (!cache.has(key))
      cache.set(
        key,
        loader
          .loadAsync(url)
          .then((t) => {
            if (file === 'color') t.colorSpace = THREE.SRGBColorSpace;
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.anisotropy = Math.min(8, THREE.Texture.DEFAULT_ANISOTROPY);
            t.repeat.set(rep, rep);
            t.needsUpdate = true;
            return t;
          })
          .catch(() => null),
      );
    cache.get(key).then((t) => {
      if (!t) return;
      if (slot === 'roughnessMap') mat.roughness = roughness;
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
  const map = falloff(),
    groups = new Map();
  const make = (blending) =>
    new THREE.MeshBasicMaterial({
      map,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending,
    });
  const shadow = make(THREE.NormalBlending),
    light = make(THREE.AdditiveBlending);
  function pool(g, x, y, z, w, d, color, opacity, rx = -Math.PI / 2, ry = 0) {
    // Batch in the support's coordinate system so lifted desks keep their shadows.
    if (!groups.has(g)) {
      const layer = new THREE.Group();
      g.add(layer);
      groups.set(g, layer);
    }
    const tint = new THREE.Color(color),
      geo = new THREE.PlaneGeometry(w, d);
    geo.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(
        Array.from({ length: 4 }, () => [tint.r, tint.g, tint.b, opacity]).flat(),
        4,
      ),
    );
    return mount(groups.get(g), geo, color === 0 ? shadow : light, x, y, z, rx, ry);
  }
  pool.finish = () => {
    for (const group of groups.values()) batchStatic(group);
  };
  return pool;
}

// Fixed plaster lighting. Bake the indirect cove wash and recessed lamp surrounds
// once, then use a single opaque ceiling draw in both eyes.
function ceiling(width, depth) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#29252a';
  ctx.fillRect(0, 0, 512, 512);
  for (let d = 0; d < 118; d++) {
    const k = Math.exp(-d / 31),
      hot = Math.exp(-d / 6);
    ctx.strokeStyle =
      'rgb(' +
      [50 + 125 * k + 60 * hot, 44 + 78 * k + 66 * hot, 44 + 35 * k + 39 * hot].map(Math.round).join(',') +
      ')';
    ctx.strokeRect(d + 0.5, d + 0.5, 511 - 2 * d, 511 - 2 * d);
  }
  ctx.fillStyle = '#322c2c';
  ctx.fillRect(118, 118, 276, 276);
  for (const x of [0.19, 0.81])
    for (const y of [0.17, 0.5, 0.83]) {
      const u = x * c.width,
        v = y * c.height;
      const glow = ctx.createRadialGradient(u, v, 0, u, v, 55);
      for (const [k, col] of [
        [0, '#ffedca'],
        [0.039, '#ffe1ac'],
        [0.045, '#201a17'],
        [0.08, '#1b1513'],
        [0.098, '#ffd59c36'],
        [1, '#ffce8f00'],
      ])
        glow.addColorStop(k, col);
      ctx.fillStyle = glow;
      ctx.fillRect(u - 55, v - 55, 110, 110);
    }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, THREE.Texture.DEFAULT_ANISOTROPY);
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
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
    const geo = new THREE.SphereGeometry(90, 64, 24);
    const uv = geo.attributes.uv;
    // Compress the distant side azimuths smoothly to keep the nearby yellow
    // riverfront outside the glass. The towers sit just left of the wall.
    const cityU = (u) => 0.682 + 0.36 * Math.tanh((u - 0.5) * 2.65);
    const cityV = (v) => 0.522 + 0.85 * (v - 0.5);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, cityU(uv.getX(i)), cityV(uv.getY(i)));
    const sphere = mount(
      g,
      geo,
      new THREE.MeshBasicMaterial({ map: sky, color: 0xb5c4df, side: THREE.BackSide, toneMapped: false }),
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
      ctx.drawImage(
        sky.image,
        cityU(u) * sky.image.width,
        (1 - cityV(1)) * sky.image.height,
        4,
        (cityV(1) - cityV(0)) * sky.image.height,
        x,
        0,
        1,
        c.height,
      );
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

// Merge repeated architectural strips per wall. Keep separate walls for culling.
// Only call on static geometry owned by this group, never shared furniture.
function batchStatic(group) {
  const batches = new Map();
  for (const m of group.children) {
    if (!m.isMesh) continue;
    if (!batches.has(m.material)) batches.set(m.material, []);
    batches.get(m.material).push(m);
  }
  for (const [material, meshes] of batches) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map((m) => {
      m.updateMatrix();
      return m.geometry.applyMatrix4(m.matrix);
    });
    const combined = mergeGeometries(geometries, false);
    for (const m of meshes) {
      group.remove(m);
      m.geometry.dispose();
    }
    group.add(new THREE.Mesh(combined, material));
  }
}

export async function buildPenthouse(renderer) {
  const g = new THREE.Group(),
    pool = lighting();
  const sky = panorama(g, renderer);
  const D = ZB - ZF,
    zc = (ZB + ZF) / 2,
    deskZ = -1.05;
  const wood = surface('Wood066', 0.42, '#c9aa91', 1.52, 0.47);
  const marble = surface('Marble016', 0.42, '#c3c5ca', 1.83, 0.39);
  const metal = new THREE.MeshStandardMaterial({ color: '#22272d', roughness: 0.4, metalness: 0.65 });
  const brass = new THREE.MeshStandardMaterial({ color: '#c99869', roughness: 0.3, metalness: 0.6 });
  const lamp = flat('#ffdbab'),
    dark = flat('#101723');
  const floor = plane(W, D, surface('WoodFloor064', 0.36, '#c3af9e', 1.27, 0.55));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = zc;
  g.add(floor);
  const roof = ceiling(W, D);
  roof.rotation.x = Math.PI / 2;
  roof.position.set(0, H, zc);
  g.add(roof);
  // Soft light at the perimeter and a dark join where the floor meets the walls.
  for (const x of [-3.67, -1.83, 0, 1.83, 3.67]) {
    pool(g, x, 0.001, ZF + 0.74, 2.22, 3.6, '#92b2e1', 0.15);
    pool(g, -3.74, 0.001, zc + x, 3.6, 2.22, '#92b2e1', 0.14);
  }

  // Continuous corner glazing. Leave the central sightline clear of mullions.
  function windows(width, x, z, ry) {
    const side = new THREE.Group();
    side.position.set(x, 0, z);
    side.rotation.y = ry;
    g.add(side);
    slab(side, marble, width, 0.3, 0.24, 0, 0.15, 0);
    slab(side, brass, width, 0.009, 0.25, 0, 0.305, 0);
    for (let i = 0; i <= 5; i++) {
      const u = width * (i / 5 - 0.5);
      slab(side, metal, 0.036, H, 0.078, u, H / 2, 0);
      // A narrow satin edge catches the cove light as you turn past the glazing.
      slab(side, brass, 0.004, H, 0.003, u - 0.011, H / 2, 0.04);
      pool(side, u, 0.312, 0.05, 0.22, 0.14, 0, 0.45);
    }
    // A real outer sill gives binocular depth between the frame and distant water.
    slab(side, metal, width, 0.055, 0.56, 0, 0.268, -0.33);
    slab(side, metal, width, 0.045, 0.24, 0, H - 0.19, 0.015);
    slab(side, brass, width, 0.009, 0.02, 0, H - 0.06, 0.135);
    slab(side, wood, width, 0.21, 0.26, 0, H - 0.105, 0);
    slab(side, lamp, width, 0.018, 0.015, 0, H - 0.205, 0.136);
    pool(side, 0, 0.003, 0.12, width * 1.35, 0.64, 0, 0.65);
    batchStatic(side);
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
    // The recessed walnut returns give the wall a real silhouette at grazing angles.
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 10; j++)
        slab(side, wood, 0.048, H - 0.39, 0.048, sign * (width / 2 - 0.06 - j * 0.068), H / 2 - 0.044, 0.029);
      slab(side, brass, 0.012, H - 0.39, 0.053, sign * (width / 2 - 0.735), H / 2 - 0.044, 0.029);
      pool(side, sign * (width / 2 - 0.35), H / 2, 0.003, 1.08, H * 1.8, 0, 0.8, 0);
    }
    slab(side, lamp, width, 0.014, 0.023, 0, H - 0.22, 0);
    for (let i = 0; i < 5; i++) {
      const u = width * ((i + 0.5) / 5 - 0.5);
      if (i) slab(side, brass, 0.009, H, 0.008, u - width / 10, H / 2, 0);
      pool(side, u, H - 1.18, 0.006, width * 0.32, 2.33, '#ffd199', 0.23, 0);
      pool(side, u, H - 2.13, 0.007, width * 0.34, 3.9, '#ffb16b', 0.09, 0);
    }
    batchStatic(side);
  }
  wall(D, W / 2, zc, -Math.PI / 2);
  wall(W, 0, ZB, Math.PI);

  // Raise the desk and ticker with the working height. The shell, floor, and
  // seating stay fixed to local-floor when a standing user recenters.
  const areas = {};
  for (const id of ['invest', 'ops', 'sports', 'study']) {
    const base = new THREE.Group(),
      lift = new THREE.Group();
    base.name = id;
    base.visible = false;
    base.add(lift);
    g.add(base);
    areas[id] = { base, lift };
  }
  const { lift, base: invest } = areas.invest;
  function makeTicker(mountPoint, radius, y, accent) {
    const parent = new THREE.Group();
    mountPoint.add(parent);
    rail(parent, dark, radius + 0.012, 0.224, y, MEDIA.span + 0.014);
    rail(parent, accent, radius + 0.004, 0.005, y + 0.11);
    const labelSpan = MEDIA.span * MEDIA.labelFraction;
    const label = rail(parent, flat('#101723'), radius, MEDIA.tickerHeight, y, labelSpan);
    label.rotation.y = (MEDIA.span - labelSpan) / 2;
    const strip = rail(parent, flat('#101723'), radius, MEDIA.tickerHeight, y, MEDIA.span - labelSpan);
    strip.rotation.y = -labelSpan / 2;
    return { group: parent, label, strip, aspect: (radius * MEDIA.span) / MEDIA.tickerHeight };
  }
  const tickerY = MEDIA.y + (MEDIA.span * R * 740) / 2200 / 2 + 0.147;
  const tickers = {
    invest: makeTicker(lift, R, tickerY, lamp),
    // Slightly nearer than the scoreboard. This clears both its upper edge
    // and the ceiling throughout the full 0.8–2.2 m recenter range.
    sports: makeTicker(areas.sports.lift, 3.02, 3.17, flat('#92dec6')),
  };
  const legs = [];
  for (const x of [-1.04, 1.04]) {
    legs.push([slab(invest, wood, 0.18, 1, 0.84, x, 0, deskZ), 0.69]);
    pool(invest, x, 0.004, deskZ, 0.72, 1.55, 0, 0.92);
  }
  slab(lift, wood, 2.34, 0.064, 1.01, 0, 0.7, deskZ);
  slab(lift, brass, 2.36, 0.009, 1.03, 0, 0.726, deskZ);
  slab(lift, marble, 2.38, 0.033, 1.04, 0, 0.744, deskZ);
  slab(lift, surface('Leather037', 1.3, '#65554a', 1.37, 0.28), 1.13, 0.005, 0.58, 0, 0.763, deskZ + 0.05);
  pool(lift, 0, 0.766, deskZ + 0.05, 1.06, 0.53, 0, 0.63);
  pool(lift, 0, 0.766, deskZ + 0.05, 1.12, 0.57, '#76b6ef', 0.095);
  pool(invest, 0, 0.003, deskZ, 3.5, 2.3, 0, 0.6);
  pool(lift, -0.88, 0.762, deskZ - 0.16, 0.64, 0.65, '#ffbf76', 0.16);
  function setEyeHeight(m) {
    const offset = THREE.MathUtils.clamp(m, 0.8, 2.2) - 1.2;
    for (const room of Object.values(areas)) room.lift.position.y = offset;
    for (const [leg, height] of legs) {
      leg.scale.y = height + offset;
      leg.position.y = leg.scale.y / 2;
    }
  }
  const fill = new THREE.HemisphereLight('#ceddff', '#50392b', 1.05);
  g.add(fill);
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
    pool(g, x, 0.009, 2.3, 3.4, 3.4, '#ffcf96', 0.13);
  }

  // The desk and floor are usable while optional models stream in. Dependent
  // objects (such as a vase on a table) only appear after their support exists.
  const models = new Map(),
    placements = [];
  let furniture = 0;
  function place(...args) {
    const p = placeModel(...args);
    placements.push(p);
    return p;
  }
  async function placeModel(group, name, x, y, z, ry = 0, scale = 1) {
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
    furniture++;
    // Separate a dense contact patch from the larger, softer penumbra.
    pool(group, x, y + 0.001, z, sz.x * 1.35, sz.z * 1.35, 0, 0.92);
    pool(group, x + sz.x * 0.07, y + 0.001, z + sz.z * 0.05, sz.x * 2.42, sz.z * 2.14, 0, 0.52);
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

  // Operations gets a broad graphite console. Keep the light below the
  // display so a thin edge and diffuse reflections define the workspace.
  const graphite = new THREE.MeshStandardMaterial({ color: '#243242', roughness: 0.42, metalness: 0.35 });
  const cyan = flat('#7bc8df');
  const ops = areas.ops.lift;
  for (const x of [-1.28, 1.28]) {
    legs.push([slab(areas.ops.base, metal, 0.15, 1, 0.68, x, 0, -1.03), 0.64]);
    pool(areas.ops.base, x, 0.003, -1.03, 0.8, 1.4, 0, 0.88);
  }
  slab(ops, graphite, 2.8, 0.072, 0.78, 0, 0.66, -1.03);
  slab(ops, cyan, 2.78, 0.006, 0.781, 0, 0.687, -1.03);
  slab(ops, marble, 2.84, 0.032, 0.82, 0, 0.711, -1.03);
  slab(ops, graphite, 1.67, 0.007, 0.56, 0, 0.731, -1.03);
  pool(areas.ops.base, 0, 0.003, -1.03, 3.96, 2.12, 0, 0.63);
  pool(ops, 0, 0.737, -1.03, 1.64, 0.54, '#8ed7ff', 0.14);
  for (const x of [-1.23, 1.23]) place(ops, 'potted_plant_04', x, 0.727, -1.31, 0, 0.64);

  // Sports opens the floor in front of a cinema-sized curved scoreboard.
  // The low table stays on the floor when standing, clear of the side panels.
  const sports = areas.sports.base;
  const felt = surface('Fabric028', 1.2, '#416453', 1);
  const runner = plane(3.2, 2.1, felt);
  runner.position.set(0, 0.006, -1.61);
  runner.rotation.x = -Math.PI / 2;
  sports.add(runner);
  slab(sports, wood, 1.85, 0.06, 0.76, 0, 0.38, -1.52);
  slab(sports, brass, 1.83, 0.009, 0.75, 0, 0.349, -1.52);
  for (const x of [-0.65, 0.65]) slab(sports, metal, 0.095, 0.35, 0.61, x, 0.175, -1.52);
  pool(sports, 0, 0.01, -1.52, 2.54, 1.22, 0, 0.88);
  pool(sports, 0, 0.012, -2.1, 2.5, 0.7, '#79ffc9', 0.15);
  for (const x of [-2.13, 2.13]) place(sports, 'modern_arm_chair_01', x, 0, 0.03, Math.PI + Math.sign(x) * 0.6);
  // A narrow strip under the table echoes the scoreboard.
  slab(sports, flat('#92dec6'), 1.42, 0.008, 0.012, 0, 0.33, -1.155);
  batchStatic(sports);

  // Study has a walnut writing desk, brass reading light and two
  // clothbound books. Keep the lamp on the back corner, beyond the nearer
  // paired reading plane so its shade cannot cross questions or answers.
  const study = areas.study.lift;
  for (const x of [-0.94, 0.94]) {
    legs.push([slab(areas.study.base, wood, 0.09, 1, 0.86, x, 0, -1.07), 0.67]);
    pool(areas.study.base, x, 0.004, -1.07, 0.64, 1.63, 0, 0.88);
  }
  slab(study, wood, 2.14, 0.06, 1.09, 0, 0.69, -1.07);
  slab(study, brass, 2.142, 0.004, 1.092, 0, 0.707, -1.07);
  pool(areas.study.base, 0, 0.003, -1.07, 3.12, 2.18, 0, 0.63);
  const hide = surface('Leather037', 1.3, '#664638', 1.37, 0.28);
  slab(study, hide, 0.86, 0.005, 0.44, 0, 0.723, -0.87);
  place(study, 'desk_lamp_arm_01', -0.85, 0.72, -1.446, 2.4, 0.43);
  pool(study, -0.83, 0.722, -1.31, 0.54, 0.58, '#ffc48c', 0.18);
  for (const [i, color] of ['#2d4c52', '#804c38'].entries()) {
    const book = new THREE.Group();
    const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.82 });
    slab(book, cloth, 0.19, 0.004, 0.25, 0, 0.002, 0);
    slab(book, cloth, 0.19, 0.004, 0.25, 0, 0.034, 0);
    slab(book, cloth, 0.006, 0.032, 0.25, -0.092, 0.018, 0);
    slab(
      book,
      new THREE.MeshStandardMaterial({ color: '#d1b994', roughness: 0.86 }),
      0.18,
      0.028,
      0.241,
      0,
      0.018,
      0,
    );
    batchStatic(book);
    book.position.set(0.62, 0.721 + i * 0.036, -0.95);
    book.rotation.y = 0.07 - i * 0.21;
    study.add(book);
  }
  pool(study, 0.62, 0.7208, -0.95, 0.39, 0.45, 0, 0.93);
  batchStatic(study);
  batchStatic(ops);

  // Reuse one movable light so switching rooms keeps the shader light count
  // constant. The panorama, rear lounge, materials and models stay resident.
  const moods = {
    invest: ['#ceddff', 1.05, '#a9c6ff', '#ffd6a7', 0.85, -0.91, 1.11, deskZ - 0.2, '#ffdbab'],
    ops: ['#d6e9ff', 1.18, '#afdaff', '#93d5ff', 1.7, 0, 1.52, -1.04, '#b6e3fa'],
    sports: ['#a8c5ed', 0.76, '#8bade9', '#93f5cf', 1.2, 0, 0.99, -1.6, '#a5dccb'],
    study: ['#ffe6c3', 1.04, '#ffdeac', '#ffcd8e', 1.28, -0.86, 1.1, -1.37, '#ffd09e'],
  };
  function setWorkspace(id) {
    for (const [name, room] of Object.entries(areas)) room.base.visible = name === id;
    const [ambient, intensity, windowLight, accent, power, x, y, z, trim] = moods[id];
    fill.color.set(ambient);
    fill.intensity = intensity;
    key.color.set(windowLight);
    lamp.color.set(trim);
    deskLight.color.set(accent);
    deskLight.intensity = power;
    deskLight.position.set(x, y, z);
    (id === 'sports' ? areas[id].base : areas[id].lift).add(deskLight);
  }
  setEyeHeight(1.2);
  setWorkspace('invest');

  // The cabinet and table may enqueue a second wave of dependent models.
  // Do not hold up room entry while these optional objects load.
  Promise.allSettled(placements)
    .then(() => Promise.allSettled(placements))
    .then(pool.finish);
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
  g.userData.real = true;
  return {
    group: g,
    env,
    tickers,
    setEyeHeight,
    setWorkspace,
    get furniture() {
      return furniture;
    },
    exposure: 1.14,
    name: 'Skyline penthouse',
    degraded: !env,
  };
}
