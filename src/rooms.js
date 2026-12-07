// All four workspaces share one Skyline shell, environment map and furniture cache.
import * as THREE from 'three';
import { MEDIA, buildPenthouse } from './realroom.js?v=8fdcee1';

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
    sportsdesk: { p: [0, 0.865, -1.08], ry: 0, rx: -0.77, w: 0.92 },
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
function applyTexture(mesh, texture) {
  mesh.material.map?.dispose();
  mesh.material.map = texture;
  mesh.material.color.set('#ffffff');
  mesh.material.needsUpdate = true;
}

// Pin the source and date, and move the scores using texture offsets. For a
// long slate, replenish a 4096-pixel window only when it runs out of runway.
// This preserves legible type and bounds texture memory independent of length.
function scoreStrip({ label, strip, aspect }, accent, fallbackLabel, fallbackText) {
  const height = 112,
    labelWidth = Math.round(MEDIA.labelFraction * aspect * height);
  const visible = Math.round(aspect * height - labelWidth);
  const font = '600 72px "Space Grotesk","Segoe UI",sans-serif';
  const measure = document.createElement('canvas').getContext('2d');
  let previousSource,
    previousText,
    scroll = false,
    texture,
    offset,
    start,
    line,
    cycle;
  function paint(c, w, h) {
    c.fillStyle = '#101723';
    c.fillRect(0, 0, w, h);
    c.font = font;
    c.fillStyle = '#f1ede5';
    c.textBaseline = 'middle';
    for (let x = -start; x < w; x += cycle) c.fillText(line, x + 28, h / 2 + 3);
  }
  function update(value) {
    const source = String(value?.label || fallbackLabel);
    const text = String(value?.text || (typeof value === 'string' && value) || fallbackText);
    if (source !== previousSource) {
      previousSource = source;
      applyTexture(
        label,
        tex(labelWidth, height, (c, w, h) => {
          c.fillStyle = '#202736';
          c.fillRect(0, 0, w, h);
          c.fillStyle = accent;
          c.textBaseline = 'middle';
          c.textAlign = 'center';
          c.font = '600 59px "Space Grotesk","Segoe UI",sans-serif';
          c.fillText(source, w / 2, h / 2 + 3, w - 48);
        }),
      );
    }
    if (text === previousText) return;
    previousText = text;
    // Frequent score updates must not restart a long slate before later games appear.
    const progress = scroll ? start + offset : 0;
    measure.font = font;
    scroll = measure.measureText(text).width > visible - 56;
    line = scroll ? text + '      •      ' : text;
    cycle = scroll ? Math.max(1, measure.measureText(line).width) : visible;
    start = scroll ? progress % cycle : 0;
    offset = 0;
    const width = scroll ? 4096 : visible;
    texture = tex(width, height, paint, [visible / width, 1]);
    applyTexture(strip, texture);
  }
  function advance(dt) {
    if (!scroll) return;
    const c = texture.image;
    offset += 126 * dt;
    if (offset + visible >= c.width - 2) {
      start = (start + offset) % cycle;
      offset = 0;
      paint(c.getContext('2d'), c.width, c.height);
      texture.needsUpdate = true;
    }
    texture.offset.x = offset / c.width;
  }
  return { update, advance };
}

export async function buildRooms(renderer) {
  const real = await buildPenthouse(renderer).catch((e) => {
    console.warn('Skyline failed. Panels remain available.', e);
    return null;
  });
  const root = real?.group ?? new THREE.Group();

  let current = null;
  const tickers = real && {
    invest: scoreStrip(real.tickers.invest, '#ffcb8d', 'APEX PAPER SCAN', 'Market data unavailable'),
    sports: scoreStrip(real.tickers.sports, '#92e2c6', 'SPORTS · DATE UNKNOWN', 'Scores unavailable'),
  };
  const setTicker = (value) => tickers?.invest.update(value);
  const setSportsTicker = (value) => tickers?.sports.update(value);
  setSportsTicker();

  function setZone(id) {
    if (id === current || !Object.hasOwn(SPOTS, id)) return;
    current = id;
    real?.setWorkspace(id);
  }
  setZone('invest');
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // A moving strip behind enlarged screens leaves distracting fragments at
  // their edges. Restore it at the same scroll position on return to Room.
  let reading = false;
  function setReading(on) {
    reading = on;
    for (const ticker of Object.values(real?.tickers || {})) ticker.group.visible = !on;
  }
  function tick(dt) {
    if (root.visible && !reading && !reducedMotion) tickers?.[current]?.advance(dt);
  }
  return {
    root,
    setZone,
    setReading,
    tick,
    setTicker,
    setSportsTicker,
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
