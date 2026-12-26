// The wall and research desk always follow the same explicit selection.
// Plan values, scan prices and recorded closes have separate labels and dates.
import { C, text, wrap, roundRect } from './panel.js?v=42498d9';
import { live, stamp, isStale, loadLive, historyFor } from './live.js?v=42498d9';

import { allocation, paperGrades } from './investsummary.js?v=42498d9';
export const APEX = '#ffbf72',
  AGENTIC = '#60ddd5';
const SUB = '#b4c6d7',
  GRID = 'rgba(181,211,233,.17)',
  SPY = '#c7afff';
const ok = Number.isFinite;
const money = (n) => (ok(n) ? '$' + n.toFixed(2) : '—');
const num = (n, digits = 1) => (ok(n) ? n.toFixed(digits) : '—');
const weight = (n) => (ok(n) ? num(n) + '%' : '—');
// Whole-dollar plan levels read shorter without ".00"; anything else keeps its cents.
const dollars = (n) => (ok(n) ? '$' + (Number.isInteger(n) ? n : n.toFixed(2)) : '—');
const zoneOf = (lo, hi) => (ok(lo) && ok(hi) ? (lo !== hi ? dollars(lo) + '–' + dollars(hi) : dollars(lo)) : '—');
const signed = (n, unit = '%') => (ok(n) ? (n > 0 ? '+' : n < 0 ? '−' : '') + num(Math.abs(n)) + unit : '—');
const change = (v, ref) => (ok(v) && ok(ref) && ref > 0 ? (v / ref - 1) * 100 : null);
const tone = (n) => (!ok(n) || n === 0 ? C.ink : n > 0 ? C.moving : C.blocked);
const date = (iso) => (iso && Number.isFinite(Date.parse(iso)) ? stamp(String(iso).slice(0, 10)) : 'Date unknown');
const short = (iso) => String(iso || '').slice(0, 10);
const srcDate = (key) => (isStale(key) ? 'Stale · ' : '') + date(live[key]?.data?.asOf);
const muted = 'rgba(172,205,236,.08)';
const font = '"Inter","Segoe UI",system-ui,sans-serif';
// Wall body text: 47 px is 1.5° from the room centre (3.9 m of arc over 2200 px at 3.2 m).
// Side screens (Apex, Agentic): 44 px is 1.5° at their 2.6 m seat (1.54 m over 1000 px).
// DESK: the research desk is 0.91 m wide over 1300 px, 1.1 m from the seated eye and tilted about 25°
// off the line of sight, so 47 px is 1.5° there.
const WALL = 47,
  DESK = 47,
  SIDE = 44,
  SPY_W = 196,
  ZONE_MAX = 100;

function label(ctx, s, x, y, size, color = C.ink, max, align = 'left', bold = false) {
  text(ctx, String(s), x, y, { size, weight: bold ? 600 : 500, color, max, align, display: size >= 60 });
}
function box(c, x, y, w, h, color, r = 16) {
  roundRect(c, x, y, w, h, r);
  c.fillStyle = color;
  c.fill();
}
function line(c, x, y, x2, y2, color = GRID, w = 2, dashed = false) {
  c.save();
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.strokeStyle = color;
  c.lineWidth = w;
  if (dashed) c.setLineDash([10, 10]);
  c.stroke();
  c.restore();
}
function dot(c, x, y, color, radius = 9) {
  c.beginPath();
  c.arc(x, y, radius, 0, 2 * Math.PI);
  c.fillStyle = color;
  c.fill();
}
function button(p, id, x, y, w, h, title, action, accent = C.ink, active = false, size = 36) {
  const c = p.ctx,
    hot = p.isHovered(id);
  box(c, x, y, w, h, hot ? '#365168' : active ? accent : muted);
  // Wall buttons shrink a long title a little instead of trimming it.
  if (size >= WALL) {
    c.font = '600 ' + size + 'px ' + font;
    size = Math.min(size, Math.floor((size * (w - 14)) / (c.measureText(title).width || 1)));
  }
  label(
    c,
    title,
    x + w / 2,
    y + size * 0.34 + h / 2,
    size,
    active && !hot ? '#091625' : C.ink,
    w - 14,
    'center',
    true,
  );
  p.region(id, x, y, w, h, action);
}
// Never trim the end of a number, date or price range to an ellipsis.
function fitValue(c, value, x, y, size, color, max, align = 'left', bold = true) {
  c.font = (bold ? '600 ' : '500 ') + size + 'px ' + font;
  const width = c.measureText(value).width;
  label(c, value, x, y, Math.min(size, Math.floor((size * max) / (width || 1))), color, undefined, align, bold);
}
function stampAt(c, key, x, y, w, prefix = '', size = 35) {
  if (live[key]?.state !== 'ok') return;
  const value = srcDate(key);
  c.font = '500 ' + size + 'px ' + font;
  const full = prefix + value;
  fitValue(
    c,
    c.measureText(full).width <= w ? full : value,
    x,
    y,
    size,
    isStale(key) ? C.blocked : SUB,
    w,
    'right',
    false,
  );
}
function unavailable(c, p, key, name, y = p.H / 2 - 40) {
  const src = live[key],
    loading = src.state === 'loading';
  label(c, name, p.W / 2, y, 54, key === 'paper' ? APEX : AGENTIC, p.W - 96, 'center', true);
  label(c, loading ? 'Loading…' : 'Source unavailable', p.W / 2, y + 68, SIDE, SUB, p.W - 96, 'center');
  if (!loading) button(p, 'retry', p.W / 2 - 160, y + 100, 320, 82, 'Refresh', loadLive, C.ink, false, SIDE);
}
function linesOf(c, s, w, size) {
  c.font = '500 ' + size + 'px ' + font;
  const out = [];
  for (const para of s.split('\n')) {
    let row = '';
    for (let word of para.trim().split(/\s+/)) {
      if (row && c.measureText(row + ' ' + word).width > w) {
        out.push(row);
        row = '';
      }
      while (c.measureText(word).width > w) {
        let i = word.length - 1;
        while (i > 1 && c.measureText(word.slice(0, i)).width > w) i--;
        out.push(word.slice(0, i));
        word = word.slice(i);
      }
      row += (row ? ' ' : '') + word;
    }
    if (row) out.push(row);
  }
  return out;
}
function stopTouch(s) {
  return s.kind === 'pos' && ok(s.stop)
    ? (s.raw.bars || []).find((b) => b.date >= short(s.raw.entryDate) && ok(b.low) && b.low <= s.stop)
    : null;
}
function band(s) {
  return s.lo !== s.hi ? money(s.lo) + '–' + money(s.hi) : money(s.entry);
}
function levels(s) {
  return [
    ['stop', 'Stop', s.stop, money(s.stop), C.blocked],
    ['entry', s.kind === 'pos' ? 'Paper fill' : s.lo !== s.hi ? 'Entry zone' : 'Entry', s.entry, band(s), s.color],
    ['target', 'Target', s.target, money(s.target), C.moving],
  ].filter((t) => ok(t[2]));
}
function entryBasis(s) {
  return s.lo !== s.hi ? 'entry midpoint' : s.kind === 'pos' ? 'paper fill' : 'entry';
}
function entryDistance(s, v) {
  if (!ok(v) || !ok(s.entry)) return ['Entry distance', '—'];
  if (s.kind === 'pos') return ['From paper fill', signed(change(v, s.entry))];
  if (s.lo !== s.hi && v >= s.lo && v <= s.hi)
    return [s.kind === 'agentic' && !s.point ? 'Entry zone at plan date' : 'Entry zone', 'Inside'];
  const ref = v > s.hi ? s.hi : s.lo;
  return [s.lo !== s.hi ? 'From nearest edge' : 'From entry', signed(change(v, ref))];
}

// Session bars from the paper record retain their cohort-specific lows. Never
// substitute an estimated price, an undated quote or a scan for a daily close.
function series(sym, paperBars) {
  const byDate = new Map();
  for (const b of [...historyFor(sym), ...paperBars]) {
    if (!ok(b.close) || b.close <= 0 || !Number.isFinite(Date.parse(b.date))) continue;
    byDate.set(b.date, { ...byDate.get(b.date), ...b });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
export function makeInvestViews({ state, act }) {
  state.tab ??= { apex: 'positions', agentic: 'alloc', desk: 'analyze' };
  state.read ??= null;
  state.range ??= 21;
  state.compare ??= false;
  const pages = {};
  const refresh = () => act.redrawZone();
  // The first full room starts with the plan. Explicit stock selections stay pinned.
  if (state.investWall === undefined) state.investWall = !state.sel && !state.focus ? 'allocation' : null;
  function pick(kind, id, cohort) {
    returnToFactors = state.investWall === 'factors' && kind === 'agentic';
    state.investWall = null;
    sector = null;
    state.sel = cohort ? { kind, id, cohort } : { kind, id };
    state.read = null;
    state.day = null;
    state.chart = null;
    state.compare = false;
    state.tab.desk = 'analyze';
    pages.notes = 0;
    refresh();
    act.onPick?.();
  }
  function inspect(id) {
    if (id.startsWith('bar:')) state.day = id.slice(4);
    state.read = id;
    state.tab.desk = 'inspect';
    refresh();
  }
  function inspectFromWall(id) {
    inspect(id);
    // Keep the full room in place. In Focus, bring the hidden desk into view.
    // In the phone reader, scroll to the same details.
    act.showPanel('desk');
  }
  function current() {
    const A = live.agentic.state === 'ok' ? live.agentic.data : null;
    const P = live.paper.state === 'ok' ? live.paper.data : null;
    // Pin the initial target too, so a refresh can't silently swap paper and real.
    if (!state.sel && A?.names[0]) state.sel = { kind: 'agentic', id: A.names[0].ticker };
    const { kind = 'agentic', id, cohort } = state.sel || {};
    const ag = kind === 'agentic',
      pos = kind === 'pos';
    const raw = ag
      ? A?.names.find((n) => n.ticker === id)
      : pos
        ? P?.positions.find((n) => n.sym === id && n.cohort === cohort)
        : P?.qualified.find((n) => n.sym === id);
    if (!raw) return null;
    const lo = ag ? raw.entryLo : raw.entry,
      hi = ag ? raw.entryHi : raw.entry;
    const entry = ok(lo) && ok(hi) ? (lo + hi) / 2 : null;
    const src = ag ? 'agentic' : 'paper',
      asOf = live[src].data.asOf;
    const s = {
      kind,
      sym: id,
      raw,
      src,
      asOf,
      lo,
      hi,
      entry,
      stop: raw.stop,
      target: ag ? raw.target : raw.tp1,
      owner: ag ? 'Agentic targets' : pos ? 'Apex paper · ' + date(cohort) + ' batch' : 'Apex paper · Radar',
      color: ag ? AGENTIC : APEX,
      name: ag ? raw.sector : pos ? raw.theme : raw.name || raw.sector,
      bars: series(id, pos ? raw.bars || [] : []),
      plan: ag ? raw.spot : raw.last,
      planDay: pos && raw.lastFrom && raw.lastFrom !== 'scan' ? raw.lastFrom : asOf,
      planLabel: ag ? 'Plan price' : pos && raw.lastFrom && raw.lastFrom !== 'scan' ? 'Close' : 'Scan price',
    };
    const recent = s.bars.slice(-state.range);
    const spy = id === 'SPY' || recent.length < 2 ? [] : historyFor('SPY');
    const index = new Map(spy.filter((b) => ok(b.close) && b.close > 0).map((b) => [b.date, b.close]));
    const common = recent.filter((b) => index.has(b.date)).map((b) => ({ ...b, spy: index.get(b.date) }));
    const r = ag && raw.returns;
    s.returns = r?.asOf && [r.m3, r.m6].some(ok) ? r : null;
    s.mode =
      state.chart === 'plan'
        ? 'plan'
        : s.bars.length > 1 && (!s.returns || state.chart === 'daily')
          ? 'daily'
          : s.returns
            ? 'returns'
            : 'plan';
    s.canCompare = s.mode === 'daily' && common.length > 1;
    s.compare = s.canCompare && state.compare;
    s.rows = s.mode === 'daily' ? (s.compare ? common : recent) : s.bars.length === 1 && !s.returns ? recent : [];
    // A refreshed file can drop a session. Never silently inspect a different date.
    s.point = state.day ? s.rows.find((b) => b.date === state.day) : s.rows.at(-1);
    s.missingDay = !!state.day && !s.point;
    s.price = s.point?.close ?? s.plan;
    s.touch = stopTouch(s);
    return s;
  }
  function missing(c, p) {
    const paper = state.sel && state.sel.kind !== 'agentic';
    const key = paper ? 'paper' : 'agentic',
      source = live[key];
    const name = paper ? 'Apex paper' : 'Agentic targets';
    const cx = p.W / 2,
      y = p.H / 2;
    const title = state.sel ? name + '   /   ' + state.sel.id : name;
    label(c, title, cx, y - 86, 54, paper ? APEX : AGENTIC, p.W - 96, 'center', true);
    const reason =
      source.state === 'ok'
        ? (state.sel ? 'Selection missing' : 'No targets published') + '   ·   ' + srcDate(key)
        : source.state === 'loading'
          ? 'Loading…'
          : 'Source unavailable. Retry or choose a list.';
    label(c, reason, cx, y - 13, WALL, SUB, p.W - 96, 'center');
    for (const [id, title, x, w] of [
      ['apex', 'Apex paper', cx - 480, 290],
      ['agentic', 'Agentic targets', cx - 170, 400],
    ]) {
      const choose = () => {
        if (id === 'agentic' && state.tab.agentic === 'private') state.tab.agentic = 'alloc';
        if (id === 'apex')
          state.tab.apex =
            state.sel?.kind === 'apex' || !live.paper.data?.positions?.length ? 'radar' : 'positions';
        act.focusPanel(id);
      };
      button(p, 'choose-' + id, x, y + 46, w, 86, title, choose, C.ink, false, WALL);
    }
    if (source.state !== 'loading')
      button(p, 'retry', cx + 250, y + 46, 230, 86, 'Refresh', loadLive, C.ink, false, WALL);
  }
  function missingDay(c, p, s) {
    const cx = p.W / 2,
      y = p.H / 2;
    label(c, s.owner + '   /   ' + s.sym, cx, y - 90, 48, s.color, p.W - 96, 'center', true);
    label(
      c,
      'The ' + date(state.day) + ' close is no longer in this view.',
      cx,
      y - 16,
      WALL,
      SUB,
      p.W - 96,
      'center',
    );
    button(
      p,
      'reset-date',
      cx - 260,
      y + 40,
      520,
      86,
      s.rows.length ? 'Show latest close' : 'Show available data',
      () => {
        state.day = null;
        state.read = null;
        refresh();
      },
      C.ink,
      false,
      WALL,
    );
  }
  function controls(p, s) {
    let x = 600;
    const choices = [
      ...(s.returns ? [['returns', 'Returns']] : []),
      ...(s.bars.length > 1 ? [['daily', 'Closes']] : []),
      ['plan', 'Plan'],
    ];
    if (choices.length > 1)
      for (const [id, title] of choices) {
        const w = id === 'returns' ? 208 : id === 'daily' ? 184 : 134;
        button(
          p,
          'view-' + id,
          x,
          78,
          w,
          78,
          title,
          () => {
            state.chart = id;
            state.compare = false;
            state.read = null;
            state.day = null;
            refresh();
          },
          s.color,
          s.mode === id,
          WALL,
        );
        x += w + 10;
      }
    if (s.mode === 'daily') {
      for (const n of [5, 21, 63]) {
        const w = n === 5 ? 98 : 120;
        button(
          p,
          'chart-' + n,
          x,
          78,
          w,
          78,
          n + 'D',
          () => {
            state.range = n;
            state.read = null;
            state.day = null;
            refresh();
          },
          s.color,
          state.range === n,
          WALL,
        );
        x += w + 10;
      }
      if (s.canCompare)
        button(
          p,
          'chart-spy',
          x,
          78,
          SPY_W,
          78,
          s.compare ? 'SPY on' : 'vs SPY',
          () => {
            state.compare = !s.compare;
            state.read = null;
            state.day = null;
            refresh();
          },
          SPY,
          s.compare,
          WALL,
        );
    }
    stampAt(
      p.ctx,
      s.src,
      2118,
      132,
      2106 - x - (s.mode === 'daily' && s.canCompare ? SPY_W + 10 : 0),
      s.src === 'agentic' ? 'Plan · ' : 'Paper scan · ',
      WALL,
    );
  }
  // Anchor labels to their actual price but separate hit boxes vertically.
  // Both lines are wall body size, so four tags need more height than the
  // chart has: the column runs from under the top row to the Research desk button.
  // An entry zone ("$123.45–$130.12") is wider than a single price. The chart gives up
  // to ZONE_MAX px so the range stays at wall body size; `wide` is that extra tag width.
  function tagExtra(c, marks) {
    c.font = '600 ' + WALL + 'px ' + font;
    const need = Math.max(0, ...marks.filter((t) => ok(t[2])).map((t) => c.measureText(t[3]).width));
    return Math.max(0, Math.min(ZONE_MAX, Math.ceil(need) - 324));
  }
  function tags(p, s, tags, yAt, right, top, bottom = 640, wide = 0) {
    const c = p.ctx,
      gap = 116;
    tags = tags.filter((t) => ok(t[2])).sort((a, b) => b[2] - a[2]);
    const ys = [];
    tags.forEach((t, i) => ys.push(Math.max(top + 56, yAt(t[2]), i ? ys[i - 1] + gap : 0)));
    for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.min(ys[i], bottom - 56 - (ys.length - 1 - i) * gap);
    tags.forEach(([key, title, v, amount, color], i) => {
      const y = ys[i],
        id = 'tag-' + key;
      line(c, right, yAt(v), right + 32, y, color, 2);
      box(c, right + 32, y - 56, 350 + wide, 112, p.isHovered(id) || state.read === id ? '#30475f' : muted, 12);
      fitValue(c, title, right + 46, y - 9, WALL, color, 324 + wide, 'left', false);
      fitValue(c, amount, right + 46, y + 42, WALL, C.ink, 324 + wide);
      p.region(id, right + 20, y - 58, 370 + wide, 116, () => inspectFromWall(id));
    });
  }
  // The published periods are independent snapshots. Use the same scale and
  // zero for both pairs. A missing benchmark never becomes a zero return.
  function drawReturns(p, s) {
    const c = p.ctx,
      r = s.returns,
      periods = [3, 6].filter((n) => ok(r['m' + n]));
    const bench = periods.some((n) => ok(r['spy' + n])),
      accent = s.color;
    const marks = levels(s),
      wide = tagExtra(c, marks),
      span = 745 - wide;
    const all = periods.flatMap((n) => [r['m' + n], r['spy' + n]]).filter(ok);
    const low = Math.min(0, ...all),
      high = Math.max(0, ...all),
      spread = high - low || 1;
    const scale = Math.pow(10, Math.floor(Math.log10(spread / 3)));
    const step = [1, 2, 5, 10].map((x) => x * scale).find((x) => x >= spread / 4);
    const min = Math.floor(low / step) * step,
      max = Math.ceil(high / step) * step || (min < 0 ? 0 : step);
    const x = (v) => 792 + (span * (v - min)) / (max - min),
      zero = x(0);
    fitValue(c, 'Through ' + date(r.asOf), 1000 + (s.bars.length > 1 ? 174 : 0), 134, WALL, SUB, 470, 'left', false);
    dot(c, 627, 205, accent, 13);
    fitValue(c, s.sym, 657, 222, WALL, C.ink, 214);
    if (bench) {
      dot(c, 891, 205, SPY, 13);
      label(c, 'SPY', 921, 222, WALL, C.ink, 214, 'left', true);
    }
    for (let n = 0; n <= Math.round((max - min) / step); n++) {
      const v = min + n * step,
        xx = x(v),
        base = Math.abs(v) < step / 100;
      line(c, xx, 260, xx, 586, base ? SUB : GRID, base ? 4 : 2);
      fitValue(c, (base ? '0' : String(+v.toPrecision(4))) + '%', xx, 636, WALL, SUB, (span * step) / (max - min) - 18, 'center', false);
    }
    periods.forEach((n, i) => {
      const y = periods.length === 1 ? 424 : 336 + i * 175,
        id = 'return-' + n;
      if (p.isHovered(id) || state.read === id) box(c, 603, y - 80, 1156 - wide, 160, muted);
      label(c, n + ' mo', 625, y + 17, 48, C.ink, 148, 'left', true);
      const pair = [[r['m' + n], accent], ...(bench ? [[r['spy' + n], SPY]] : [])];
      pair.forEach(([v, color], j) => {
        const yy = y + (bench ? (j ? 33 : -33) : 0);
        if (ok(v) && v !== 0) {
          const xx = x(v),
            start = Math.min(xx, zero),
            width = Math.abs(xx - zero);
          const fill = c.createLinearGradient(zero, 0, xx, 0);
          fill.addColorStop(0, color + 'aa');
          fill.addColorStop(1, color);
          box(c, start, yy - 23, width, 46, fill, Math.min(5, width / 2));
        }
        label(c, signed(v), 1748 - wide, yy + 16, WALL, color, 192, 'right', true);
      });
      p.region(id, 603, y - 80, 1156 - wide, 160, () => inspectFromWall(id));
    });
    // Plan tags have their own price axis, separate from percentage returns.
    const vals = marks.map((t) => t[2]),
      axis = 1788 - wide;
    label(c, 'Plan levels', axis + 16, 222, WALL, C.ink, 340, 'left', true);
    if (vals.length) {
      const lo = Math.min(...vals),
        hi = Math.max(...vals);
      const y = (v) => (hi === lo ? 424 : 564 - (264 * (v - lo)) / (hi - lo));
      line(c, axis, 300, axis, 564, GRID, 4);
      for (const t of marks) dot(c, axis, y(t[2]), t[4], 9);
      tags(p, s, marks, y, axis, 246, 640, wide);
    } else label(c, 'Unavailable', axis + 16, 333, WALL, SUB);
    const n = periods.find((n) => 'return-' + n === state.read);
    const info =
      n && ok(r['spy' + n])
        ? n + ' months   ·   ' + signed(r['m' + n] - r['spy' + n], ' points') + ' vs SPY'
        : 'Select a period or plan level for details.';
    fitValue(c, info, 613, 704, WALL, SUB, 1132, 'left', false);
  }
  function chart(p, s) {
    const c = p.ctx,
      rows = s.rows,
      first = rows[0],
      last = rows.at(-1);
    const L = 610,
      T = 180,
      B = 588;
    const points = rows.length > 1;
    const val = (b) => (s.compare ? change(b.close, first.close) : b.close);
    const idx = (b) => change(b.spy, first.spy);
    const marks = s.compare
      ? [
          ['last', s.sym, val(s.point), signed(val(s.point)), s.color],
          ['spy', 'SPY', idx(s.point), signed(idx(s.point)), SPY],
        ]
      : [...levels(s), ['last', s.point ? 'Close' : s.planLabel, s.price, money(s.price), C.ink]];
    const wide = tagExtra(c, marks),
      R = 1770 - wide;
    const lows = rows.filter((b) => s.touch && s.touch.date === b.date && !s.compare);
    const vals = [
      ...marks.map((t) => t[2]),
      ...rows.map(val),
      ...(s.compare ? rows.map(idx) : [s.lo, s.hi, ...lows.map((b) => b.low)]),
    ].filter(ok);
    if (!vals.length) {
      label(c, 'No recorded prices or levels', L, 385, 50, SUB);
      return;
    }
    const min = Math.min(...vals),
      max = Math.max(...vals),
      pad = (max - min || Math.abs(max) * 0.02 || 1) * 0.11;
    const Y = (v) => B - ((v - min + pad) / (max - min + 2 * pad)) * (B - T);
    const X = (i) => L + 22 + ((R - L - 44) * i) / Math.max(1, rows.length - 1);
    if (!points) {
      // Price ladder uses a single vertical axis. No line implies elapsed time.
      if (!s.returns && !s.bars.length) label(c, 'Plan levels', L, 138, 52, C.ink, 900, 'left', true);
      label(
        c,
        s.point
          ? 'Only one close available'
          : s.bars.length
            ? 'Planned levels at ' + date(s.kind === 'pos' ? s.raw.cohort : s.asOf)
            : 'No daily history available',
        L,
        246,
        WALL,
        SUB,
      );
      const axis = Math.max(R - 118, L + 966);
      line(c, axis, T + 32, axis, B - 26, GRID, 6);
      if (ok(s.entry)) {
        if (ok(s.stop)) line(c, axis, Y(s.stop), axis, Y(s.entry), C.blocked, 19);
        if (ok(s.target)) line(c, axis, Y(s.entry), axis, Y(s.target), C.moving, 19);
        line(c, axis, Y(s.lo), axis, Y(s.hi), s.color, 33);
      }
      for (const [key, title, v, , color] of marks)
        if (ok(v)) {
          line(c, axis, Y(v), R, Y(v), color, 3);
          dot(c, axis, Y(v), color, 12);
        }
      if (ok(s.entry)) {
        const ref = s.entry,
          risk = ref - s.stop;
        const rr = ok(s.stop) && ok(s.target) && risk > 0 ? (s.target - ref) / risk : null;
        const distances = [
          ['target', 'To target', change(s.target, ref), C.moving],
          ['stop', 'To stop', change(s.stop, ref), C.blocked],
        ];
        const limit = Math.max(0.01, ...distances.map(([, , v]) => Math.abs(v)));
        label(
          c,
          (s.lo !== s.hi ? 'From entry midpoint' : s.kind === 'pos' ? 'From paper fill' : 'From entry') +
            '   ' +
            money(ref),
          L,
          330,
          WALL,
          SUB,
          920,
        );
        distances.forEach(([key, title, v, color], i) => {
          const y = 399 + i * 85,
            id = 'distance-' + key;
          if (p.isHovered(id) || state.read === id) box(c, L - 12, y - 40, 956, 80, muted);
          label(c, title, L, y + 16, WALL, SUB);
          if (ok(v)) {
            const w = (482 * Math.abs(v)) / limit;
            box(c, L + 240, y - 17, 482, 34, GRID, 5);
            if (w > 0) box(c, L + 240, y - 17, w, 34, color, Math.min(w / 2, 5));
            p.region(id, L - 12, y - 40, 956, 80, () => inspectFromWall('distance-' + key));
          }
          label(c, signed(v), L + 933, y + 16, 48, color, 198, 'right', true);
        });
        label(c, 'Reward / risk', L, 590, WALL, C.ink);
        label(c, ok(rr) ? num(rr, 2) + '×' : '—', L + 360, 594, 62, C.ink, 391, 'left', true);
      }
      tags(p, s, marks, Y, R, T - 8, 640, wide);
      label(c, 'Select a level for details.', L, 700, WALL, SUB);
      return;
    }
    for (let i = 0; i <= 4; i++) line(c, L, T + (i * (B - T)) / 4, R, T + (i * (B - T)) / 4);
    if (!s.compare) {
      if (ok(s.entry) && s.hi > s.lo) {
        c.fillStyle = 'rgba(96,221,213,.12)';
        c.fillRect(L, Y(s.hi), R - L, Y(s.lo) - Y(s.hi));
      }
      for (const [, , v, , color] of levels(s)) line(c, L, Y(v), R, Y(v), color, 2.5, true);
    } else line(c, L, Y(0), R, Y(0), SUB, 2, true);
    function trace(get, col, fill) {
      c.save();
      c.beginPath();
      rows.forEach((b, i) => (i ? c.lineTo(X(i), Y(get(b))) : c.moveTo(X(i), Y(get(b)))));
      c.lineWidth = 7;
      c.lineJoin = 'round';
      c.strokeStyle = col;
      c.stroke();
      if (fill) {
        c.lineTo(X(rows.length - 1), B);
        c.lineTo(X(0), B);
        c.closePath();
        const g = c.createLinearGradient(0, T, 0, B);
        g.addColorStop(0, col + '58');
        g.addColorStop(1, col + '03');
        c.fillStyle = g;
        c.fill();
      }
      c.restore();
      if (rows.length <= 21) rows.forEach((b, i) => dot(c, X(i), Y(get(b)), col, 6));
    }
    if (s.compare) trace(idx, SPY, false);
    trace(val, s.color, true);
    const i = rows.indexOf(s.point),
      x = X(i);
    line(c, x, T, x, B, SUB, 2, true);
    for (const [get, col] of s.compare
      ? [
          [idx, SPY],
          [val, s.color],
        ]
      : [[val, C.ink]]) {
      const y = Y(get(s.point));
      line(c, x, y, R, y, col, 2, true);
      dot(c, x, y, C.face, 15);
      dot(c, x, y, col, 10);
    }
    for (const low of lows) dot(c, X(rows.indexOf(low)), Y(low.low), C.blocked, 12);
    tags(p, s, marks, Y, R, T - 8, 640, wide);
    // The desk also offers previous/next for sessions too close to pick by ray.
    rows.forEach((b, i) => {
      const start = i ? (X(i - 1) + X(i)) / 2 : L,
        end = i === rows.length - 1 ? R : (X(i) + X(i + 1)) / 2;
      p.region('bar-' + i, start, T, end - start, B - T, () => inspectFromWall('bar:' + b.date));
      if (p.isHovered('bar-' + i)) dot(c, X(i), Y(val(b)), C.ink, 13);
    });
    label(c, date(first.date), L, 646, WALL, SUB);
    label(c, date(last.date), R, 646, WALL, SUB, 350, 'right');
    fitValue(
      c,
      rows.length + (s.compare ? ' matched closes · % from first' : ' closes · select a date'),
      (L + R) / 2,
      646,
      WALL,
      SUB,
      R - L - 360,
      'center',
      false,
    );
    // With SPY on, the stop line and the low that crossed it are not drawn, so say how to see them.
    const crossed = s.touch && !s.compare;
    const info = s.compare
      ? 'Same dates for both · turn SPY off for plan levels'
      : s.touch
        ? 'Low crossed stop ' + date(s.touch.date) + ' · ' + money(s.touch.low) + ' · exit unconfirmed'
        : s.kind === 'agentic' && !ok(s.plan)
          ? 'No plan price published   ·   ' + date(s.planDay)
          : s.planLabel + '   ' + money(s.plan) + '   ·   ' + date(s.planDay);
    fitValue(c, info, L, 710, WALL, crossed ? C.blocked : SUB, 1180, 'left', false);
  }
  // Keep portfolio navigation separate from the pinned stock and its inspection state.
  const mapColors = [
    '#61e2ca',
    '#84caff',
    '#c4afff',
    '#ffca7d',
    '#ff92aa',
    '#79ddf5',
    '#b7d980',
    '#ea9b72',
    '#d7d8f6',
  ];
  let sector = null, factorSort = 'weight', returnToFactors = false;
  const performance = () =>
    act.openLink(
      'Portfolio · Performance (check selected account)',
      'https://mcdermottj639.github.io/portfolio-dashboard/#view=performance',
    );
  const stockTitle = () => (state.sel?.id || live.agentic.data?.names?.[0]?.ticker || 'Stock') + ' chart';
  function wall(mode) {
    state.investWall = mode;
    sector = null;
    pages.summary = 0;
    refresh();
    act.showPanel('hero');
  }
  function summaryNav(c, p) {
    const factors = state.investWall === 'factors';
    const plan = state.investWall === 'allocation' || factors;
    const key = plan ? 'agentic' : 'paper';
    button(p, 'open-allocation', 48, 78, 330, 80, 'Agentic mix', () => wall('allocation'), AGENTIC, plan && !factors, WALL);
    button(p, 'open-factors', 390, 78, 219, 80, 'Factors', () => wall('factors'), AGENTIC, factors, WALL);
    button(p, 'open-paper-results', 621, 78, 465, 80, 'Apex paper vs SPY', () => wall('paper'), APEX, !plan, WALL);
    button(p, 'back-stock', 1098, 78, 321, 80, stockTitle(), () => wall(null), C.ink, false, WALL);
    button(p, 'show-desk', 1431, 78, 184, 80, 'Desk', () => act.showPanel('desk', true), C.ink, false, WALL);
    stampAt(c, key, 2140, 134, 507, plan ? 'Plan · ' : 'Scan · ', WALL);
    if (live[key].state !== 'ok') return unavailable(c, p, key, plan ? 'Agentic plan' : 'Apex paper');
    if (factors) drawFactors(c, p, allocation(live.agentic.data.names));
    else if (plan) drawAllocation(c, p, allocation(live.agentic.data.names));
    else drawPaper(c, p, paperGrades(live.paper.data.positions));
  }
  // Compare the original observed scores. A target weight is never a
  // return, and a missing or mixed evidence date is never the plan date.
  function drawFactors(c, p, a) {
    const columns = ['quality', 'growth', 'momentum'];
    const value = (r) => factorSort === 'weight' ? r.weightPct : r.factors?.[factorSort]?.score;
    const rows = a.rows.slice().sort((u, v) => (value(v) ?? -1) - (value(u) ?? -1));
    const sort = (key, label, x, w) => {
      const active = key === factorSort;
      button(p, 'sort-' + key, x, 171, w, 75, label + (active ? ' ↓' : ''), () => {
        factorSort = key;
        pages.factors = 0;
        refresh();
      }, AGENTIC, active, WALL);
    };
    label(c, 'Agentic', 51, 227, WALL, AGENTIC, 230, 'left', true);
    sort('weight', 'Weight', 286, 248);
    columns.forEach((key, i) => sort(key, key[0].toUpperCase() + key.slice(1), 547 + i * 538, 526));
    const start = pager(p, 'factors', rows.length, 5, 646, 1385, 763, WALL);
    if (!rows.length) label(c, 'No published positive weights', 50, 427, WALL, SUB);
    rows.slice(start, start + 5).forEach((r, i) => {
      const y = 257 + i * 77, id = 'factor-' + r.ticker, hot = p.isHovered(id);
      box(c, 48, y, 2101, 70, hot ? '#335370' : muted, 12);
      fitValue(c, r.ticker + ' ›', 64, y + 51, WALL, C.ink, 212);
      fitValue(c, weight(r.weightPct), 512, y + 51, WALL, AGENTIC, 219, 'right');
      columns.forEach((key, j) => {
        const x = 547 + j * 538, f = r.factors?.[key];
        if (!ok(f?.score)) return label(c, '—', x + 260, y + 50, WALL, SUB, 514, 'center');
        const width = 526 * f.score / 10;
        if (width > 0) box(c, x, y, width, 70, ['#327baa70', '#257e6770', '#765fb070'][j], 8);
        fitValue(c, num(f.score), x + 19, y + 51, WALL, C.ink, 153);
        fitValue(c, f.asOf ? date(f.asOf) : 'No single date', x + 505, y + 51, WALL, '#d6e4f3', 329, 'right', false);
      });
      p.region(id, 48, y, 2101, 70, () => pick('agentic', r.ticker));
    });
    fitValue(c, a.invalid ? 'Incomplete weights · scores out of 10' : 'Target weights · scores out of 10 · tap a stock',
      48, 701, WALL, a.invalid ? APEX : SUB, 1314, 'left', false);
  }
  function drawAllocation(c, p, a) {
    const selected = a.sectors.find((g) => g.sector === sector);
    const groups = selected ? selected.members : a.sectors;
    const page = Math.min(pages.summary || 0, Math.max(0, Math.ceil(groups.length / 5) - 1));
    const color = (i) => mapColors[i % mapColors.length];
    const ring = (from, to, tint) => {
      c.beginPath();
      c.arc(335, 423, 174, from - Math.PI / 2, to - Math.PI / 2);
      c.lineWidth = 46;
      c.strokeStyle = tint;
      c.stroke();
    };
    // Leave any unassigned weight unfilled. Never infer a cash balance.
    ring(0, 2 * Math.PI, GRID);
    let angle = 0;
    a.sectors.forEach((g, i) => {
      const end = angle + (2 * Math.PI * g.weightPct) / Math.max(100, a.total);
      ring(
        angle,
        Math.max(angle, end - Math.min(0.021, (end - angle) * 0.12)),
        selected && selected !== g ? GRID : color(i),
      );
      angle = end;
    });
    label(c, selected ? 'Sector' : 'Planned', 335, 400, WALL, SUB, 270, 'center');
    fitValue(c, a.rows.length ? weight(selected?.weightPct ?? a.total) : '—', 335, 484, 69, C.ink, 255, 'center');
    fitValue(c, 'Target weights only', 335, 692, WALL, AGENTIC, 570, 'center');
    label(c, selected ? selected.sector : 'Select a sector', 641, 221, 48, C.ink, 1010, 'left', true);
    if (selected)
      button(p, 'sector-back', 1735, 171, 408, 72, '‹ All sectors', () => {
        sector = null;
        pages.summary = 0;
        refresh();
      }, C.ink, false, WALL);
    else label(c, a.sectors.length + ' sectors', 2137, 224, WALL, SUB, 420, 'right');
    if (!groups.length) label(c, 'No published positive weights', 647, 426, WALL, SUB, 1380);
    groups.slice(page * 5, page * 5 + 5).forEach((g, i) => {
      const idx = page * 5 + i,
        y = 253 + i * 77,
        id = selected ? 'member-' + g.ticker : 'sector-' + idx;
      const tint = color(selected ? a.sectors.indexOf(selected) : idx);
      box(c, 634, y, 1514, 70, p.isHovered(id) ? '#294357' : muted, 12);
      box(c, 635, y + 7, 9, 56, tint, 4);
      fitValue(c, selected ? g.ticker : g.sector, 667, y + 51, WALL, C.ink, 560);
      if (selected)
        fitValue(
          c,
          ok(g.spot) ? 'Plan price   ' + money(g.spot) : 'Entry zone   ' + zoneOf(g.entryLo, g.entryHi),
          1250,
          y + 51,
          WALL,
          SUB,
          580,
          'left',
          false,
        );
      else {
        box(c, 1250, y + 29, 330, 13, GRID, 6);
        box(c, 1250, y + 29, Math.max(2, (330 * g.weightPct) / groups[0].weightPct), 13, tint, 4);
        fitValue(c, g.members.length + ' ' + (g.members.length === 1 ? 'name' : 'names'), 1606, y + 51, WALL, SUB, 236, 'left', false);
      }
      fitValue(c, weight(g.weightPct), 2048, y + 51, WALL, C.ink, 190, 'right');
      label(c, '›', 2080, y + 51, WALL, tint);
      p.region(id, 634, y, 1514, 70, () => {
        if (selected) pick('agentic', g.ticker);
        else {
          sector = g.sector;
          pages.summary = 0;
          refresh();
        }
      });
    });
    label(
      c,
      a.invalid
        ? 'Incomplete weights'
        : selected
          ? 'Select a stock for its chart'
          : 'Weights use published sectors',
      645,
      696,
      WALL,
      a.invalid ? APEX : SUB,
      700,
    );
    if (groups.length > 5) pager(p, 'summary', groups.length, 5, 646, 1385, 763, WALL);
  }
  function drawPaper(c, p, d) {
    label(c, 'Five-session paper results', 48, 233, 49, APEX, 770, 'left', true);
    const fields = [
      ['Mean return', signed(d.ret)],
      ['Matched SPY', signed(d.spy)],
      ['Mean edge', signed(d.edge, ' pts')],
      ['Beat SPY', d.n ? d.wins + ' / ' + d.n : '—'],
    ];
    fields.forEach(([k, v], i) => {
      const x = 48 + (i % 2) * 378,
        y = 261 + Math.floor(i / 2) * 155;
      box(c, x, y, 359, 137, muted);
      label(c, k, x + 20, y + 52, WALL, SUB, 324);
      fitValue(c, v, x + 20, y + 116, 58, i === 2 ? tone(d.edge) : C.ink, 319);
    });
    fitValue(c, 'Each graded pick counts equally.', 49, 628, WALL, SUB, 749, 'left', false);
    fitValue(c, 'Account returns stay in Portfolio.', 49, 690, WALL, SUB, 749, 'left', false);
    const start = pager(p, 'summary', d.n, 5, 646, 1500, 648, WALL);
    const max = Math.max(0.01, ...d.rows.map((r) => Math.abs(r.mark.alpha)));
    for (const [k, x] of [
      ['Pick / batch', 850],
      ['Paper', 1290],
      ['SPY', 1520],
      ['Edge in points', 1770],
    ])
      label(c, k, x, 226, WALL, SUB);
    if (!d.n) label(c, 'No matched grades yet', 850, 405, WALL, SUB);
    d.rows.slice(start, start + 5).forEach((r, i) => {
      const y = 248 + 77 * i,
        id = 'grade-' + (start + i),
        m = r.mark,
        tint = tone(m.alpha),
        dx = (110 * m.alpha) / max;
      box(c, 830, y, 1319, 69, p.isHovered(id) ? '#294357' : muted, 11);
      fitValue(c, r.sym, 850, y + 51, WALL, C.ink, 190);
      fitValue(c, date(r.cohort), 1056, y + 51, WALL, SUB, 214, 'left', false);
      fitValue(c, signed(m.ret), 1290, y + 51, WALL, C.ink, 214);
      fitValue(c, signed(m.spyRet), 1520, y + 51, WALL, SPY, 214);
      line(c, 1866, y + 10, 1866, y + 58, SUB, 2);
      if (dx) box(c, 1866 + Math.min(0, dx), y + 23, Math.max(2, Math.abs(dx)), 22, tint, 2);
      fitValue(c, signed(m.alpha, ''), 2128, y + 51, WALL, tint, 140, 'right');
      p.region(id, 830, y, 1319, 69, () => pick('pos', r.sym, r.cohort));
    });
    if (d.n) fitValue(c, 'Tap a pick for its chart', 849, 700, WALL, SUB, 630, 'left', false);
  }
  function summaryDesk(c, p) {
    const plan = state.investWall !== 'paper',
      key = plan ? 'agentic' : 'paper';
    label(
      c,
      plan ? 'Agentic target mix' : 'Apex paper grading',
      46,
      120,
      50,
      plan ? AGENTIC : APEX,
      700,
      'left',
      true,
    );
    stampAt(c, key, 1186, 118, 420, '', DESK);
    button(p, 'back-wall', 46, 440, 300, 84, '‹ Wall', () => act.showPanel('hero', true), C.ink, false, DESK);
    button(p, 'back-stock', 358, 440, 372, 84, stockTitle(), () => wall(null), C.ink, false, DESK);
    button(p, 'account-performance', 742, 440, 512, 84, 'Account results ↗', performance, C.ink, false, DESK);
    if (live[key].state !== 'ok') return label(c, 'Waiting for published records', 48, 261, DESK, SUB);
    if (plan) {
      const a = allocation(live.agentic.data.names),
        s = a.sectors.find((g) => g.sector === sector);
      const rows = s ? s.members : a.rows;
      label(
        c,
        s
          ? s.sector + '   /   largest targets'
          : 'Largest three targets   ·   ' + (a.rows.length ? weight(a.top) : '—'),
        48,
        186,
        DESK,
        C.ink,
        1195,
      );
      rows.slice(0, 3).forEach((r, i) => {
        const x = 47 + i * 406,
          id = 'largest-' + r.ticker;
        box(c, x, 206, 393, 134, p.isHovered(id) ? '#294357' : muted);
        label(c, r.ticker + '  ›', x + 21, 258, DESK, C.ink, 344, 'left', true);
        label(c, weight(r.weightPct), x + 21, 322, 56, AGENTIC, 344, 'left', true);
        p.region(id, x, 206, 393, 134, () => pick('agentic', r.ticker));
      });
      label(c, 'Planned weights only. Confirm in Portfolio.', 48, 398, DESK, SUB, 1200);
    } else {
      // One wrapped paragraph at the desk's body size: up to five lines fit above the buttons.
      const how =
        'Each pick uses its published five-session SPY comparison. Edge is the difference in ' +
        'percentage points before rounding. For account performance, open Portfolio.';
      linesOf(c, how, 1195, DESK)
        .slice(0, 5)
        .forEach((row, i) => label(c, row, 47, 190 + i * 58, DESK));
    }
  }
  function drawHero(c, p) {
    if (state.investWall) return summaryNav(c, p);
    const s = current();
    if (!s) return missing(c, p);
    if (s.missingDay) return missingDay(c, p, s);
    button(p, 'show-desk', 1780, 647, 368, 78, 'Research desk', () => act.focusPanel('desk'), C.ink, false, WALL);
    const agentic = s.kind === 'agentic';
    const title = agentic
      ? returnToFactors ? '‹ Agentic factors' : '‹ Agentic allocation'
      : s.kind === 'pos'
        ? '‹ Apex paper ' + date(s.raw.cohort)
        : '‹ Apex paper · Radar';
    button(
      p,
      agentic ? 'open-allocation' : 'open-paper-results',
      47,
      78,
      505,
      78,
      title,
      () => wall(agentic ? (returnToFactors ? 'factors' : 'allocation') : 'paper'),
      s.color,
      false,
      WALL,
    );
    label(c, s.sym, 49, 246, 100, C.ink, 495, 'left', true);
    const name = linesOf(c, s.name || '—', 495, WALL);
    label(c, name[0], 54, 302, WALL, SUB, 495);
    if (name.length > 1) label(c, name.slice(1).join(' '), 54, 352, WALL, SUB, 495);
    // Most published targets carry an entry zone but no plan price. Lead with the zone, not a dash.
    const zoneOnly = s.kind === 'agentic' && !ok(s.price) && ok(s.entry);
    const stalePrice = isStale(s.point ? 'paper' : s.src);
    fitValue(
      c,
      (stalePrice ? 'Stale · ' : '') +
        (s.point ? 'Close' : zoneOnly ? (s.lo !== s.hi ? 'Entry zone' : 'Entry') : s.planLabel) +
        ' · ' +
        date(s.point?.date || s.planDay),
      54,
      408,
      WALL,
      stalePrice ? C.blocked : s.color,
      514,
      'left',
      false,
    );
    if (zoneOnly) fitValue(c, zoneOf(s.lo, s.hi), 49, 494, 80, C.ink, 515);
    else label(c, money(s.price), 49, 494, 80, C.ink, 515, 'left', true);
    const [k, v] =
      zoneOnly && ok(s.target)
        ? [s.lo !== s.hi ? 'Zone top to target' : 'Entry to target', signed(change(s.target, s.hi))]
        : entryDistance(s, s.price);
    label(c, k, 54, 554, WALL, SUB, 495);
    label(c, v, 52, 622, 63, C.ink, 495, 'left', true);
    fitValue(
      c,
      s.rows.length > 1
        ? signed(change(s.price, s.rows[0].close)) + ' from ' + date(s.rows[0].date)
        : s.kind === 'agentic'
          ? weight(s.raw.weightPct) + ' target weight'
          : 'Dated reference price',
      54,
      684,
      WALL,
      SUB,
      496,
      'left',
      false,
    );
    line(c, 569, 89, 569, 700);
    controls(p, s);
    if (s.mode === 'returns') return drawReturns(p, s);
    chart(p, s);
  }

  function tabs(p, panel, items, x, y, width, accent, size = 36) {
    // Side-screen tabs share the spare width equally, so a longer title keeps its full size.
    const c = p.ctx,
      even = (width + 12) / items.length - 12;
    c.font = '600 ' + size + 'px ' + font;
    const widths = items.map(([, title]) => c.measureText(title).width),
      pad = (width - 12 * (items.length - 1) - widths.reduce((a, b) => a + b, 0)) / items.length;
    let at = x;
    items.forEach(([id, title], i) => {
      const w = size >= SIDE && pad >= 28 ? widths[i] + pad : even;
      button(
        p,
        panel + '-tab-' + id,
        at,
        y,
        w,
        82,
        title,
        () => {
          state.tab[panel] = id;
          refresh();
        },
        accent,
        state.tab[panel] === id,
        size,
      );
      at += w + 12;
    });
  }
  function pager(p, key, count, size, y, x = 48, w = 904, font = 35, bw = 180) {
    // Returning to a tab should restore the page the user left there.
    const slot = state.tab[key] ? key + '/' + state.tab[key] : key;
    const total = Math.ceil(count / size),
      n = (pages[slot] = Math.min(pages[slot] || 0, Math.max(0, total - 1)));
    if (!count) return 0;
    const move = (delta) => () => {
      pages[slot] = n + delta;
      refresh();
    };
    // Wall and side-screen pagers use their body size, so the back button takes the shorter word.
    const big = font >= SIDE;
    if (n) button(p, key + '-prev', x, y, bw, 80, big ? 'Back' : 'Previous', move(-1), C.ink, false, big ? font : 36);
    if (n + 1 < total) button(p, key + '-next', x + w - bw, y, bw, 80, 'Next', move(1), C.ink, false, big ? font : 36);
    label(
      p.ctx,
      (size === 1 ? String(n + 1) : n * size + 1 + '–' + Math.min(count, (n + 1) * size)) + ' of ' + count,
      x + w / 2,
      y + (font >= 40 ? 54 : 53),
      font,
      SUB,
      w - 2 * bw - 10,
      'center',
    );
    return n * size;
  }
  // Default list: the Agentic screen, four tall rows so body text stays at 1.5° at the 2.6 m seat.
  // Apex passes its compact research-panel layout.
  const FULL_LIST = { top: 365, rows: 4, step: 137, rowH: 126, pagerY: 921, pagerW: 904, pagerFont: SIDE, emptyY: 570 };
  function sideList(p, key, rows, draw, at = FULL_LIST) {
    const start = pager(p, key, rows.length, at.rows, at.pagerY, 48, at.pagerW, at.pagerFont, at.pagerBtn);
    if (!rows.length) {
      label(p.ctx, 'No records available', 48, at.emptyY, 45, SUB);
      return;
    }
    rows.slice(start, start + at.rows).forEach((r, i) => draw(r, at.top + at.step * i));
  }
  function row(p, id, y, on, accent, action, h = 101) {
    const inset = Math.round(h * 0.095);
    box(p.ctx, 42, y, 916, h, on ? '#243c51' : p.isHovered(id) ? '#283449' : muted);
    if (on || p.isHovered(id)) box(p.ctx, 44, y + inset, 7, h - 2 * inset, accent, 3);
    p.region(id, 42, y, 916, h, action);
  }
  // Apex screen (Jack, Dec 10 2026): the main area is reserved for the live Apex book, which
  // arrives only as Portfolio's encrypted file unlocked in the headset. Until that file exists
  // it shows a waiting notice and no numbers. The v2.9 research scan sits in a compact panel below.
  // Two rows of two 1.5° lines each; the pager shares its line with the Results wall button.
  const RESEARCH_LIST = {
    top: 765,
    rows: 2,
    step: 122,
    rowH: 116,
    pagerY: 1010,
    pagerW: 574,
    pagerFont: SIDE,
    pagerBtn: 150,
    emptyY: 845,
  };
  function drawLiveBook(c) {
    box(c, 42, 180, 916, 330, muted);
    label(c, 'Live book', 76, 250, 52, C.ink, 840, 'left', true);
    label(c, 'Live book: waiting on Portfolio feed', 76, 318, SIDE, APEX, 850);
    linesOf(
      c,
      'Holdings, leverage, cushion, stops, targets and Buy tickets come from the encrypted Portfolio file, unlocked here.',
      850,
      SIDE,
    )
      .slice(0, 3)
      .forEach((line, i) => label(c, line, 76, 384 + 54 * i, SIDE, SUB, 850));
  }
  function drawApex(c, p) {
    label(c, 'Apex', 46, 143, 74, APEX, 230, 'left', true);
    drawLiveBook(c);
    const title = 'Apex v2.9 research (live)';
    label(c, title, 48, 598, SIDE, APEX, 904, 'left', true);
    c.font = '600 ' + SIDE + 'px ' + font;
    stampAt(c, 'paper', 950, 598, 878 - c.measureText(title).width, '', SIDE);
    tabs(
      p,
      'apex',
      [
        ['positions', 'Tracked'],
        ['radar', 'Buy radar'],
        ['perf', 'Results'],
        ['risk', 'Risk'],
      ],
      48,
      622,
      904,
      APEX,
      SIDE,
    );
    if (live.paper.state !== 'ok') return unavailable(c, p, 'paper', 'Apex v2.9 research', 810);
    const d = live.paper.data,
      tab = state.tab.apex,
      sel = state.sel,
      H = 748,
      RH = RESEARCH_LIST.rowH,
      apexList = (rows, draw) => sideList(p, 'apex', rows, draw, RESEARCH_LIST);
    if (tab === 'risk') {
      const b = d.batch,
        segments = [...(b?.picks || []), ...(ok(b?.cashPct) ? [{ sym: 'Cash', weightPct: b.cashPct }] : [])];
      label(c, 'Batch weights', 48, H, SIDE, C.ink);
      label(
        c,
        'Tech ' + weight(d.techBatchPct) + ' / 40% limit',
        950,
        H,
        SIDE,
        d.techBatchPct > 40 ? C.blocked : SUB,
        557,
        'right',
      );
      apexList(segments, (r, y) => {
        const active = sel?.kind === 'apex' && sel.id === r.sym,
          actionable = d.qualified.some((q) => q.sym === r.sym);
        if (actionable) row(p, 'risk-' + r.sym, y, active, APEX, () => pick('apex', r.sym), RH);
        label(c, r.sym, 72, y + 75, 48, active ? APEX : C.ink, 214, 'left', true);
        if (ok(r.weightPct) && r.weightPct > 0)
          box(c, 302, y + 50, Math.max(2, 414 * Math.min(1, r.weightPct / 100)), 16, APEX, 1);
        label(c, weight(r.weightPct), 926, y + 74, SIDE, C.ink, 200, 'right');
      });
    } else if (tab === 'radar') {
      label(c, d.qualified.length + ' candidates', 48, H, SIDE, C.ink, 400);
      label(c, 'Score', 590, H, SIDE, SUB, 150, 'right');
      label(c, 'Reward / risk', 922, H, SIDE, SUB, 300, 'right');
      apexList(d.qualified, (r, y) => {
        row(p, 'radar-' + r.sym, y, sel?.kind === 'apex' && sel.id === r.sym, APEX, () => pick('apex', r.sym), RH);
        label(c, r.sym, 72, y + 52, 45, C.ink, 330, 'left', true);
        label(c, r.setupLabel || r.setup || '', 72, y + 100, SIDE, SUB, 430);
        label(c, num(r.composite, 2), 590, y + 74, SIDE, APEX, 145, 'right');
        label(c, ok(r.rr) ? num(r.rr, 2) + '×' : '—', 922, y + 74, SIDE, C.ink, 213, 'right');
      });
    } else {
      const graded = tab === 'perf';
      const list = d.positions
        .filter((r) => !graded || Number(r.mark?.horizon) === 5)
        .sort((a, b) => b.cohort.localeCompare(a.cohort));
      label(c, graded ? '5 sessions' : 'Ticker', 72, H, SIDE, SUB);
      if (graded) {
        label(c, 'Return', 500, H, SIDE, SUB, 184, 'right');
        label(c, 'SPY', 665, H, SIDE, SUB, 150, 'right');
        label(c, 'Edge (pts)', 923, H, SIDE, SUB, 245, 'right');
      } else {
        label(c, 'Batch', 298, H, SIDE, SUB);
        label(c, 'If held', 923, H, SIDE, SUB, 222, 'right');
      }
      apexList(list, (r, y) => {
        const id = (graded ? 'perf-' : 'pos-') + r.sym + '-' + r.cohort;
        row(
          p,
          id,
          y,
          sel?.kind === 'pos' && sel.id === r.sym && sel.cohort === r.cohort,
          APEX,
          () => pick('pos', r.sym, r.cohort),
          RH,
        );
        label(c, r.sym, 72, y + 52, SIDE, C.ink, 215, 'left', true);
        label(c, date(r.cohort), graded ? 72 : 298, y + (graded ? 100 : 52), SIDE, SUB, 260);
        if (graded) {
          const m = r.mark;
          fitValue(c, signed(m.ret), 500, y + 74, SIDE, tone(m.ret), 200, 'right', false);
          fitValue(c, signed(m.spyRet), 665, y + 74, SIDE, SUB, 155, 'right', false);
          fitValue(c, signed(m.alpha, ''), 923, y + 74, SIDE, tone(m.alpha), 200, 'right', false);
        } else {
          const crossed =
            ok(r.stop) && r.bars?.some((b) => ok(b.low) && b.low <= r.stop && b.date >= short(r.entryDate));
          if (crossed) label(c, 'Low ≤ stop', 72, y + 100, SIDE, C.blocked, 300);
          const ret = change(r.last, r.entry);
          label(c, signed(ret), 923, y + (ok(ret) ? 52 : 74), SIDE, tone(ret), 220, 'right');
          if (ok(ret))
            label(
              c,
              r.lastFrom === 'scan' ? 'Scan · ' + date(d.asOf) : 'Close · ' + date(r.lastFrom),
              923,
              y + 100,
              SIDE,
              SUB,
              520,
              'right',
            );
        }
      });
    }
    button(p, 'open-paper-results', 652, 1010, 300, 80, 'Results wall', () => wall('paper'), APEX, true, SIDE);
  }
  function drawAgentic(c, p) {
    label(c, 'Agentic', 46, 143, 74, AGENTIC, 330, 'left', true);
    stampAt(c, 'agentic', 950, 139, 560, 'Plan · ', SIDE);
    tabs(
      p,
      'agentic',
      [
        ['alloc', 'Weights'],
        ['targets', 'Targets'],
        ['private', 'Locked'],
      ],
      48,
      178,
      904,
      AGENTIC,
      SIDE,
    );
    if (state.tab.agentic === 'private') {
      label(c, 'Private account', 48, 423, 66, C.ink, 904, 'left', true);
      wrap(
        c,
        'Only published targets and planned weights appear here. Open Portfolio for protected performance. Confirm the selected account there.',
        48,
        540,
        887,
        { size: 46, color: SUB, lineH: 1.45 },
      );
      button(p, 'account-performance', 48, 800, 904, 94, 'Portfolio performance ↗', performance, AGENTIC, true, SIDE);
      return;
    }
    if (live.agentic.state !== 'ok') return unavailable(c, p, 'agentic', 'Agentic targets');
    const d = live.agentic.data,
      alloc = state.tab.agentic === 'alloc';
    label(c, 'Target portfolio', 48, 335, SIDE, C.ink);
    if (!alloc) label(c, 'Entry zone', 740, 335, SIDE, SUB, 260, 'right');
    label(c, alloc ? 'Planned weight' : 'Target', 923, 335, SIDE, SUB, alloc ? 480 : 250, 'right');
    const max = Math.max(1, ...d.names.map((n) => n.weightPct || 0));
    sideList(p, 'agentic', d.names, (r, y) => {
      const on = state.sel?.kind === 'agentic' && state.sel.id === r.ticker;
      row(p, (alloc ? 'alloc-' : 'target-') + r.ticker, y, on, AGENTIC, () => pick('agentic', r.ticker), FULL_LIST.rowH);
      label(c, r.ticker, 72, y + (r.phaseOut ? 56 : 80), 52, on ? AGENTIC : C.ink, 220, 'left', true);
      if (r.phaseOut) label(c, 'Phasing out', 72, y + 107, SIDE, SUB, 300);
      if (alloc) {
        box(c, 305, y + 56, 400, 15, GRID, 7);
        if (r.weightPct > 0) box(c, 305, y + 56, Math.max(2, (400 * r.weightPct) / max), 15, AGENTIC, 1);
        label(c, weight(r.weightPct), 922, y + 80, 48, C.ink, 202, 'right');
      } else {
        fitValue(c, zoneOf(r.entryLo, r.entryHi), 740, y + 80, 44, SUB, 430, 'right', false);
        label(c, dollars(r.target), 923, y + 80, 48, C.ink, 170, 'right');
      }
    });
    button(
      p,
      'open-allocation',
      48,
      1010,
      386,
      80,
      'Allocation wall',
      () => wall('allocation'),
      AGENTIC,
      true,
      SIDE,
    );
    label(c, 'Planned weights only', 460, 1065, SIDE, SUB, 490);
  }
  function research(s) {
    const r = s.raw;
    if (s.kind === 'agentic') {
      const factors = Object.entries(r.factors || {})
        .filter(([, v]) => ok(v?.score))
        .map(
          ([k, v]) =>
            k[0].toUpperCase() +
            k.slice(1) +
            '   ' +
            num(v.score) +
            '/10   ·   ' +
            date(v.asOf) +
            (v.note ? '\n' + v.note : ''),
        );
      return [
        r.phaseOut ? 'This name is phasing out.' : '',
        r.thesis || 'No published thesis.',
        r.entry ? 'Entry notes   ' + r.entry : '',
        ...factors,
      ]
        .filter(Boolean)
        .join('\n');
    }
    if (s.kind === 'apex')
      return (
        [
          r.name,
          r.why,
          r.statusReason,
          r.unlock,
          r.stopBasis && 'Stop   ' + r.stopBasis,
          r.tp1Basis && 'Target   ' + r.tp1Basis,
          r.earningsDate && 'Earnings   ' + date(r.earningsDate),
        ]
          .filter(Boolean)
          .join('\n') || 'No published notes.'
      );
    const m = Number(r.mark?.horizon) === 5 ? r.mark : null;
    return [
      'Paper fill   ' + money(r.entry) + ' on ' + date(r.entryDate) + '   ·   Batch weight ' + weight(r.weightPct),
      s.touch
        ? 'The low reached ' +
          money(s.touch.low) +
          ' on ' +
          date(s.touch.date) +
          '. The price crossed the stop. A simulated exit price is unavailable.'
        : 'The return since fill assumes the pick was held. Exit status is unavailable.',
      m
        ? 'Five sessions   ' + signed(m.ret) + ' vs SPY ' + signed(m.spyRet) + ' for this batch.'
        : 'Five-session comparison pending.',
    ].join('\n');
  }
  function drawInspect(c, p, s) {
    const b = s.point,
      i = s.rows.indexOf(b),
      fromEntry = state.read?.startsWith('distance-'),
      tag = levels(s).find((t) => (fromEntry ? 'distance-' : 'tag-') + t[0] === state.read);
    if (tag) {
      label(c, tag[1] + '   ' + tag[3], 48, 306, 54, tag[4], 1180, 'left', true);
      const basis = entryBasis(s);
      const offset = change(tag[2], s.price);
      const desc =
        tag[0] === 'entry'
          ? basis[0].toUpperCase() + basis.slice(1) + '   ' + money(s.entry)
          : fromEntry
            ? signed(change(tag[2], s.entry)) + ' from ' + basis + ' at ' + money(s.entry)
            : !ok(offset)
              ? 'No ' + (s.point ? 'close' : s.planLabel.toLowerCase()) + ' on record to measure from'
              : signed(offset) +
                ' from ' +
                money(s.price) +
                '   ·   ' +
                (s.point ? 'Close' : s.planLabel) +
                ' ' +
                date(s.point?.date || s.planDay);
      fitValue(c, desc, 48, 378, DESK, C.ink, 1204, 'left', false);
      label(c, 'Plan dated ' + date(s.kind === 'pos' ? s.raw.cohort : s.asOf), 48, 474, DESK, SUB, 820);
      if (b)
        button(p, 'inspect-dates', 895, 420, 357, 83, 'Daily prices', () => inspect('bar:' + b.date), C.ink, false, DESK);
      return;
    }
    if (s.mode === 'returns') {
      const r = s.returns,
        n = state.read === 'return-6' || !ok(r.m3) ? 6 : 3;
      const value = r['m' + n],
        spy = r['spy' + n];
      values(c, [
        [s.sym, signed(value)],
        ...(ok(spy)
          ? [
              ['SPY', signed(spy)],
              ['Gap in points', signed(value - spy, '')],
            ]
          : []),
      ]);
      label(c, n + ' months through ' + date(r.asOf), 48, 484, DESK, SUB, 830);
      const other = n === 3 ? 6 : 3;
      if (ok(r['m' + other]))
        button(p, 'inspect-period', 900, 428, 352, 82, other + ' months', () => inspect('return-' + other), C.ink, false, DESK);
      return;
    }
    if (!b) {
      const zone = s.kind === 'agentic' && !ok(s.plan) && ok(s.entry);
      label(c, (zone ? 'Entry zone · no plan price' : s.planLabel) + '   ·   ' + date(s.planDay), 48, 298, DESK, SUB);
      label(c, zone ? zoneOf(s.lo, s.hi) : money(s.plan), 48, 394, 77, C.ink);
      label(
        c,
        s.bars.length ? 'Select Closes on the wall to inspect a date.' : 'No daily price history for this name.',
        48,
        484,
        DESK,
        SUB,
        1204,
      );
      return;
    }
    const fields = s.compare
      ? [
          ['Close', money(b.close)],
          ['Return', signed(change(b.close, s.rows[0].close))],
          ['SPY', signed(change(b.spy, s.rows[0].spy))],
        ]
      : [
          ['Close', money(b.close)],
          ...(ok(b.open) ? [['Open', money(b.open)]] : []),
          ...(ok(b.low) ? [['Low', money(b.low)]] : []),
          ...(ok(b.high) ? [['High', money(b.high)]] : []),
        ];
    values(c, fields);
    const move = (delta) => () => inspect('bar:' + s.rows[i + delta].date);
    // "Earlier" and "Later" step through closes; "Back" would read as leaving the desk.
    if (i > 0) button(p, 'day-prev', 48, 428, 200, 82, 'Earlier', move(-1), C.ink, false, DESK);
    if (i + 1 < s.rows.length) button(p, 'day-next', 1052, 428, 200, 82, 'Later', move(1), C.ink, false, DESK);
    fitValue(
      c,
      date(b.date) +
        (b.source ? '   ·   ' + b.source : '') +
        (s.compare ? '   ·   Since ' + date(s.rows[0].date) : ''),
      650,
      485,
      DESK,
      SUB,
      772,
      'center',
      false,
    );
  }
  function values(c, items) {
    // Equal columns when every label and value fits one; otherwise each column takes what it needs
    // and the spare width is shared, so a long label keeps the desk's body size.
    const gap = 44,
      n = items.length,
      even = (1204 - gap * (n - 1)) / n;
    c.font = '500 ' + DESK + 'px ' + font;
    const names = items.map(([k]) => c.measureText(k).width);
    c.font = '600 55px ' + font;
    const need = items.map(([, v], i) => Math.max(names[i], c.measureText(v).width));
    const room = 1204 - gap * (n - 1),
      total = need.reduce((a, b) => a + b, 0),
      spare = Math.max(0, (room - total) / n),
      squeeze = Math.min(1, room / total);
    let x = 48;
    items.forEach(([k, v], i) => {
      const w = Math.max(...need) <= even ? even : need[i] * squeeze + spare;
      if (i) line(c, x - gap / 2, 258, x - gap / 2, 380);
      fitValue(c, k, x, 290, DESK, SUB, w, 'left', false);
      fitValue(c, v, x, 366, 55, C.ink, w);
      x += w + gap;
    });
  }
  function drawDesk(c, p) {
    if (state.investWall) return summaryDesk(c, p);
    const s = current();
    if (!s) return missing(c, p);
    if (s.missingDay) return missingDay(c, p, s);
    label(c, s.sym, 47, 109, 59, C.ink, 340, 'left', true);
    // The owner starts after the ticker and stops before the source time, both measured.
    c.font = '600 59px ' + font;
    const ox = 47 + Math.min(340, c.measureText(s.sym).width) + 30;
    c.font = '500 ' + DESK + 'px ' + font;
    const stampW = live[s.src]?.state === 'ok' ? Math.min(420, c.measureText(srcDate(s.src)).width) : 0;
    fitValue(c, s.owner, ox, 109, DESK, s.color, 1186 - stampW - 30 - ox);
    stampAt(c, s.src, 1186, 109, 420, '', DESK);
    tabs(
      p,
      'desk',
      [
        ['analyze', 'Plan'],
        ['research', 'Research'],
        ['inspect', 'Inspect'],
      ],
      48,
      145,
      690,
      s.color,
      DESK,
    );
    button(p, 'back-wall', 750, 145, 176, 82, '‹ Wall', () => act.focusPanel('hero'), C.ink, false, DESK);
    button(p, 'open-portfolio', 938, 145, 314, 82, 'Portfolio ↗︎', () => act.openApp('portfolio'), C.ink, false, DESK);
    if (state.tab.desk === 'research') {
      // Three lines a page at the desk's body size, with room between lines to read them.
      const rows = linesOf(c, research(s), 1200, DESK);
      const start = pager(p, 'notes', rows.length, 3, 451, 48, 1204, DESK, 160);
      rows.slice(start, start + 3).forEach((s, i) => label(c, s, 49, 290 + i * 60, DESK));
    } else if (state.tab.desk === 'inspect') drawInspect(c, p, s);
    else {
      const r = s.raw,
        risk = ok(s.stop) && ok(s.entry) ? s.entry - s.stop : null;
      const rr = ok(r.target ?? r.tp1) && risk > 0 ? num((s.target - s.entry) / risk, 2) + '×' : '—';
      const basis = entryBasis(s);
      const fields =
        s.kind === 'agentic'
          ? [
              ['Target weight', weight(r.weightPct)],
              ['Weight cap', weight(r.capPct)],
              ['Reward / risk', rr],
            ]
          : s.kind === 'pos'
            ? [
                ['Batch weight', weight(r.weightPct)],
                ['If held to ' + (r.lastFrom === 'scan' ? 'scan' : 'close'), signed(change(r.last, r.entry))],
                ['Reward / risk', rr],
              ]
            : [
                ['Score', num(r.composite)],
                ['Momentum', num(r.momentum)],
                ['Fundamentals', num(r.fundamental)],
                ['Reward / risk', rr],
              ];
      values(c, fields);
      // A long setup label drops the leading "Paper candidate" (the header already says Apex paper · Radar),
      // then the entry type, before any text is trimmed.
      const parts = ['Paper candidate', r.setupLabel, r.entryType && r.entryType + ' entry'].filter(Boolean);
      c.font = '500 ' + DESK + 'px ' + font;
      const wide = () => parts.length > 1 && c.measureText(parts.join('   ·   ')).width > 1204;
      if (wide()) parts.shift();
      if (wide()) parts.pop();
      const desc = s.touch
        ? 'Stop crossed ' + date(s.touch.date) + '   ·   Exit unconfirmed'
        : s.kind === 'agentic'
          ? r.phaseOut
            ? 'Phasing out'
            : 'Target weights only'
          : s.kind === 'apex'
            ? parts.join('   ·   ')
            : 'Tracked paper pick   ·   Exit unconfirmed';
      label(c, desc, 48, 442, DESK, s.touch ? C.blocked : s.color, 1204);
      label(c, 'Reward / risk uses ' + basis + ' at ' + money(s.entry), 48, 504, DESK, SUB, 1204);
    }
  }
  function tickerText() {
    if (live.paper.state !== 'ok')
      return live.paper.state === 'loading' ? 'LOADING APEX PAPER SCAN' : 'APEX PAPER SCAN UNAVAILABLE';
    const d = live.paper.data,
      tag = 'APEX PAPER SCAN   ·   ' + srcDate('paper').toUpperCase();
    const rows = d.qualified.filter((q) => ok(q.last)).slice(0, 12);
    if (!rows.length) return tag + '   ·   NO PRICES';
    return { label: tag, text: rows.map((q) => q.sym + '  ' + money(q.last)).join('     ·     ') };
  }
  return { views: { hero: drawHero, apex: drawApex, agentic: drawAgentic, desk: drawDesk }, tickerText };
}
