// Build 1.4 lab: a realistic Investments room in three looks. ?look=a|b|c opens that look's room; the A/B/C selector switches in place.
// Everything is CC0: furniture from Poly Haven, surfaces from ambientCG, the skyline from Poly Haven's Shanghai Bund panorama.
// Quest-minded: one photo sphere for the view, image-based light from that same photo, a few real lights,
// and "baked" light pools and contact shadows painted once instead of real-time shadows.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = './assets/real/';
const MAPS = { // which maps each ambientCG set has
  WoodFloor064: 'cnr', WoodFloor051: 'cnra', Wood066: 'cnr', Wood049: 'cnr', Marble016: 'cnr', Marble012: 'cnr',
  Travertine009: 'cnra', Concrete042A: 'cnra', Leather037: 'cnr', Metal051A: 'cnrm', Fabric028: 'cnr', Carpet012: 'cnra',
};

export const LOOKS = {
  a: {
    name: 'Skyline penthouse', sky: 'bund_river_4k.jpg', skyRot: 0, exposure: 1.15, envI: 0.7,
    floor: ['WoodFloor064', 5], walls: ['Wood066', 3, '#9a8a80'], feature: ['Marble016', 1.4], ceil: '#d9d4cc',
    desk: { top: 'Marble016', base: 'Wood066' }, rug: ['Fabric028', '#8c8378'], glass: { left: true, back: false, right: false },
    hemi: ['#c4cdf0', '#3a2a1c', 0.8], warm: 1.2,
  },
  b: {
    name: 'Walnut library', sky: 'bund_river_4k.jpg', skyRot: 0, exposure: 1.05, envI: 0.55,
    floor: ['WoodFloor051', 4], walls: ['Wood049', 2.5, '#7a5a44'], feature: ['Wood049', 1.6, '#5a4030'], ceil: '#3a2c22',
    desk: { top: 'Wood049', base: 'Wood049', pad: true }, rug: ['Carpet012', '#9aa0b8'], glass: { left: true, back: false, right: false },
    hemi: ['#ffd7b0', '#20140c', 0.5], warm: 1.5, shelves: true,
  },
  c: {
    name: 'Daylight trading floor', sky: 'riverside_river_4k.jpg', skyRot: 0, exposure: 0.95, envI: 1.0,
    floor: ['Concrete042A', 3], walls: ['Travertine009', 2, '#ffffff'], feature: ['Marble012', 1.2], ceil: '#f2f0ec',
    desk: { top: 'Marble012', base: 'Metal051A' }, rug: ['Fabric028', '#b8b0a4'], glass: { left: true, back: true, right: true },
    hemi: ['#dfeaff', '#6a6258', 1.1], warm: 0.4,
  },
};
// the look asked for in the address (null if none); the lab always shows one look, A unless asked otherwise
export const LOOK = (() => { const l = (new URLSearchParams(location.search).get('look') || '').toLowerCase(); return LOOKS[l] ? l : null; })();
export const LOOK_IDS = Object.keys(LOOKS);

// Room box: you sit at the origin facing -z. The chart wall curves around you at R.
const W = 9, ZF = -3.75, ZB = 4.5, H = 3.3, R = 3.45;
export const MEDIA = { R, y: 1.95, span: 0.68, gap: 0.02 };

const texLoader = new THREE.TextureLoader();
const cache = {};
function map(set, kind) {
  const key = set + kind;
  if (!cache[key]) {
    const t = texLoader.load(`${BASE}tex/${set}/${kind}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = THREE.Texture.DEFAULT_ANISOTROPY;
    if (kind === 'color') t.colorSpace = THREE.SRGBColorSpace;
    cache[key] = t;
  }
  return cache[key];
}
// A physically based material from an ambientCG set, tiled `rep` times per metre.
function pbr(set, { rep = 1, sx = 1, sy = 1, tint = '#ffffff', rough = 1, metal, envI = 1, polish = 0 } = {}) {
  const has = MAPS[set];
  const rp = (t) => { const c = t.clone(); c.repeat.set(rep * sx, rep * sy); c.needsUpdate = true; return c; };
  const m = new THREE.MeshStandardMaterial({
    map: rp(map(set, 'color')), normalMap: rp(map(set, 'normal')), roughnessMap: rp(map(set, 'rough')),
    color: tint, roughness: rough * (1 - polish), metalness: metal ?? (has.includes('m') ? 1 : 0), envMapIntensity: envI,
  });
  if (has.includes('m')) m.metalnessMap = rp(map(set, 'metal'));
  if (has.includes('a')) { m.aoMap = rp(map(set, 'ao')); m.aoMapIntensity = 0.8; }
  m.normalScale.set(0.8, 0.8);
  return m;
}
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
// Box UVs scaled to real size so tiled textures keep their scale on every face.
function sizedBox(w, h, d, mat) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const [su, sv] = ax > 0.5 ? [d, h] : ay > 0.5 ? [w, d] : [w, h];
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  return new THREE.Mesh(g, mat);
}
function plane(w, h, mat) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  return new THREE.Mesh(g, mat);
}

// Painted once: soft light pools, wall washes and contact shadows. This is the "baked" lighting.
function radial(inner, outer = 'rgba(0,0,0,0)', size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function wash(color) { // a downlight's scallop on a wall
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 20, 4, 64, 60, 130);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const addGlow = (tex, opacity = 1) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
const shade = (tex, opacity = 1) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false });
function decal(g, mat, w, d, x, y, z, rotX = -Math.PI / 2) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = rotX; m.position.set(x, y, z); m.renderOrder = 1; g.add(m); return m;
}

// ---------- furniture ----------
const gltf = new GLTFLoader();
const models = {};
function model(name) { // loaded once, shared by every look (place() clones it)
  return (models[name] ??= new Promise((ok) => gltf.load(`${BASE}models/${name}/${name}.gltf`, (r) => ok(r.scene), undefined, (e) => { console.warn('model failed', name, e); ok(null); })));
}
// Put a model on the floor (or a surface at y), centred on x/z, turned ry. Adds a contact shadow under it.
function place(g, src, [x, y, z], { ry = 0, s = 1, shadow = 1, envI } = {}) {
  if (!src) return null;
  const m = src.clone(true);
  m.scale.setScalar(s); m.rotation.y = ry;
  m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); if (envI != null) o.material.envMapIntensity = envI; } });
  const bb = new THREE.Box3().setFromObject(m), c = bb.getCenter(new THREE.Vector3());
  m.position.set(x - c.x, y - bb.min.y, z - c.z);
  g.add(m);
  if (shadow) {
    const sz = bb.getSize(new THREE.Vector3());
    const d = decal(g, SHADOW, sz.x * 1.25, sz.z * 1.25, x, y + 0.004, z);
    d.material = SHADOW.clone(); d.material.opacity = 0.55 * shadow;
  }
  return m;
}
let SHADOW;

export async function buildRealInvest(renderer, lookId) {
  const L = LOOKS[lookId];
  const g = new THREE.Group();
  SHADOW = shade(radial('rgba(0,0,0,0.85)'));
  const names = ['modern_arm_chair_01', 'mid_century_lounge_chair', 'Sofa_01', 'modern_coffee_table_01', 'side_table_01', 'modern_ceiling_lamp_01',
    'potted_plant_04', 'calathea_orbifolia_01', 'desk_lamp_arm_01', 'marble_bust_01', 'modern_wooden_cabinet', 'Ottoman_01', 'brass_vase_01'];
  const skyTex = new Promise(ok => texLoader.load(BASE + 'sky/' + L.sky, ok));
  const [M, sky] = await Promise.all([Promise.all(names.map(model)).then(a => Object.fromEntries(names.map((n, i) => [n, a[i]]))), skyTex]);

  // the view: a photo sphere far outside the glass, and the light and reflections taken from the same photo
  sky.colorSpace = THREE.SRGBColorSpace;
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(90, 64, 32), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, toneMapped: false, depthWrite: false }));
  sphere.scale.x = -1; sphere.rotation.y = L.skyRot; sphere.position.y = 1.2; sphere.renderOrder = -1;
  g.add(sphere);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(sky).texture; pm.dispose();
  sky.mapping = THREE.UVMapping;

  const zc = (ZF + ZB) / 2, D = ZB - ZF;
  const floorM = pbr(L.floor[0], { rep: 1 / L.floor[1] * 2, polish: lookId === 'c' ? 0.55 : 0.25, envI: L.envI });
  const floor = plane(W, D, floorM); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, zc); g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: L.ceil, roughness: 0.95, envMapIntensity: 0.3 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, zc); g.add(ceil);

  const wallM = pbr(L.walls[0], { rep: 1 / L.walls[1], tint: L.walls[2], rough: 0.9, envI: L.envI * 0.6 });
  const frameM = new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.35, metalness: 0.8, envMapIntensity: L.envI });
  const glassM = new THREE.MeshStandardMaterial({ color: '#0b1018', roughness: 0.04, metalness: 1, transparent: true, opacity: 0.12, envMapIntensity: 1.2, depthWrite: false });
  // a side is either a panelled wall or floor-to-ceiling glass with slim mullions and a low stone sill
  function side(len, glass, put) {
    const s = new THREE.Group();
    if (glass) {
      const sill = sizedBox(len, 0.42, 0.34, pbr(L.feature[0], { rep: 1 / L.feature[1], tint: L.feature[2] || '#ffffff', polish: 0.4, envI: L.envI })); sill.position.set(0, 0.21, 0.1); s.add(sill);
      const n = Math.round(len / 1.5);
      for (let i = 0; i <= n; i++) { const m = box(0.05, H, 0.12, frameM); m.position.set(-len / 2 + i * len / n, H / 2, 0); s.add(m); }
      for (const y of [0.42, H - 0.05]) { const t = box(len, 0.06, 0.12, frameM); t.position.set(0, y, 0); s.add(t); }
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(len, H - 0.42), glassM); pane.position.set(0, 0.42 + (H - 0.42) / 2, -0.02); s.add(pane);
    } else {
      const w = plane(len, H, wallM); w.position.set(0, H / 2, 0); s.add(w);
      const base = box(len, 0.1, 0.02, frameM); base.position.set(0, 0.05, 0.01); s.add(base);
    }
    put(s); g.add(s);
  }
  side(W, false, s => s.position.set(0, 0, ZF));                                                  // front: the media wall
  side(D, L.glass.left, s => { s.position.set(-W / 2, 0, zc); s.rotation.y = Math.PI / 2; });   // left
  side(D, L.glass.right, s => { s.position.set(W / 2, 0, zc); s.rotation.y = -Math.PI / 2; });  // right
  side(W, L.glass.back, s => { s.position.set(0, 0, ZB); s.rotation.y = Math.PI; });            // behind you

  // ---------- the media wall: a stone surround and a curved, recessed display bay the chart screens sit in ----------
  const feat = pbr(L.feature[0], { rep: 1 / L.feature[1], tint: L.feature[2] || '#ffffff', polish: 0.5, envI: L.envI });
  const slab = sizedBox(6.6, H, 0.06, feat); slab.position.set(0, H / 2, ZF + 0.03); g.add(slab);
  const th0 = MEDIA.span + MEDIA.gap, th = th0 * 2 + 0.12;                  // bay angle, a little wider than both screens
  const bayGeo = new THREE.CylinderGeometry(R + 0.06, R + 0.06, 1.72, 48, 1, true, Math.PI - th / 2, th);
  const bay = new THREE.Mesh(bayGeo, new THREE.MeshStandardMaterial({ color: '#06080d', roughness: 0.6, side: THREE.BackSide, envMapIntensity: 0.3 }));
  bay.position.set(0, MEDIA.y, 0); g.add(bay);
  // walnut (or stone) bands above and below the bay, and a soft backlight that spills on the wall
  const bandM = pbr(L.walls[0], { rep: 2, tint: L.walls[2], rough: 0.6, envI: L.envI });
  for (const [y, h] of [[MEDIA.y + 0.92, 0.12], [MEDIA.y - 0.92, 0.12]]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.12, R + 0.12, h, 48, 1, true, Math.PI - th / 2 - 0.02, th + 0.04), bandM);
    ring.material = bandM.clone(); ring.material.side = THREE.DoubleSide; ring.position.y = y; g.add(ring);
  }
  const halo = decal(g, addGlow(radial('rgba(90,140,255,0.22)'), 1), 8.5, 3.6, 0, MEDIA.y, ZF + 0.07, 0);
  halo.renderOrder = 0;
  // credenza under the screens
  const cab = place(g, M.modern_wooden_cabinet, [0, 0, -3.05], { ry: 0, s: 1, envI: L.envI });
  const cabTop = cab ? new THREE.Box3().setFromObject(cab).max.y : 0.6;
  // nothing tall on the credenza: the wall above it is one screen now, and a vase there hid its bottom edge (vase and bust moved to the lounge tables)

  // ---------- the desk ----------
  const topM = pbr(L.desk.top, { rep: 1.2, tint: L.desk.top === 'Wood049' ? '#a07a5a' : '#ffffff', polish: 0.45, envI: L.envI * 0.5 });
  const baseM = pbr(L.desk.base, { rep: 1.5, tint: L.desk.base === 'Metal051A' ? '#c8c8cc' : L.walls[2], rough: 0.7, envI: L.envI });
  const deskZ = -1.0;
  const top = sizedBox(2.2, 0.05, 0.95, topM); top.position.set(0, 0.735, deskZ); g.add(top);
  for (const x of [-1.0, 1.0]) { const leg = sizedBox(0.06, 0.71, 0.86, baseM); leg.position.set(x, 0.355, deskZ); g.add(leg); }
  const modesty = sizedBox(1.94, 0.42, 0.03, baseM); modesty.position.set(0, 0.5, deskZ - 0.38); g.add(modesty);
  if (L.desk.pad || lookId === 'a') { const pad = sizedBox(1.0, 0.006, 0.5, pbr('Leather037', { rep: 2, tint: '#4a3426', rough: 0.8 })); pad.position.set(0, 0.763, deskZ + 0.18); g.add(pad); }
  decal(g, SHADOW, 2.8, 1.5, 0, 0.004, deskZ, -Math.PI / 2).material.opacity = 0.6;
  place(g, M.desk_lamp_arm_01, [-1.0, 0.76, deskZ - 0.38], { ry: 2.4, s: 0.55, shadow: 0.6 });
  place(g, M.potted_plant_04, [0.9, 0.76, deskZ - 0.28], { s: 1, shadow: 0.6 });

  // ---------- lounge behind and to the right ----------
  const rug = plane(3.2, 2.4, pbr(L.rug[0], { rep: 1.2, tint: L.rug[1], rough: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(2.4, 0.006, 2.3); g.add(rug);
  place(g, M.Sofa_01, [3.75, 0, 2.3], { ry: -Math.PI / 2, envI: L.envI });
  const coffee = place(g, M.modern_coffee_table_01, [2.4, 0, 2.3], { ry: Math.PI / 2, envI: L.envI });
  place(g, M.brass_vase_01, [2.4, coffee ? new THREE.Box3().setFromObject(coffee).max.y : 0.4, 2.3], { s: 1.2, shadow: 0 });
  place(g, M.mid_century_lounge_chair, [1.0, 0, 2.6], { ry: Math.PI / 2 + 0.3, envI: L.envI });
  const side1 = place(g, M.side_table_01, [3.8, 0, 0.9], { envI: L.envI });
  const sideTop = side1 ? new THREE.Box3().setFromObject(side1).max.y : 0.5;
  place(g, M.marble_bust_01, [3.8, sideTop, 0.9], { ry: -Math.PI / 2, s: 0.9, shadow: 0 });
  place(g, M.calathea_orbifolia_01, [-3.9, 0, -3.2], { s: 1.3 });
  place(g, M.modern_arm_chair_01, [-3.3, 0, 1.2], { ry: -Math.PI / 2 - 0.5, envI: L.envI });
  place(g, M.Ottoman_01, [-3.1, 0, 2.2], { envI: L.envI });
  const lamp = place(g, M.modern_ceiling_lamp_01, [2.4, 0, 2.3], { shadow: 0 });
  if (lamp) { const bb = new THREE.Box3().setFromObject(lamp); lamp.position.y += H - bb.max.y; }

  // bookshelves for the library look: real-size boxes in walnut with a lit back
  if (L.shelves) {
    const sh = new THREE.Group(), back = pbr('Wood049', { rep: 1.5, tint: '#4a3426' });
    for (let i = 0; i < 4; i++) {
      const x = -3 + i * 2;
      const frame = sizedBox(1.8, 2.6, 0.38, back); frame.position.set(x, 1.3, ZB - 0.2); sh.add(frame);
      for (let k = 0; k < 4; k++) decal(sh, addGlow(radial('rgba(255,190,120,0.25)'), 1), 1.6, 0.5, x, 0.45 + k * 0.6, ZB - 0.395, 0).rotation.y = Math.PI;
    }
    g.add(sh);
  }

  // ---------- light: soft fill from the photo, a cool key from the windows, warm lamps, and painted pools ----------
  const hemi = new THREE.HemisphereLight(L.hemi[0], L.hemi[1], L.hemi[2]); g.add(hemi);
  const key = new THREE.DirectionalLight(lookId === 'c' ? '#fff4e6' : '#9fb4ff', lookId === 'c' ? 1.6 : 0.5); key.position.set(-6, 5, -2); g.add(key);
  const deskLamp = new THREE.PointLight('#ffc98a', 2.2 * L.warm, 3.5, 2); deskLamp.position.set(-0.75, 1.25, deskZ - 0.1); g.add(deskLamp);
  const lounge = new THREE.PointLight('#ffd2a0', 6 * L.warm, 6, 2); lounge.position.set(2.4, 2.6, 2.3); g.add(lounge);
  // cove strips along the ceiling edge and the light they throw down the walls
  const cove = new THREE.MeshBasicMaterial({ color: lookId === 'c' ? '#ffffff' : '#ffd9a8', toneMapped: false });
  for (const [w, d, x, z] of [[W - 0.3, 0.04, 0, ZF + 0.12], [0.04, D - 0.3, W / 2 - 0.12, zc]]) { const s = box(w, 0.025, d, cove); s.position.set(x, H - 0.02, z); g.add(s); }
  const washM = addGlow(wash(lookId === 'c' ? 'rgba(255,255,255,0.18)' : 'rgba(255,200,140,0.3)'), L.warm > 1 ? 1 : 0.8);
  for (let i = 0; i < 6; i++) { const m = decal(g, washM, 0.9, 1.8, -3.75 + i * 1.5, H - 0.9, ZF + 0.075, 0); }
  if (!L.glass.right) for (let i = 0; i < 5; i++) { const m = decal(g, washM, 0.9, 1.8, W / 2 - 0.02, H - 0.9, -2.8 + i * 1.5, 0); m.rotation.y = -Math.PI / 2; }
  // downlight pools on the floor
  const poolM = addGlow(radial(lookId === 'c' ? 'rgba(255,255,255,0.05)' : 'rgba(255,190,120,0.16)'));
  for (const [x, z, s] of [[0, deskZ, 2.6], [2.4, 2.3, 3.2], [-3.2, 1.6, 2.2], [0, -2.9, 3]]) decal(g, poolM, s, s, x, 0.008, z);
  // downlight cans in the ceiling
  const can = new THREE.MeshBasicMaterial({ color: '#fff3e0', toneMapped: false });
  for (const [x, z] of [[-1.5, -1], [1.5, -1], [-1.5, 1.5], [1.5, 1.5], [-3, -2.5], [3, -2.5], [-3, 3], [0, 3.5]]) {
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), can); d.rotation.x = Math.PI / 2; d.position.set(x, H - 0.005, z); g.add(d);
  }

  // ticker strip on the band above the bay
  // ticker band across the top of the wall: 0.2 m tall, so its letters are about 1.5° of view from the seat
  const ticker = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.2), new THREE.MeshBasicMaterial({ color: '#000000', toneMapped: false }));
  ticker.position.set(0, MEDIA.y + 1.14, ZF + 0.08); g.add(ticker);

  g.userData = { sky: null, hemi: ['#000000', '#000000', 0], sun: ['#000000', 0], real: true };
  return { group: g, env, ticker, exposure: L.exposure, name: L.name };
}
