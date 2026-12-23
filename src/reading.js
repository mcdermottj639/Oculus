// The reading view: any panel as an ordinary page, for screens too small for the picture.
//
// Panels are drawn for a wall two metres away. Squeezed onto a phone their text shrinks to
// 8-10 px, and enlarging the picture pushes half of it off the side. Here the panel's own
// draw code runs against a recorder, and the same words, buttons and charts are laid out
// again as page elements: one column, text of 14 px or more, nothing wider than the screen.
// New panel work shows up here by itself. There is no second layout to maintain.
export const MIN_TEXT = 14;
const BODY_TEXT = 15.5,
  MAX_TEXT = 34;

const width = (b) => b.x1 - b.x0,
  height = (b) => b.y1 - b.y0,
  area = (b) => width(b) * height(b);
const middle = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
const holds = (b, x, y) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
const near = (a, b, dx, dy) =>
  Math.abs(a.x0 - b.x0) <= dx && Math.abs(a.x1 - b.x1) <= dx && Math.abs(a.y0 - b.y0) <= dy && Math.abs(a.y1 - b.y1) <= dy;
function around(boxes) {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

// ---------- 1. record what the panel draws ----------
function pathBox(path, extra) {
  const points = [];
  for (const [name, ...a] of path) {
    if (name === 'arc') points.push([a[0] - a[2], a[1] - a[2]], [a[0] + a[2], a[1] + a[2]]);
    else if (name === 'rect' || name === 'roundRect') points.push([a[0], a[1]], [a[0] + a[2], a[1] + a[3]]);
    else for (let i = 0; i + 1 < a.length; i += 2) points.push([a[i], a[i + 1]]);
  }
  if (!points.length || !points.flat().every(Number.isFinite)) return null;
  return {
    x0: Math.min(...points.map((p) => p[0])) - extra,
    y0: Math.min(...points.map((p) => p[1])) - extra,
    x1: Math.max(...points.map((p) => p[0])) + extra,
    y1: Math.max(...points.map((p) => p[1])) + extra,
  };
}
// widthOf(words, font) measures text in the panel's own units.
export function record(panel, widthOf) {
  const marks = [],
    taps = [],
    breaks = [],
    keeps = [],
    kept = [];
  let path = [];
  let style = {
    font: '10px sans-serif',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    dash: [],
  };
  const shape = (kind) => {
    const box = pathBox(path, kind === 'stroke' ? style.lineWidth / 2 : 0);
    if (box) marks.push({ kind, path: [...path], style, box, color: kind === 'stroke' ? style.strokeStyle : style.fillStyle });
  };
  const ctx = {
    // Every word reports no width, so the panel neither trims nor wraps it. The page wraps.
    measureText: () => ({ width: 0 }),
    createLinearGradient: (...line) => {
      const stops = [];
      return { line, stops, addColorStop: (at, color) => stops.push([at, color]) };
    },
    save: () => kept.push(style),
    restore: () => (style = kept.pop() || style),
    setLineDash: (dash) => (style = { ...style, dash }),
    beginPath: () => (path = []),
    fill: () => shape('fill'),
    stroke: () => shape('stroke'),
    fillRect(...rect) {
      const before = path;
      path = [['rect', ...rect]];
      shape('fill');
      path = before;
    },
    fillText(value, x, y) {
      const words = String(value).trim();
      if (!words || !Number.isFinite(x + y)) return;
      const size = parseFloat(/([\d.]+)px/.exec(style.font)?.[1]) || 10,
        wide = widthOf(words, style.font),
        align = { right: 'right', end: 'right', center: 'center' }[style.textAlign] || 'left',
        x0 = align === 'left' ? x : align === 'right' ? x - wide : x - wide / 2,
        y0 = style.textBaseline === 'middle' ? y - size * 0.5 : y - size * 0.76;
      marks.push({
        kind: 'text',
        words,
        size,
        align,
        x,
        y,
        style,
        weight: parseInt(style.font, 10) >= 600 ? 600 : 500,
        color: style.fillStyle,
        box: { x0, y0, x1: x0 + wide, y1: y0 + size * 0.98 },
      });
    },
  };
  for (const name of ['moveTo', 'lineTo', 'arcTo', 'arc', 'roundRect', 'closePath'])
    ctx[name] = (...args) => {
      path.push([name, ...args]);
    };
  for (const name of Object.keys(style))
    if (name !== 'dash')
      Object.defineProperty(ctx, name, {
        get: () => style[name],
        set: (value) => {
          style = { ...style, [name]: value };
        },
      });
  const stand = Object.create(panel, {
    ctx: { value: ctx },
    isHovered: { value: () => false },
    regions: { value: [] },
    region: {
      value: (id, x, y, w, h, action) => {
        taps.push({ id, action, box: { x0: x, y0: y, x1: x + w, y1: y + h } });
      },
    },
    // Two optional hints from a panel's draw code. Everywhere else they do nothing.
    // p.breakAt?.(x, y): where a row (the one at height y, or every row) breaks when it is too long.
    breakAt: { value: (x, y) => breaks.push([x, y]) },
    // p.keep?.(kind, x, y, w, h, title): what is drawn in this box stays together, as a
    // 'figure' (one picture), a 'column' (one block) or a 'lane' (a named value over its bar).
    // 'omit' leaves out lines that mean nothing away from their place on the wall.
    keep: { value: (kind, x, y, w, h, title) => keeps.push({ kind, title, box: { x0: x, y0: y, x1: x + w, y1: y + h } }) },
  });
  panel.draw(ctx, stand);
  return { marks, taps, breaks, keeps, box: { x0: 0, y0: 0, x1: panel.W, y1: panel.H } };
}

// ---------- 2. work out what belongs together ----------
const isBox = (m) => m.kind === 'fill' && /^(rect|roundRect|moveTo,(lineTo,)?arcTo(,arcTo)+(,closePath)?)$/.test(m.path.map((p) => p[0]).join());
const anchor = (m) => {
  const [x, y] = middle(m.box);
  if (m.kind !== 'text') return [x, y];
  return [m.align === 'left' ? m.box.x0 + 2 : m.align === 'right' ? m.box.x1 - 2 : m.x, y];
};

// Split along one axis wherever nothing crosses. slack forgives a slight overlap.
function cut(items, lo, hi, slack) {
  const groups = [];
  let end = -Infinity,
    gap = -Infinity;
  for (const item of [...items].sort((a, b) => a.box[lo] - b.box[lo])) {
    if (item.box[lo] >= end - slack) {
      if (groups.length) gap = Math.max(gap, item.box[lo] - end);
      groups.push([item]);
    } else groups.at(-1).push(item);
    end = Math.max(end, item.box[hi]);
  }
  return { groups, gap };
}
const isHolder = (n) => n.kind === 'tap' || n.kind === 'card' || n.kind === 'lane';
const isFigure = (n) => n.kind === 'picture' && height(n.box) >= 90;
const sameWidth = (kids) => Math.max(...kids.map((k) => width(k.box))) <= Math.min(...kids.map((k) => width(k.box))) * 1.2;
const isRich = (n) => n?.kind === 'tiles' && n.kids.some((t) => t.body?.kids);
// edge is where the space for these items ends, so the last cell of every row in a list is alike.
function arrange(items, edge) {
  if (items.length === 1) return items[0];
  const box = around(items.map((i) => i.box)),
    down = cut(items, 'y0', 'y1', 8),
    across = cut(items, 'x0', 'x1', 20);
  // Clear space between rows wins, so tiles read left to right. Otherwise these are columns.
  if (down.groups.length > 1 && (down.gap >= 6 || across.groups.length < 2)) {
    const kids = [];
    for (const k of down.groups.map((g) => arrange(g, edge))) {
      const above = kids.at(-1);
      // Rows of equal tiles are one grid, so the tiles can regroup on a narrow screen.
      // Rows of plain buttons are separate choices and stay apart.
      if (isRich(k) && isRich(above) && above.across === k.across && sameWidth([...above.kids, ...k.kids])) {
        above.kids.push(...k.kids);
        above.box = around([above.box, k.box]);
      } else kids.push(k);
    }
    return kids.length > 1 ? { kind: 'stack', box, kids } : kids[0];
  }
  if (across.groups.length > 1) {
    // A ring or chart beside a grid: keep the grid together.
    const groups = across.groups,
      figure = groups.length > 2 && groups[0].length === 1 && isFigure(groups[0][0]);
    const parts = figure ? [groups[0], groups.slice(1).flat()] : groups,
      starts = parts.map((g) => Math.min(...g.map((i) => i.box.x0)));
    const kids = parts.map((g, i) => arrange(g, starts[i + 1] ?? edge));
    if (kids.every(isHolder) && sameWidth(kids)) return { kind: 'tiles', box, kids, across: kids.length };
    return { kind: 'row', box, edge, kids };
  }
  return {
    kind: 'line',
    box,
    kids: [...items].sort((a, b) => (Math.abs(a.box.y1 - b.box.y1) > 14 ? a.box.y1 - b.box.y1 : a.box.x0 - b.box.x0)),
  };
}

export function plan({ marks, taps, breaks = [], keeps = [], box }) {
  const used = new Set(),
    root = { kind: 'page', box, items: [] };
  for (const k of keeps.filter((k) => k.kind === 'omit'))
    for (const m of marks) if (m.kind !== 'text' && holds(k.box, ...anchor(m))) used.add(m);
  // Charts the panel asked to keep whole: everything drawn there is one picture.
  const figures = keeps
    .filter((k) => k.kind === 'figure')
    .map(({ box }) => {
      const inside = marks.filter((m) => !used.has(m) && holds(box, ...anchor(m)));
      for (const m of inside) used.add(m);
      return { kind: 'picture', box, marks: inside, spots: taps.filter((t) => holds(box, ...middle(t.box))), full: true };
    })
    .filter((f) => f.marks.length);
  const spots = new Set(figures.flatMap((f) => f.spots)),
    texts = marks.filter((m) => m.kind === 'text' && !used.has(m)),
    shapes = marks.filter((m) => m.kind !== 'text' && !used.has(m));
  const holders = keeps
    .filter((k) => k.kind === 'column' || k.kind === 'lane')
    .map((k) => {
      const lane = { ...k, items: [] };
      // The bar behind a lane's value: a box that starts at its left edge and is as tall.
      const bar =
        k.kind === 'lane' &&
        shapes.find((m) => isBox(m) && near({ ...m.box, x1: k.box.x1 }, k.box, 4, 4) && width(m.box) <= width(k.box) + 4);
      if (bar) {
        used.add(bar);
        lane.bar = [bar.color, Math.min(1, width(bar.box) / width(k.box))];
      }
      return lane;
    });
  for (const tap of taps) {
    if (spots.has(tap)) continue;
    const like = shapes.filter((m) => !used.has(m) && near(m.box, tap.box, 16, 8));
    const words = texts.some((t) => holds(tap.box, ...anchor(t)));
    if (!words && !like.length) continue; // a bare hot spot on a chart
    for (const m of like) used.add(m);
    holders.push({
      kind: 'tap',
      id: tap.id,
      action: tap.action,
      box: tap.box,
      fill: like.findLast((m) => m.kind === 'fill')?.color,
      edge: like.findLast((m) => m.kind === 'stroke')?.color,
      items: [],
    });
  }
  for (const m of shapes) {
    if (used.has(m) || !isBox(m) || width(m.box) < 80 || height(m.box) < 44) continue;
    if (!texts.some((t) => holds(m.box, ...anchor(t)))) continue;
    used.add(m);
    const edge = shapes.find((s) => s.kind === 'stroke' && !used.has(s) && near(s.box, m.box, 4, 4));
    if (edge) used.add(edge);
    holders.push({ kind: 'card', box: m.box, fill: m.color, edge: edge?.color, items: [] });
  }
  holders.sort((a, b) => area(a.box) - area(b.box));
  const homeOf = (x, y, self) => holders.find((h) => h !== self && (!self || area(h.box) > area(self.box)) && holds(h.box, x, y)) || root;
  for (const h of holders) homeOf(...middle(h.box), h).items.push(h);
  for (const f of figures) homeOf(...middle(f.box)).items.push(f);

  // Lines of a chart, a ring or a bar are one picture each. Rules and edge stripes are not.
  const pictures = new Map([[root, []], ...holders.map((h) => [h, []])]);
  for (const m of shapes) {
    if (used.has(m)) continue;
    const w = width(m.box),
      h = height(m.box),
      host = homeOf(...anchor(m), { box: { x0: 0, y0: 0, x1: w * 0.94, y1: h * 0.94 } }); // at least as big as the shape
    if (isHolder(host) && w <= 11 && h >= 40 && (m.box.x0 - host.box.x0 < 14 || host.box.x1 - m.box.x1 < 14)) {
      host[m.box.x0 - host.box.x0 < 14 ? 'left' : 'right'] = m.color;
      continue;
    }
    if (isHolder(host) && h <= 8 && w >= width(host.box) * 0.9 && m.box.y0 - host.box.y0 < 8) {
      host.top = m.color;
      continue;
    }
    if ((w <= 5 && h >= 60) || (h <= 4 && w >= width(host.box) * 0.85)) {
      m.rule = true;
    }
    pictures.get(host).push(m);
  }
  for (const [host, list] of pictures) {
    const clusters = [];
    for (const m of list) {
      const touching = clusters.filter((c) =>
        c.some((o) => m.box.x0 <= o.box.x1 + 8 && o.box.x0 <= m.box.x1 + 8 && m.box.y0 <= o.box.y1 + 8 && o.box.y0 <= m.box.y1 + 8),
      );
      for (const c of touching) clusters.splice(clusters.indexOf(c), 1);
      clusters.push([...touching.flat(), m]);
    }
    for (const c of clusters) {
      if (c.every((m) => m.rule)) continue;
      const seen = around(c.map((m) => m.box));
      // Too thin to be a picture, or the leader lines from a kept chart to its labels.
      if (width(seen) < 6 || (figures.length && width(seen) < 64 && c.some((m) => m.kind === 'stroke'))) continue;
      host.items.push({
        kind: 'picture',
        box: seen,
        marks: marks.filter((m) => c.includes(m)),
        spots: taps.filter((t) => !spots.has(t) && !holders.some((h) => h.id === t.id) && holds(seen, ...middle(t.box))),
      });
    }
  }
  for (const t of texts) {
    const at = anchor(t),
      host = homeOf(...at);
    const picture = host.items.find(
      (i) => i.kind === 'picture' && !figures.includes(i) && height(i.box) >= 90 && holds(i.box, ...at) && holds(i.box, t.x, at[1]),
    );
    if (picture) {
      picture.marks.push(t);
      picture.box = around([picture.box, { ...t.box, x0: Math.max(t.box.x0, host.box.x0), x1: Math.min(t.box.x1, host.box.x1) }]);
    } else host.items.push({ ...t, box: { ...t.box } });
  }
  // A long text reports its full width. Stop it at its neighbor, as the panel's own layout does.
  for (const host of [root, ...holders]) {
    for (const t of host.items.filter((i) => i.kind === 'text')) {
      t.box.x0 = Math.max(t.box.x0, host.box.x0);
      t.box.x1 = Math.min(t.box.x1, host.box.x1);
      for (const o of host.items) {
        if (o === t || Math.min(t.box.y1, o.box.y1) - Math.max(t.box.y0, o.box.y0) < 4) continue;
        const start = o.kind === 'text' && o.align !== 'left' ? null : o.box.x0;
        if (t.align === 'left' && start !== null && start > t.x + 8) t.box.x1 = Math.min(t.box.x1, start - 6);
        if (t.align === 'right' && o.box.x1 < t.x - 8 && !(o.kind === 'text' && o.align === 'left' && o.box.x1 > t.box.x0))
          t.box.x0 = Math.max(t.box.x0, o.box.x1 + 6);
        // Left text meets right text: give each what it needs, the left one first.
        if (t.align === 'left' && o.kind === 'text' && o.align === 'right' && o.x > t.x && t.box.x1 > o.box.x0 - 6)
          t.box.x1 = Math.max(t.x + 20, o.box.x0 - 6);
      }
    }
  }
  const settle = (h) => {
    for (const i of h.items) {
      if (i.items) settle(i);
      if (i.kind === 'picture') i.full ??= width(i.box) >= width(h.box) * 0.6;
    }
    // A colored dot just before some words is their bullet.
    for (const d of h.items.filter((i) => i.kind === 'picture' && width(i.box) <= 40 && height(i.box) <= 40 && i.marks.every((m) => m.kind === 'fill'))) {
      const words = h.items.find(
        (t) => t.kind === 'text' && Math.abs(middle(t.box)[1] - middle(d.box)[1]) < 16 && t.box.x0 >= d.box.x1 && t.box.x0 - d.box.x1 < 34,
      );
      if (!words) continue;
      words.dot = d.marks.at(-1).color;
      words.box.x0 = d.box.x0;
      h.items.splice(h.items.indexOf(d), 1);
    }
    // The arrow that says "opens" belongs to the button's edge, not to its text.
    const arrow = h.kind === 'tap' && h.items.length > 1 && h.items.find((i) => i.words === '›');
    if (arrow) {
      h.items.splice(h.items.indexOf(arrow), 1);
      h.more = arrow.color;
    }
    h.body = h.items.length ? arrange(h.items, h.box.x1) : null;
    // A narrow column of small cards beside a chart: on a phone they can sit two by two.
    if (h.kind === 'column' && h.body?.kind === 'stack') {
      const { kids } = h.body,
        from = kids.findLastIndex((k) => !isHolder(k)) + 1,
        cards = kids.slice(from);
      if (cards.length > 1 && sameWidth(cards))
        h.body.kids = [...kids.slice(0, from), { kind: 'tiles', box: around(cards.map((k) => k.box)), kids: cards, across: 2 }];
    }
    return h;
  };
  settle(root);
  // Text sizes keep their order, from 14 px up, with ordinary text near 15 px.
  const sizes = marks.filter((m) => m.kind === 'text').map((t) => t.size).sort((a, b) => a - b),
    scale = BODY_TEXT / (sizes[Math.floor(sizes.length / 2)] || BODY_TEXT);
  return { page: root, scale, breaks };
}
export const textPx = (size, scale) => Math.min(MAX_TEXT, Math.max(MIN_TEXT, Math.round(size * scale * 2) / 2));

// ---------- 3. put it on the page ----------
// These match the .sheet rules in index.html.
const PAD = 11,
  SLIM_PAD = 7, // a button that is only a word or two
  LANE_PAD = 9,
  GAP = 12, // between the cells of a row
  TIGHT = 6, // the least a full row may close up to
  TILE_GAP = 8;
let ruler = null;
function widthOf(words, font) {
  ruler ??= document.createElement('canvas').getContext('2d');
  ruler.font = font;
  return ruler.measureText(words).width;
}
const css = (paint) =>
  typeof paint === 'string'
    ? paint
    : `linear-gradient(${Math.abs(paint.line[2] - paint.line[0]) > Math.abs(paint.line[3] - paint.line[1]) ? 90 : 180}deg, ${[...paint.stops]
        .sort((a, b) => a[0] - b[0])
        .map(([at, color]) => color + ' ' + at * 100 + '%')
        .join(', ')})`;

// Replay a chart, ring or bar into its own small canvas. Its words never go under 14 px.
function draw(canvas, { box, marks }, cssWidth) {
  const s = cssWidth / width(box),
    dense = Math.min(3, globalThis.devicePixelRatio || 1) * s;
  canvas.width = Math.ceil(width(box) * dense);
  canvas.height = Math.ceil(height(box) * dense);
  const c = canvas.getContext('2d');
  c.setTransform(dense, 0, 0, dense, -box.x0 * dense, -box.y0 * dense);
  const real = (paint) => {
    if (typeof paint === 'string') return paint;
    const g = c.createLinearGradient(...paint.line);
    for (const stop of paint.stops) g.addColorStop(...stop);
    return g;
  };
  for (const m of marks) {
    const { dash, fillStyle, strokeStyle, ...rest } = m.style;
    Object.assign(c, rest, { fillStyle: real(fillStyle), strokeStyle: real(strokeStyle) });
    c.setLineDash(dash);
    if (m.kind === 'text') {
      c.font = c.font.replace(/[\d.]+px/, Math.max(m.size, MIN_TEXT / s) + 'px');
      c.fillText(m.words, m.x, m.y);
      continue;
    }
    c.beginPath();
    for (const [name, ...args] of m.path) c[name](...args);
    if (m.kind === 'fill') c.fill();
    else c.stroke();
  }
}

const isBar = (n) => n.kind === 'picture' && height(n.box) <= 50 && n.marks.every((m) => m.kind !== 'text');

function build({ page, scale, breaks }, room, zoom, tap) {
  const px = (size) => textPx(size, scale) * zoom;
  const el = (name, kind) => Object.assign(document.createElement(name), { className: 'r-' + kind });
  const pictureWidth = (n, avail) => {
    const small = Math.min(Infinity, ...n.marks.filter((m) => m.kind === 'text').map((m) => m.size));
    const natural = width(n.box) * Math.max(scale * zoom, small === Infinity ? 0 : MIN_TEXT / small);
    return Math.min(avail, width(n.box) >= 600 ? Infinity : natural);
  };
  const isSlim = (n) => n.kind === 'tap' && n.body?.kind === 'text' && !n.more;
  const inside = (n, avail) => {
    if (n.kind === 'column') return avail;
    const pad = n.kind === 'lane' ? LANE_PAD : isSlim(n) ? SLIM_PAD : PAD;
    return avail - 2 * pad - 2 - (n.more ? 16 : 0) - (n.left ? 3 : 0) - (n.right ? 3 : 0);
  };
  // How wide a piece would like to be. Rows use this to decide where to wrap.
  const family = getComputedStyle(document.body).fontFamily;
  const wish = (n, avail) => {
    if (!n || n.kind === 'gap') return 0;
    if (n.kind === 'text') {
      const at = px(n.size);
      return Math.min(avail, Math.ceil(widthOf(n.words, `${n.weight} ${at}px ${family}`)) + 2 + (n.dot ? 17 : 0));
    }
    if (n.kind === 'picture') return pictureWidth(n, avail) * (isBar(n) ? 0.5 : 1); // a bar can shrink
    if (n.items) return Math.min(avail, Math.max(n.kind === 'tap' ? 44 : 0, wish(n.body, inside(n, avail)) + avail - inside(n, avail)));
    if (n.kind === 'stack') {
      lineUp(n.kids, avail);
      return Math.max(...n.kids.map((k) => wish(k, avail)));
    }
    if (n.kind === 'tiles')
      return Math.min(avail, (Math.max(...n.kids.map((k) => wish(k, avail))) + TILE_GAP) * n.across - TILE_GAP);
    return Math.min(avail, lengthOf(n.cells ?? cellsOf(n, avail)));
  };
  // A row's cells as [room it needs, share of what is left over].
  const cellsOf = (n, avail) =>
    n.kids.map((k, i) => [Math.ceil(wish(k, avail)), Math.max(1, Math.round(((n.kids[i + 1]?.box.x0 ?? n.edge) - k.box.x0) / 20))]);
  const lengthOf = (cells, gap = GAP) => cells.reduce((sum, [w]) => sum + w + gap, -gap);
  const fits = (cells, avail) => lengthOf(cells, TIGHT) <= avail;
  const gapOf = (cells, avail) =>
    fits(cells, avail) ? Math.min(GAP, Math.floor((avail - lengthOf(cells, 0)) / Math.max(1, cells.length - 1))) : GAP;
  // A list lines its columns up, and the headings above it stand over them.
  const rowIn = (n) => (n.kind === 'row' ? n : n.items && n.body?.kind === 'row' ? n.body : null);
  // Two cells at the two ends of a line need no lining up.
  const buttonsIn = (n) => {
    const kids = rowIn(n)?.kids;
    if (!kids || (!n.items && kids.length === 2 && kids[1].align === 'right')) return '';
    return kids.map((k) => k.kind === 'tap').join();
  };
  // The heading or column that each cell stands nearest to.
  const nearest = (cells, columns) =>
    cells.map((k) => {
      const far = columns.map((c) => Math.abs(middle(c.box)[0] - middle(k.box)[0]));
      return far.indexOf(Math.min(...far));
    });
  // A row that lacks a cell its neighbors have gets an empty one, so the others stay in line.
  const fillGaps = (rows) => {
    const most = rows.reduce((a, b) => (b.kids.length > a.kids.length ? b : a));
    for (const r of rows) {
      const at = nearest(r.kids, most.kids);
      if (r.kids.length < most.kids.length && at.every((c, i) => !i || c > at[i - 1]))
        r.kids = most.kids.map((c, i) => r.kids[at.indexOf(i)] ?? { kind: 'gap', box: c.box });
    }
  };
  const lineUp = (kids, avail) => {
    for (let i = 0; i < kids.length; i++) {
      const from = i;
      while (kids[i].items && rowIn(kids[i]) && kids[i + 1]?.items && rowIn(kids[i + 1]) && sameWidth(kids.slice(i, i + 2))) i++;
      const rows = kids.slice(from, i + 1).map(rowIn);
      if (rows.length > 1 && rows.every((r) => r.kids.every((k) => k.kind !== 'tap'))) fillGaps(rows);
    }
    for (let i = 0; i < kids.length; ) {
      const pattern = buttonsIn(kids[i]);
      let end = i + 1;
      while (pattern && end < kids.length && buttonsIn(kids[end]) === pattern && !kids[end].items === !kids[i].items) end++;
      if (pattern && (end - i > 1 || kids[i].items)) {
        const rows = kids.slice(i, end).map(rowIn),
          room = kids[i].items ? inside(kids[i], avail) : avail,
          all = rows.map((r) => cellsOf(r, room)),
          cells = all[0].map((_, c) => [0, 1].map((v) => Math.max(...all.map((a) => a[c][v]))));
        for (const r of rows) r.cells = cells;
        const head = kids[i].items && kids[i - 1];
        if (head?.kind === 'row' && head.kids.every((k) => k.kind === 'text')) {
          const over = head.kids.map(() => []);
          nearest(rows[0].kids, head.kids).forEach((h, c) => over[h].push(cells[c]));
          // A heading longer than its column makes the column wider.
          const short = head.kids.map((k, h) => Math.max(0, wish(k, avail) - lengthOf(over[h], TIGHT)));
          if (over.every((o) => o.length) && lengthOf(cells, TIGHT) + short.reduce((a, b) => a + b) <= room) {
            over.forEach((o, h) => (o.at(-1)[0] += short[h]));
            head.gap = gapOf(cells, room);
            head.cells = over.map((o) => [lengthOf(o, head.gap), o.reduce((sum, [, g]) => sum + g, 0)]);
            head.inset = (avail - room) / 2;
          }
        }
      }
      i = end;
    }
  };
  // Rows that make sense in another order when they are too long for one line.
  const arrowIn = (n) => (n.body?.kind === 'text' ? n.body.words : '');
  const fold = ({ box, edge, kids }) => {
    const part = (kind, kids) => ({ kind, box: around(kids.map((k) => k.box)), edge, kids, across: kids.length });
    const stack = (...kids) => ({ kind: 'stack', box, kids });
    const [first, last] = [kids[0], kids.at(-1)];
    // Two teams with the game's status between them: teams side by side, status below.
    if (kids.length === 3 && isHolder(first) && isHolder(last) && !isHolder(kids[1]) && height(first.box) > 90 && sameWidth([first, last]))
      return stack(part('tiles', [first, last]), kids[1]);
    // Choices between two arrows: the arrows go below.
    if (kids.length > 3 && arrowIn(first) === '‹' && arrowIn(last) === '›')
      return stack(part('tiles', kids.slice(1, -1)), part('tiles', [first, last]));
    // A date or a count among many buttons: it goes above them.
    const words = kids.findIndex((k) => k.kind === 'text');
    if (kids.length > 4 && words > 0 && kids.every((k, i) => (i === words ? k !== last : k.kind === 'tap')))
      return stack(kids[words], part('row', kids.toSpliced(words, 1)));
    return null;
  };
  function show(n, avail) {
    if (n.kind === 'gap') return el('span', 'words');
    if (n.kind === 'text') {
      const t = el('span', 'words');
      t.textContent = n.words;
      Object.assign(t.style, { color: css(n.color), fontSize: px(n.size) + 'px', fontWeight: n.weight, textAlign: n.align });
      if (n.dot) {
        t.classList.add('r-dot');
        t.style.setProperty('--dot', css(n.dot));
      }
      return t;
    }
    if (n.kind === 'picture') {
      const c = el('canvas', 'picture'),
        bar = isBar(n),
        wide = bar && n.full ? avail : pictureWidth(n, avail);
      c.style.width = bar ? '100%' : wide + 'px';
      if (bar) {
        c.style.maxWidth = n.full ? '' : wide + 'px';
        c.style.height = Math.max(4, height(n.box) * Math.max(scale * zoom, wide / width(n.box) / 2)) + 'px';
      }
      draw(c, n, wide);
      const words = n.marks.filter((m) => m.kind === 'text').map((m) => m.words);
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', words.join(' ') || 'Chart');
      if (n.spots.length && n.spots.length <= 6) {
        // A few places to tap become real buttons over the chart.
        const frame = el('span', 'figure');
        frame.append(c);
        for (const s of n.spots) {
          const b = el('button', 'spot'),
            on = (v, of) => (100 * v) / of + '%';
          b.type = 'button';
          b.dataset.id = s.id;
          b.onclick = () => tap(s.id);
          b.setAttribute(
            'aria-label',
            n.marks.filter((m) => m.kind === 'text' && holds(s.box, ...anchor(m))).map((m) => m.words).join(' ') || 'Details',
          );
          Object.assign(b.style, {
            left: on(s.box.x0 - n.box.x0, width(n.box)),
            top: on(s.box.y0 - n.box.y0, height(n.box)),
            width: on(width(s.box), width(n.box)),
            height: on(height(s.box), height(n.box)),
          });
          frame.append(b);
        }
        return frame;
      }
      if (n.spots.length)
        c.onclick = (e) => {
          const r = c.getBoundingClientRect(),
            x = n.box.x0 + ((e.clientX - r.left) / r.width) * width(n.box),
            y = n.box.y0 + ((e.clientY - r.top) / r.height) * height(n.box);
          const spot = n.spots.findLast((s) => holds(s.box, x, y));
          if (spot) tap(spot.id);
        };
      return c;
    }
    if (n.items) {
      const h = el(n.kind === 'tap' ? 'button' : 'span', n.kind);
      if (n.kind === 'tap') {
        h.type = 'button';
        h.dataset.id = n.id;
        h.onclick = () => tap(n.id);
      }
      if (isSlim(n)) h.classList.add('r-slim');
      if (n.fill) h.style.background = css(n.fill);
      if (n.edge) h.style.borderColor = css(n.edge);
      for (const side of ['left', 'right', 'top'])
        if (n[side]) h.style['border' + side[0].toUpperCase() + side.slice(1)] = '4px solid ' + css(n[side]);
      if (n.more) {
        h.classList.add('r-more');
        h.style.setProperty('--more', css(n.more));
      }
      if (n.bar) h.style.background = `linear-gradient(90deg, ${css(n.bar[0])} ${n.bar[1] * 100}%, #ffffff0b ${n.bar[1] * 100}%)`;
      if (n.title) {
        const name = el('span', 'words');
        name.textContent = n.title;
        name.style.fontSize = MIN_TEXT * zoom + 'px';
        h.append(name);
      }
      if (n.body) h.append(show(n.body, inside(n, avail)));
      return h;
    }
    const box = el('span', n.kind);
    if (n.kind === 'stack') {
      lineUp(n.kids, avail);
      n.kids.forEach((k, i) => {
        const child = show(k, avail);
        if (i) {
          const plain = k.kind === 'text' && n.kids[i - 1].kind === 'text';
          child.style.marginTop = Math.round(Math.min(plain ? 8 : 14, Math.max(plain ? 2 : 8, (k.box.y0 - n.kids[i - 1].box.y1) * scale))) + 'px';
        }
        box.append(child);
      });
    } else if (n.kind === 'tiles') {
      const most = Math.max(...n.kids.map((k) => wish(k, avail)));
      let count = Math.max(1, Math.min(n.across, Math.floor((avail + TILE_GAP) / (most + TILE_GAP))));
      if (count > 2 && n.kids.length % count === 1) count--; // no tile left alone on the last line
      for (const k of n.kids) {
        const child = show(k, (avail + TILE_GAP) / count - TILE_GAP);
        child.style.flex = `1 1 calc(${100 / count}% - ${(TILE_GAP * (count - 1)) / count + 0.1}px)`;
        box.append(child);
      }
    } else if (n.kind === 'row') {
      const cells = n.cells ?? cellsOf(n, avail),
        long = !fits(cells, avail),
        gap = n.gap ?? gapOf(cells, avail),
        other = long && fold(n);
      if (other) return show(other, avail);
      if (gap < GAP) box.style.columnGap = gap + 'px';
      if (n.inset) box.style.paddingInline = n.inset + 'px';
      // Too long for one line: break where the panel asked, if it did.
      const asked = (i) =>
        breaks.some(([x, y = n.box.y0]) => x > n.kids[i - 1].box.x0 && x <= n.kids[i].box.x0 + 4 && y >= n.box.y0 && y <= n.box.y1);
      // Otherwise lines fill up, except that one button is never left alone on the last one.
      const lines = [[]];
      let used = -gap;
      cells.forEach(([w], i) => {
        if (i && long && (used + gap + w > avail || asked(i))) {
          lines.push([]);
          used = -gap;
        }
        lines.at(-1).push(i);
        used += gap + w;
      });
      const [above, last] = lines.slice(-2),
        lonely = last?.length === 1 && above.length > 2 && [...above.slice(-2), ...last].every((i) => n.kids[i].kind === 'tap');
      const starts = new Set(lines.slice(1).map((l) => l[0] - (lonely && l === last ? 1 : 0)));
      n.kids.forEach((k, i) => {
        if (starts.has(i)) box.append(el('span', 'break'));
        const child = show(k, avail),
          cell = child.tagName === 'CANVAS' ? el('span', 'cell') : child;
        if (cell !== child) cell.append(child);
        cell.style.flex = `${cells[i][1]} 1 ${cells[i][0]}px`;
        box.append(cell);
      });
    } else for (const k of n.kids) box.append(show(k, avail), ' ');
    return box;
  }
  return page.body ? show(page.body, room) : el('span', 'stack');
}

// One reading view per panel. show() lays the panel out again only when something changed.
// onLeave runs after a tap that opened a different view, so the page can go back to its top.
export function readingView(panel, onLeave = () => {}) {
  const root = document.createElement('div');
  root.className = 'sheet';
  let last = '',
    actions = new Map();
  const tap = (id) => {
    actions.get(id)?.();
    if (!actions.has(id)) onLeave();
  };
  return {
    root,
    show(room, zoom = 1) {
      const drawn = record(panel, widthOf);
      actions = new Map(drawn.taps.map((t) => [t.id, t.action]));
      const now = JSON.stringify([
        room,
        zoom,
        drawn.marks.map((m) => [m.words ?? m.path, m.box, m.color]),
        drawn.taps.map((t) => [t.id, t.box]),
      ]);
      if (now === last) return;
      last = now;
      const focused = root.contains(document.activeElement) ? document.activeElement.dataset.id : null;
      root.replaceChildren(build(plan(drawn), room, zoom, tap));
      if (focused) root.querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
    },
  };
}
