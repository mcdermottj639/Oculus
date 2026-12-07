// All four workspaces share one Skyline shell, environment map and furniture cache.
import * as THREE from 'three';
import { MEDIA, buildPenthouse } from './realroom.js?v=6d7312e';

// Where each room's screens live: position, yaw (ry), tilt (rx) and width in metres.
const arc = (a, r, y, w) => ({ p: [r * Math.sin(a), y, -r * Math.cos(a)], ry: -a, rx: 0, w });
export const SPOTS = {
  ops: {
    needs: arc(-0.965, 2.4, 1.73, 1.48),
    health: { ...arc(0, 3.05, 1.95, 3.05 * 1.14), curve: 1.14 },
    today: arc(0.965, 2.4, 1.73, 1.48),
  },
  invest: {
    hero: { ...arc(0, MEDIA.R, MEDIA.y, MEDIA.R * MEDIA.span), curve: MEDIA.span },
    apex: arc(-0.955, 2.6, 1.71, 1.54),
    agentic: arc(0.955, 2.6, 1.71, 1.54),
    desk: { p: [0, 0.925, -1.06], ry: 0, rx: -0.68, w: 0.91 },
  },
  sports: {
    league: arc(-0.97, 2.65, 1.76, 1.65),
    board: { ...arc(0, 3.34, 2.05, 3.34 * 1.22), curve: 1.22 },
    game: arc(0.97, 2.65, 1.76, 1.65),
  },
  study: {
    deck: arc(0, 1.95, 1.33, 1.52),
    session: arc(0.72, 1.95, 1.48, 1.12),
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
export async function buildRooms(renderer) {
  const real = await buildPenthouse(renderer).catch((e) => {
    console.warn('Skyline failed. Panels remain available.', e);
    return null;
  });
  const root = real?.group ?? new THREE.Group();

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
    if (id === current || !Object.hasOwn(SPOTS, id)) return;
    current = id;
    real?.setWorkspace(id);
  }
  setZone('invest');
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
      return real?.furniture ?? 0;
    },
    real: real && {
      get zone() {
        return current;
      },
      id: 'a',
      env: real.env,
      exposure: real.exposure,
      name: real.name,
      degraded: real.degraded,
    },
  };
}
