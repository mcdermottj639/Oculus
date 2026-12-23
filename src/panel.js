// A flat panel in 3D space whose face is a 2D canvas.
// Drawing happens on the canvas; hit testing maps a ray hit's UV back to canvas pixels.
import * as THREE from 'three';
import { SAMPLE } from './samplemode.js';

// Dark glass: light text on a see-through dark face. `face` stays solid because it is also the ink on light fills.
export const C = {
  glass: 'rgba(9,14,28,0.93)',
  accent: '#3566d6',
  edge: 'rgba(150,190,255,0.35)',
  face: '#0b1222',
  face2: 'rgba(255,255,255,0.08)',
  line: 'rgba(170,195,240,0.24)',
  ink: '#eef3ff',
  soft: '#9fb0d2',
  white: 'rgba(255,255,255,0.06)',
  need: '#ffc46b',
  needBg: 'rgba(255,180,84,0.18)',
  blocked: '#ff8a80',
  blockedBg: 'rgba(255,110,100,0.18)',
  moving: '#5fe0a5',
  movingBg: 'rgba(80,220,160,0.18)',
  series: ['#6aa8ff', '#5fe0a5', '#ffc46b', '#c792ff', '#ff8a80', '#4fd6e8', '#f5a3d0', '#b8c86a'],
  lamp: '#ffb454',
  lampInk: '#3b2500',
  dockBg: '#1b2440',
  dockLine: '#2c3760',
  onDock: '#e8ecf6',
};

// Panel canvases are drawn at this multiple of their layout size (sharpness). 2 = twice the pixels each way.
export const PANEL_SS = 2;
// How long a new hover target must hold before its highlight is drawn.
export const HOVER_SETTLE_MS = 120;

const FONT = '"Inter","Segoe UI",system-ui,sans-serif';
const DISPLAY = '"Space Grotesk","Segoe UI",system-ui,sans-serif';

// Shared scratch canvas for Panel.patch; never uploaded as a texture of its own.
let scrap = null,
  scrapCtx = null;
const spot = new THREE.Vector2();

export class Panel {
  // id: stable key for saved layout. w/h: size in meters. px: canvas width in pixels.
  constructor({ id, w, h, px = 1024, draw, bg = C.glass, radius = 36, grab = true }) {
    this.id = id;
    this.w = w;
    this.h = h;
    this.draw = draw;
    this.bg = bg;
    this.radius = radius;
    this.grab = grab;
    // Draw in logical pixels (lw × lh) but back the canvas at SS× that, so text stays sharp up close and in the headset.
    this.lw = px;
    this.lh = Math.round((px * h) / w);
    // Only the timer refreshes every second. Its large numerals stay legible at
    // 1.5x while the recurring texture upload drops from 3.06 to 1.72 megapixels.
    this.ss = Math.min(id === 'session' ? 1.5 : PANEL_SS, 4096 / Math.max(this.lw, this.lh));
    this.canvas = document.createElement('canvas');
    // Allocate large backing stores only when this room is in use. Keeping
    // a CPU copy also lets the phone reader survive a WebGL context reset.
    this.canvas.width = this.canvas.height = 1;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.ctx.imageSmoothingQuality = 'high';
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = THREE.Texture.DEFAULT_ANISOTROPY;
    const mat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true,
      side: THREE.DoubleSide,
      // Flat and shallow curved displays have no overlapping front and back faces.
      forceSinglePass: true,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 1), mat);
    this.curve = 0;
    this.mesh.userData.panel = this;
    this.regions = [];
    this.hoverIds = [];
    this.hoverNext = null;
    this.hoverSince = 0;
    this.focused = false;
    mat.depthWrite = false; // glass: whatever is behind shows through softly
  }

  // Bend the screen around the viewer: span is the angle it covers (0 = flat). UVs stay put, so taps still land.
  setCurve(span) {
    if (Math.abs(span - this.curve) < 1e-4) return;
    this.curve = span;
    const g = new THREE.PlaneGeometry(this.w, this.h, span ? 48 : 1, 1);
    if (span) {
      const r = this.w / span,
        pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const a = pos.getX(i) / r;
        pos.setX(i, r * Math.sin(a));
        pos.setZ(i, r * (1 - Math.cos(a)));
      }
      g.computeVertexNormals();
    }
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
  }

  get W() {
    return this.lw;
  }
  get H() {
    return this.lh;
  }

  release() {
    if (this.canvas.width === 1) return;
    this.tex.dispose();
    this.canvas.width = this.canvas.height = 1;
    this.regions = [];
    this.hoverIds = [];
    this.hoverNext = null;
  }

  // upload false repaints the canvas only; patch() then sends just the part that changed.
  redraw(upload = true) {
    const { ctx } = this;
    if (this.canvas.width === 1) {
      this.canvas.width = Math.round(this.lw * this.ss);
      this.canvas.height = Math.round(this.lh * this.ss);
      ctx.imageSmoothingQuality = 'high';
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.ss, 0, 0, this.ss, 0, 0);
    this.regions = [];
    roundRect(ctx, 0, 0, this.W, this.H, this.radius);
    ctx.fillStyle = this.bg;
    ctx.fill();
    if (this.bg === C.glass) {
      // a soft sheen across the top and a lit edge, so it reads as a pane of glass
      const g = ctx.createLinearGradient(0, 0, 0, this.H * 0.5);
      g.addColorStop(0, 'rgba(160,200,255,0.10)');
      g.addColorStop(1, 'rgba(160,200,255,0)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = C.edge;
      ctx.lineWidth = 3;
      roundRect(ctx, 1.5, 1.5, this.W - 3, this.H - 3, this.radius);
      ctx.stroke();
    }
    if (this.grab) {
      // Grab bar along the top edge: hold here to move the panel.
      // Move handle along the top edge: point at it, hold the trigger (or pinch) and move your hand.
      if (!this.fixed) this.regions.push({ id: '__grab', x: 0, y: 0, w: this.W - 110, h: 72, action: 'grab' });
      const grabOn = this.isHovered('__grab');
      if (!this.fixed) {
        roundRect(ctx, this.W / 2 - 110, 16, 220, 18, 9);
        ctx.fillStyle = grabOn ? C.lamp : 'rgba(200,215,245,0.45)';
        ctx.fill();
        if (grabOn)
          text(ctx, 'Hold to move', this.W / 2, 66, { size: 22, weight: 600, color: C.lamp, align: 'center' });
      }
      // Focus button, top right: brings this screen up close, or sends it back.
      const fx = this.W - 96,
        fy = 16,
        fs = 64,
        on = this.isHovered('__focus');
      roundRect(ctx, fx, fy, fs, fs, 16);
      ctx.fillStyle = this.focused ? C.lamp : on ? C.line : C.face2;
      ctx.fill();
      ctx.strokeStyle = this.focused ? C.lampInk : C.ink;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      const k = this.focused ? 12 : 20,
        m = fs / 2;
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        const ax = fx + m + sx * k,
          ay = fy + m + sy * k,
          d = this.focused ? -9 : 9;
        ctx.beginPath();
        ctx.moveTo(ax - sx * d, ay);
        ctx.lineTo(ax, ay);
        ctx.lineTo(ax, ay - sy * d);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      this.regions.push({ id: '__focus', x: fx - 10, y: 0, w: fs + 30, h: fs + 30, action: 'focus' });
    }
    this.draw(ctx, this);
    if (SAMPLE && this.grab) pill(ctx, 'SAMPLE', 44, 48, C.lampInk, C.lamp, 26);
    if (upload) this.tex.needsUpdate = true;
  }

  // Repaint, then upload only the logical rectangle x, y, w, h into the texture
  // already on the GPU. A clock that changes once a second then costs a small
  // upload, not the whole screen. Returns false, having done nothing, when the
  // full texture is not on the GPU yet or a full upload is already due.
  patch(renderer, x, y, w, h) {
    const done = renderer.properties.get(this.tex);
    if (this.canvas.width === 1 || !done.__webglTexture || done.__version !== this.tex.version) return false;
    this.redraw(false);
    const x0 = Math.max(0, Math.floor(x * this.ss)),
      y0 = Math.max(0, Math.floor(y * this.ss)),
      pw = Math.min(this.canvas.width, Math.ceil((x + w) * this.ss)) - x0,
      ph = Math.min(this.canvas.height, Math.ceil((y + h) * this.ss)) - y0;
    if (pw <= 0 || ph <= 0) return true;
    if (!scrap) {
      scrap = new THREE.Texture(document.createElement('canvas'));
      scrapCtx = scrap.image.getContext('2d', { willReadFrequently: true });
    }
    scrap.image.width = pw;
    scrap.image.height = ph;
    scrapCtx.drawImage(this.canvas, x0, y0, pw, ph, 0, 0, pw, ph);
    // The texture is stored flipped, so its rows count up from the bottom of the canvas.
    spot.set(x0, this.canvas.height - y0 - ph);
    renderer.copyTextureToTexture(spot, scrap, this.tex);
    return true;
  }

  // Register a tappable area. Returns the rect for convenience.
  region(id, x, y, w, h, action) {
    const r = { id, x, y, w, h, action };
    this.regions.push(r);
    return r;
  }

  button(id, x, y, w, h, label, action, { main = false, size = 30, active = false } = {}) {
    const { ctx } = this;
    const hover = this.isHovered(id);
    roundRect(ctx, x, y, w, h, 18);
    ctx.fillStyle = active ? C.lamp : main ? C.accent : hover ? C.line : C.face2;
    ctx.fill();
    if (!main && !active) {
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    text(ctx, label, x + w / 2, y + h / 2 + size * 0.35, {
      size,
      weight: 600,
      color: active ? C.lampInk : main ? '#ffffff' : C.ink,
      align: 'center',
    });
    if (hover) {
      ctx.strokeStyle = C.lamp;
      ctx.lineWidth = 4;
      roundRect(ctx, x, y, w, h, 18);
      ctx.stroke();
    }
    return this.region(id, x, y, w, h, action);
  }

  // uv from a raycast hit → region under it (or null).
  hit(uv) {
    const x = uv.x * this.W,
      y = (1 - uv.y) * this.H;
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }

  isHovered(id) {
    return this.hoverIds.includes(id);
  }

  // A hand ray trembles across region edges. Commit a hover change only after the
  // same set has held for `settle` ms, and let the caller schedule the repaint so a
  // large texture is never drawn and uploaded on every flicker. Returns true on commit.
  setHover(ids = [], now = 0, settle = HOVER_SETTLE_MS) {
    const next = ids.length > 1 ? [...new Set(ids)].sort() : ids;
    const same = (a, b) => a.length === b.length && a.every((id, i) => b[i] === id);
    if (same(next, this.hoverIds)) {
      this.hoverNext = null;
      return false;
    }
    if (settle > 0) {
      if (!this.hoverNext || !same(next, this.hoverNext)) {
        this.hoverNext = next;
        this.hoverSince = now;
        return false;
      }
      if (now - this.hoverSince < settle) return false;
    }
    this.hoverIds = next;
    this.hoverNext = null;
    return true;
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function text(
  ctx,
  s,
  x,
  y,
  { size = 30, weight = 400, color = C.ink, align = 'left', display = false, max } = {},
) {
  ctx.font = `${weight} ${size}px ${display ? DISPLAY : FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (max) s = fit(ctx, s, max);
  ctx.fillText(s, x, y);
}

// Word-wrap into lines no wider than maxW. Returns the y after the last line.
export function wrap(
  ctx,
  s,
  x,
  y,
  maxW,
  { size = 30, weight = 400, color = C.ink, lineH = 1.35, align = 'left', display = false } = {},
) {
  ctx.font = `${weight} ${size}px ${display ? DISPLAY : FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  const words = s.split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) {
      ctx.fillText(line, x, y);
      y += size * lineH;
      line = w;
    } else line = t;
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += size * lineH;
  }
  return y;
}

function fit(ctx, s, max) {
  if (ctx.measureText(s).width <= max) return s;
  while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1);
  return s + '…';
}

export function pill(ctx, label, x, y, fg, bg, size = 24) {
  ctx.font = `600 ${size}px ${FONT}`;
  const w = ctx.measureText(label).width + size;
  roundRect(ctx, x, y - size, w, size * 1.4, size * 0.7);
  ctx.fillStyle = bg;
  ctx.fill();
  text(ctx, label, x + size / 2, y, { size, weight: 600, color: fg });
  return w;
}

export function rule(ctx, x, y, w) {
  ctx.fillStyle = C.line;
  ctx.fillRect(x, y, w, 2);
}
