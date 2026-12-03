// The Investments room's four screens, designed for the headset rather than copied from the Portfolio dashboard:
//   hero    the market wall in the centre: one name, its price levels, one chart
//   apex    left: the paper model (Performance · Positions · Buy radar · Risk)
//   agentic right: the real account's published targets (Allocation · Targets · Performance · Activity)
//   desk    the research desk in front (Analyze · Research · Paper trades) for whichever name is selected
// Type sizes follow the lab's rule: body text about 1.5° of view at the screen's distance, labels about 1.1°,
// headline numbers about 3× body. Each screen's sizes are worked out from its width and distance in rooms.js.
// Apex and Agentic never share a screen: each has its own colour, label and panel.
import { C, text, wrap, pill, roundRect } from './panel.js';
import { live, stamp, loadLive, isStale } from './live.js';

export const APEX = { fg: '#ffc46b', bg: 'rgba(255,180,84,0.16)', ink: '#3b2500', label: 'APEX', tag: 'PAPER' };
export const AGENTIC = { fg: '#4fd6e8', bg: 'rgba(79,214,232,0.16)', ink: '#04262c', label: 'AGENTIC', tag: 'REAL · TARGETS ONLY' };
const UP = C.moving, DOWN = C.blocked, ZONE = '#6aa8ff';
const DISPLAY = '"Space Grotesk","Segoe UI",system-ui,sans-serif', BODY = '"Inter","Segoe UI",system-ui,sans-serif';

const usd = v => (v == null || !Number.isFinite(Number(v)) ? '–' : '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const px = v => (v == null ? '–' : Number(v) >= 1000 ? Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 }) : Number(v).toFixed(2));
const zr = v => (v == null ? '–' : Number.isInteger(Number(v)) ? Number(v).toLocaleString('en-US') : px(v)); // entry-zone ends: no needless decimals
const pct = (v, d = 1) => (v == null || !Number.isFinite(v) ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}%`);
const chg = (a, b) => (a == null || b == null || !b ? null : (a - b) / b * 100);
const tone = v => (v == null ? C.soft : v >= 0 ? UP : DOWN);
const day = iso => { const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + 'T12:00:00' : iso); return Number.isFinite(t) ? new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''; };
function width(ctx, s, size, weight = 600, display = false) { ctx.font = `${weight} ${size}px ${display ? DISPLAY : BODY}`; return ctx.measureText(s).width; }

// The source's own timestamp, right-aligned at x; red and marked when the data is stale.
function stampTag(ctx, src, key, x, y, size) {
  if (src.state !== 'ok') return;
  const stale = isStale(key), s = (stale ? 'Stale · ' : '') + stamp(src.data.asOf);
  const w = width(ctx, s, size, 600) + size;
  roundRect(ctx, x - w, y - size * 1.05, w, size * 1.5, size * 0.75); ctx.fillStyle = stale ? C.blockedBg : C.face2; ctx.fill();
  text(ctx, s, x - w / 2, y, { size, weight: 600, color: stale ? C.blocked : C.soft, align: 'center' });
}

// Loading or failed: say so, offer a retry. Never falls back to made-up numbers.
function srcState(ctx, p, src, name, y, size) {
  if (src.state === 'ok') return false;
  const loading = src.state === 'loading';
  text(ctx, loading ? `Loading ${name}…` : `Couldn't load ${name}`, p.W / 2, y, { size: size * 1.3, weight: 600, display: true, align: 'center' });
  if (!loading) {
    text(ctx, src.error || '', p.W / 2, y + size * 1.5, { size: size * 0.8, color: C.soft, align: 'center', max: p.W * 0.8 });
    p.button('retry', p.W / 2 - size * 4.5, y + size * 2.4, size * 9, size * 2.4, 'Try again', () => loadLive(), { main: true, size });
  }
  return true;
}

export function makeInvestViews({ state, act }) {
  state.tab = { apex: 'radar', agentic: 'alloc', desk: 'analyze' };
  state.level = null; // what was last tapped on the market wall: a level, a day or a point ahead

  const select = (kind, id) => { state.sel = { kind, id }; state.level = null; act.redrawZone(); };
  const isSel = (kind, id) => { const m = current(); return !!m && m.kind === kind && m.sym === id; };

  // ---------- the selected name, as one model the wall and the desk both read ----------
  function apexModel(sym, d) {
    const q = d.bySym[sym] || null, pos = d.positions.filter(x => x.sym === sym).pop() || null;
    if (!q && !pos) return null;
    const lastRow = pos?.path?.[pos.path.length - 1];
    const inQ = d.qualified.some(x => x.sym === sym);
    const list = (pos && !inQ) || (pos && state.tab.apex === 'positions') ? d.positions.map(x => x.sym) : d.qualified.map(x => x.sym);
    return {
      kind: 'apex', brand: APEX, sym, name: q?.name || pos?.theme || '', q, pos, atr: q?.atr ?? null,
      entry: pos ? pos.entryPx : q.entry, stop: pos?.stop ?? q.stop, target: pos?.tp1 ?? q.tp1, zone: null,
      last: q?.last ?? lastRow?.[3] ?? null,
      lastNote: q?.last != null ? 'last trade in the scan' : lastRow ? `close on ${day(lastRow[0])}` : '',
      list: [...new Set(list)],
    };
  }
  function agenticModel(n, d) {
    return {
      kind: 'agentic', brand: AGENTIC, sym: n.ticker, name: n.sector || '', n, atr: null, pos: null, q: null,
      entry: null, zone: n.zoneLo != null && n.zoneHi != null ? [n.zoneLo, n.zoneHi] : null, stop: n.stop ?? null, target: n.target ?? null,
      last: n.spot, lastNote: n.spot != null ? `spot in the ${stamp(d.asOf)} target file` : '',
      list: d.names.map(x => x.ticker),
    };
  }
  function current() {
    const pd = live.paper.state === 'ok' ? live.paper.data : null, ad = live.agentic.state === 'ok' ? live.agentic.data : null;
    const sel = state.sel;
    if (sel?.kind === 'agentic' && ad) { const n = ad.names.find(x => x.ticker === sel.id); if (n) return agenticModel(n, ad); }
    if (pd) { const m = apexModel(sel?.kind === 'apex' ? sel.id : null, pd) || apexModel(pd.qualified[0]?.sym ?? pd.positions[0]?.sym, pd); if (m) return m; }
    if (ad?.names[0]) return agenticModel(ad.names[0], ad);
    return null;
  }
  const srcOf = m => (m?.kind === 'agentic' ? [live.agentic, 'agentic'] : [live.paper, 'paper']);

  function tabs(ctx, p, which, list, x, y, w, h, size, brand) {
    const gap = Math.round(size * 0.4), tw = (w - gap * (list.length - 1)) / list.length;
    list.forEach(([id, label], i) => {
      const bx = x + i * (tw + gap), rid = `tab-${which}-${id}`, on = state.tab[which] === id, hover = p.hoverId === rid;
      roundRect(ctx, bx, y, tw, h, h * 0.28); ctx.fillStyle = on ? brand.fg : hover ? C.line : C.face2; ctx.fill();
      if (!on) { ctx.strokeStyle = hover ? brand.fg : C.line; ctx.lineWidth = hover ? 4 : 2; ctx.stroke(); }
      text(ctx, label, bx + tw / 2, y + h / 2 + size * 0.35, { size, weight: 600, color: on ? brand.ink : C.ink, align: 'center', max: tw - 12 });
      p.region(rid, bx, y, tw, h, () => { state.tab[which] = id; act.redrawZone(); });
    });
  }
  function tiles(ctx, x, y, w, h, items, { label = 26, value = 88 } = {}) {
    const gap = 18, tw = (w - gap * (items.length - 1)) / items.length;
    items.forEach(([k, v, col], i) => {
      const tx = x + i * (tw + gap);
      roundRect(ctx, tx, y, tw, h, 20); ctx.fillStyle = C.white; ctx.fill();
      text(ctx, k.toUpperCase(), tx + 22, y + label * 1.7, { size: label, weight: 600, color: C.soft, max: tw - 40 });
      let vs = value; while (vs > 30 && width(ctx, String(v), vs, 600, true) > tw - 40) vs -= 4;
      text(ctx, String(v), tx + 22, y + h - (h - label * 1.7 - vs * 0.72) / 2 + 2, { size: vs, weight: 600, display: true, color: col || C.ink });
    });
  }

  // =====================================================================================================
  // HERO MARKET WALL — 2000 × 840 px on a 3.9 m curved screen 3.45 m away: 1 px ≈ 2 mm, body 46 px ≈ 1.5°
  // =====================================================================================================
  function drawHero(ctx, p) {
    const PAD = 56, W = p.W, H = p.H, m = current();
    if (!m) {
      text(ctx, 'MARKET WALL', PAD, 110, { size: 40, weight: 600, color: C.soft });
      srcState(ctx, p, live.paper, 'the paper scan', H / 2 - 40, 46);
      return;
    }
    const [src, key] = srcOf(m), B = m.brand;
    pill(ctx, `${B.label} · ${B.tag}`, PAD, 104, B.fg, B.bg, 34);
    stampTag(ctx, src, key, W - PAD - 96, 78, 32);

    // ---- left column: who it is and the few numbers that matter ----
    const colW = 548;
    let ss = 176; while (ss > 90 && width(ctx, m.sym, ss, 600, true) > colW) ss -= 8;
    text(ctx, m.sym, PAD - 4, 268, { size: ss, weight: 600, display: true });
    text(ctx, m.name, PAD, 322, { size: 38, color: C.soft, max: colW });
    text(ctx, m.kind === 'agentic' ? 'SPOT' : 'LAST', PAD, 400, { size: 34, weight: 600, color: C.soft });
    let ls = 112; const lastS = usd(m.last); while (ls > 60 && width(ctx, lastS, ls, 600, true) > colW) ls -= 6;
    text(ctx, lastS, PAD - 2, 502, { size: ls, weight: 600, display: true, color: C.lamp });
    text(ctx, m.lastNote, PAD, 548, { size: 30, color: C.soft, max: colW });

    const ref = m.entry ?? m.last ?? (m.zone ? (m.zone[0] + m.zone[1]) / 2 : null); // % are measured from here
    const from = m.pos || m.kind === 'agentic' ? m.last : m.entry;
    const toT = chg(m.target, from), toS = chg(m.stop, from);
    const rr = m.q?.rr ?? (toT != null && toS != null && toS < 0 ? toT / -toS : null);
    const stats = m.pos
      ? [['Since entry', pct(chg(m.last, m.entry)), tone(chg(m.last, m.entry))], ['To target', pct(toT), UP], ['To stop', pct(toS), DOWN]]
      : m.kind === 'agentic'
        ? [['Target weight', m.n.weightPct == null ? '–' : `${Number(m.n.weightPct).toFixed(1)}%`, B.fg], ['To target', pct(toT), UP], ['To stop', pct(toS), DOWN]]
        : [['To target', pct(toT), UP], ['To stop', pct(toS), DOWN], ['Reward / risk', rr == null ? '–' : `${rr.toFixed(1)}×`, C.ink]];
    stats.forEach(([k, v, col], i) => {
      const y = 634 + i * 72;
      ctx.fillStyle = C.line; ctx.fillRect(PAD, y - 52, colW, 2);
      text(ctx, k, PAD, y, { size: 38, color: C.soft });
      text(ctx, v, PAD + colW, y + 2, { size: 50, weight: 600, display: true, color: col, align: 'right' });
    });

    // ---- the chart: price levels as lines, risk and reward as zones, whatever real prices exist as bars ----
    const cx0 = 664, cx1 = W - PAD, cy0 = 132, cy1 = 716, TAGW = 372;
    roundRect(ctx, cx0, cy0, cx1 - cx0, cy1 - cy0, 26); ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fill();
    ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
    const x0 = cx0 + 28, x1 = cx1 - TAGW - 28, y0 = cy0 + 110, y1 = cy1 - 64;
    const path = m.pos?.path || null;
    const vals = [m.stop, m.target, m.entry, m.last, ...(m.zone || []), ...(path ? path.flatMap(r => [r[1], r[2], r[3]]) : [])].filter(v => v != null && Number.isFinite(v));
    if (vals.length < 2) { text(ctx, 'No price levels are published for this name.', (cx0 + cx1) / 2, (cy0 + cy1) / 2, { size: 44, color: C.soft, align: 'center' }); }
    else {
      const vlo = Math.min(...vals), vhi = Math.max(...vals), padV = (vhi - vlo || 1) * 0.07;
      const lo = vlo - padV, span = vhi - vlo + padV * 2;
      const Y = v => y1 - (y1 - y0) * (v - lo) / span;
      const eLo = m.zone ? m.zone[0] : m.entry, eHi = m.zone ? m.zone[1] : m.entry;
      ctx.save(); ctx.beginPath(); ctx.rect(cx0 + 4, cy0 + 4, cx1 - cx0 - TAGW - 8, cy1 - cy0 - 8); ctx.clip();
      if (m.stop != null && eLo != null) { ctx.fillStyle = 'rgba(255,110,100,0.13)'; ctx.fillRect(x0, Y(eLo), x1 - x0, Y(m.stop) - Y(eLo)); }
      if (m.target != null && eHi != null) { ctx.fillStyle = 'rgba(80,220,160,0.12)'; ctx.fillRect(x0, Y(m.target), x1 - x0, Y(eHi) - Y(m.target)); }
      if (m.zone) { ctx.fillStyle = 'rgba(106,168,255,0.30)'; ctx.fillRect(x0, Y(eHi), x1 - x0, Math.max(6, Y(eLo) - Y(eHi))); }

      const readout = { a: null, b: null }; // filled by whatever is selected
      if (path) {
        // paper position: one bar per session since entry (open → close, wick down to the low), on a 30-session hold
        const HOLD = 30, sw = (x1 - x0) / HOLD;
        path.forEach((r, i) => {
          const bx = x0 + i * sw, up = r[3] >= r[1], col = up ? UP : DOWN, on = state.level === 'd' + i;
          if (on) { ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(bx, y0 - 40, sw, y1 - y0 + 60); readout.a = `${day(r[0])} · close ${usd(r[3])}`; readout.b = `open ${usd(r[1])} · low ${usd(r[2])} · ${pct(chg(r[3], m.entry))} since entry`; }
          ctx.fillStyle = col; ctx.fillRect(bx + sw / 2 - 2.5, Math.min(Y(r[1]), Y(r[3])), 5, Y(r[2]) - Math.min(Y(r[1]), Y(r[3])));
          const top = Math.min(Y(r[1]), Y(r[3])), bh = Math.max(6, Math.abs(Y(r[1]) - Y(r[3])));
          roundRect(ctx, bx + sw * 0.16, top, sw * 0.68, bh, 4); ctx.fill();
        });
        ctx.setLineDash([6, 10]); ctx.strokeStyle = C.soft; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x0 + path.length * sw + 6, y0 - 30); ctx.lineTo(x0 + path.length * sw + 6, y1 + 16); ctx.stroke(); ctx.setLineDash([]);
        text(ctx, `ENTERED ${day(m.pos.entryDate).toUpperCase()}`, x0, cy1 - 20, { size: 28, weight: 600, color: C.soft });
        text(ctx, `SESSION ${path.length} OF ${HOLD}`, x1, cy1 - 20, { size: 28, weight: 600, color: C.soft, align: 'right' });
      } else if (m.atr && m.last != null) {
        // candidate: no price history is published, so show where the price is now and how far it typically travels
        const N = 20, xn = x0 + 70, X = d => xn + (x1 - 30 - xn) * d / N;
        ctx.beginPath(); ctx.moveTo(xn, Y(m.last));
        for (let d = 0; d <= N; d += 0.5) ctx.lineTo(X(d), Y(m.last + m.atr * Math.sqrt(d)));
        for (let d = N; d >= 0; d -= 0.5) ctx.lineTo(X(d), Y(m.last - m.atr * Math.sqrt(d)));
        ctx.closePath(); ctx.fillStyle = 'rgba(255,180,84,0.13)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,180,84,0.55)'; ctx.lineWidth = 3; ctx.stroke();
        for (const d of [5, 10, 15, 20]) {
          const on = state.level === 'a' + d;
          ctx.fillStyle = on ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.05)'; ctx.fillRect(X(d) - 3, y0 - 30, 6, y1 - y0 + 46);
          if (on) { const r = m.atr * Math.sqrt(d); readout.a = `${d} sessions ahead: ${usd(m.last - r)} to ${usd(m.last + r)}`; readout.b = `typical range from ATR ${usd(m.atr)} a day · not a forecast`; }
        }
        ctx.beginPath(); ctx.arc(xn, Y(m.last), 13, 0, Math.PI * 2); ctx.fillStyle = C.lamp; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = C.face; ctx.stroke();
      } else if (m.last != null) {
        ctx.beginPath(); ctx.arc(x0 + 70, Y(m.last), 13, 0, Math.PI * 2); ctx.fillStyle = C.lamp; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = C.face; ctx.stroke();
      }
      ctx.restore();
      if (!path && m.atr && m.last != null) {
        const N = 20, xn = x0 + 70, X = d => xn + (x1 - 30 - xn) * d / N;
        text(ctx, 'NOW', xn, cy1 - 20, { size: 28, weight: 600, color: C.soft, align: 'center' });
        for (const d of [5, 10, 15, 20]) {
          text(ctx, String(d), X(d), cy1 - 20, { size: 28, weight: 600, color: state.level === 'a' + d ? C.ink : C.soft, align: 'center' });
          p.region('a' + d, X(d) - 60, y0 - 40, 120, cy1 - y0 + 30, () => { state.level = state.level === 'a' + d ? null : 'a' + d; act.redrawZone(); });
        }
      }
      if (path) {
        const sw = (x1 - x0) / 30;
        path.forEach((r, i) => p.region('d' + i, x0 + i * sw - 12, y0 - 40, sw + 24, cy1 - y0 + 30, () => { state.level = state.level === 'd' + i ? null : 'd' + i; act.redrawZone(); }));
      }

      // level lines and their tags; tags are nudged apart so close prices (entry and last) never overlap
      const levels = [
        m.target != null && { k: 'target', label: 'TARGET', v: m.target, s: px(m.target), col: UP, note: `${pct(chg(m.target, ref))} from ${m.entry != null ? 'entry' : 'spot'}${m.q?.tp1Basis ? ' · ' + m.q.tp1Basis : ''}` },
        m.zone && { k: 'zone', label: 'ENTRY', v: (m.zone[0] + m.zone[1]) / 2, s: `${zr(m.zone[0])}–${zr(m.zone[1])}`, col: ZONE, note: m.last == null ? '' : m.last > m.zone[1] ? `spot is ${pct(chg(m.last, m.zone[1]))} above the zone` : m.last < m.zone[0] ? `spot is ${pct(chg(m.last, m.zone[0]))} below the zone` : 'spot is inside the zone' },
        m.entry != null && { k: 'entry', label: 'ENTRY', v: m.entry, s: px(m.entry), col: C.ink, note: m.pos ? `filled at the open on ${day(m.pos.entryDate)} (paper)` : `${m.q?.entryType || ''} order in the paper plan`.trim() },
        m.last != null && { k: 'last', label: m.kind === 'agentic' ? 'SPOT' : 'LAST', v: m.last, s: px(m.last), col: C.lamp, dash: true, note: m.lastNote },
        m.stop != null && { k: 'stop', label: 'STOP', v: m.stop, s: px(m.stop), col: DOWN, note: `${pct(chg(m.stop, ref))} from ${m.entry != null ? 'entry' : 'spot'}${m.q?.stopBasis ? ' · ' + m.q.stopBasis.replace(/x/g, '×') : ''}` },
      ].filter(Boolean).sort((a, b) => Y(a.v) - Y(b.v));
      const TH = 82, tx = cx1 - TAGW;
      levels.forEach(l => { l.ty = Y(l.v); });
      for (let i = 1; i < levels.length; i++) levels[i].ty = Math.max(levels[i].ty, levels[i - 1].ty + TH + 8);
      const over = levels.length ? levels[levels.length - 1].ty + TH / 2 - (cy1 - 14) : 0;
      if (over > 0) { levels[levels.length - 1].ty -= over; for (let i = levels.length - 2; i >= 0; i--) levels[i].ty = Math.min(levels[i].ty, levels[i + 1].ty - TH - 8); }
      for (const l of levels) {
        const id = 'lv-' + l.k, on = state.level === l.k, hover = p.hoverId === id, ly = Y(l.v);
        ctx.strokeStyle = l.col; ctx.lineWidth = on ? 7 : 4; ctx.globalAlpha = l.k === 'zone' ? 0 : 1;
        if (l.dash) ctx.setLineDash([18, 12]);
        ctx.beginPath(); ctx.moveTo(x0, ly); ctx.lineTo(x1, ly); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
        ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x1, ly); ctx.lineTo(tx + 6, l.ty); ctx.stroke();
        roundRect(ctx, tx, l.ty - TH / 2, TAGW - 18, TH, 16); ctx.fillStyle = on ? l.col : 'rgba(11,18,34,0.92)'; ctx.fill();
        ctx.strokeStyle = l.col; ctx.lineWidth = hover || on ? 6 : 3; ctx.stroke();
        text(ctx, l.label, tx + 20, l.ty + 11, { size: 30, weight: 600, color: on ? C.face : l.col });
        let vs = 48; while (vs > 30 && width(ctx, l.s, vs, 600, true) > TAGW - 84 - width(ctx, l.label, 30, 600)) vs -= 2;
        text(ctx, l.s, tx + TAGW - 36, l.ty + 16, { size: vs, weight: 600, display: true, color: on ? C.face : C.ink, align: 'right' });
        p.region(id, tx - 10, l.ty - TH / 2 - 4, TAGW, TH + 8, () => { state.level = on ? null : l.k; act.redrawZone(); });
        if (on) { readout.a = l.k === 'zone' ? `Entry zone ${l.s}` : `${l.label[0]}${l.label.slice(1).toLowerCase()} ${usd(l.v)}`; readout.b = l.note; }
      }
      // the readout: what you last tapped, in words
      if (readout.a) {
        text(ctx, readout.a, x0, cy0 + 58, { size: 46, weight: 600, display: true, max: x1 - x0 });
        text(ctx, readout.b || '', x0, cy0 + 100, { size: 32, color: C.soft, max: x1 - x0 });
      } else {
        text(ctx, path ? 'Daily bars since entry · open, low, close' : m.atr ? 'Price levels · typical 20-session range' : 'Price levels from the target file', x0, cy0 + 58, { size: 40, weight: 600, color: C.ink, max: x1 - x0 });
        text(ctx, 'Pinch a tag or a point on the chart to read it', x0, cy0 + 100, { size: 32, color: C.soft, max: x1 - x0 });
      }
    }

    // ---- bottom strip: what this is, and step through the list ----
    const note = m.kind === 'agentic' ? 'Real account targets only.'
      : m.pos ? 'Paper position. Not a real order.' : 'Paper only. No price history is published yet.';
    const i = m.list.indexOf(m.sym), n = m.list.length, bw = 132, bh = 88, by = H - 26 - bh;
    text(ctx, note, cx0, by + 56, { size: 32, color: C.soft, max: cx1 - cx0 - bw * 2 - 250 });
    const step = d => () => select(m.kind, m.list[(i + d + n) % n]);
    if (n > 1) {
      p.button('next', cx1 - bw, by, bw, bh, '›', step(1), { size: 64 });
      p.button('prev', cx1 - bw * 2 - 190, by, bw, bh, '‹', step(-1), { size: 64 });
      text(ctx, `${i + 1} / ${n}`, cx1 - bw - 95, by + 58, { size: 40, weight: 600, color: C.soft, align: 'center' });
    }
  }

  // =====================================================================================================
  // SIDE PANELS — 1200 × 1200 px on a 1.9 m screen 2.7 m away: 1 px ≈ 1.6 mm, body 46 px ≈ 1.5°, labels 34 px
  // =====================================================================================================
  const SP = 48;
  function sideHeader(ctx, p, B, src, key, tabList, which) {
    text(ctx, B.label, SP - 3, 132, { size: 80, weight: 600, display: true, color: B.fg });
    pill(ctx, B.tag, SP + width(ctx, B.label, 80, 600, true) + 24, 124, B.fg, B.bg, 30);
    stampTag(ctx, src, key, p.W - SP, 150, 28);
    ctx.fillStyle = B.fg; ctx.globalAlpha = 0.7; ctx.fillRect(SP, 166, p.W - SP * 2, 4); ctx.globalAlpha = 1;
    tabs(ctx, p, which, tabList, SP, 190, p.W - SP * 2, 92, 36, B);
  }
  function bigNumber(ctx, value, lines, y, col = C.ink) {
    text(ctx, value, SP - 4, y, { size: 150, weight: 600, display: true, color: col });
    const x = SP + width(ctx, value, 150, 600, true) + 28;
    text(ctx, lines[0], x, y - 62, { size: 46, weight: 600, max: 1200 - SP - x });
    if (lines[1]) text(ctx, lines[1], x, y - 12, { size: 36, color: C.soft, max: 1200 - SP - x });
  }
  function rowBox(ctx, p, id, y, h, on, B, action) {
    const hover = p.hoverId === id;
    roundRect(ctx, SP, y, p.W - SP * 2, h - 10, 18); ctx.fillStyle = on || hover ? C.face2 : C.white; ctx.fill();
    if (on || hover) { ctx.strokeStyle = on ? B.fg : C.lamp; ctx.lineWidth = on ? 5 : 3; ctx.stroke(); }
    p.region(id, SP, y, p.W - SP * 2, h - 10, action);
  }
  // one horizontal range: stop on the left, target on the right, entry (or its zone) marked, the price as a dot
  function rangeBar(ctx, x, y, w, { stop, target, eLo, eHi, last }) {
    if (stop == null || target == null || target === stop) return;
    const X = v => x + w * Math.max(0, Math.min(1, (v - stop) / (target - stop)));
    if (eLo != null) {
      ctx.fillStyle = 'rgba(255,110,100,0.30)'; ctx.fillRect(x, y - 9, X(eLo) - x, 18);
      ctx.fillStyle = 'rgba(80,220,160,0.28)'; ctx.fillRect(X(eHi), y - 9, x + w - X(eHi), 18);
      if (eHi > eLo) { ctx.fillStyle = ZONE; ctx.fillRect(X(eLo), y - 9, Math.max(4, X(eHi) - X(eLo)), 18); }
      else { ctx.fillStyle = C.ink; ctx.fillRect(X(eLo) - 2, y - 20, 4, 40); }
    } else { ctx.fillStyle = C.line; ctx.fillRect(x, y - 9, w, 18); }
    ctx.fillStyle = DOWN; ctx.fillRect(x - 3, y - 22, 6, 44); ctx.fillStyle = UP; ctx.fillRect(x + w - 3, y - 22, 6, 44);
    if (last != null) { ctx.beginPath(); ctx.arc(X(last), y, 13, 0, Math.PI * 2); ctx.fillStyle = C.lamp; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = C.face; ctx.stroke(); }
  }

  // ---------- Apex (paper) ----------
  function drawApex(ctx, p) {
    const s = live.paper, W = p.W;
    sideHeader(ctx, p, APEX, s, 'paper', [['perf', 'Performance'], ['positions', 'Positions'], ['radar', 'Buy radar'], ['risk', 'Risk']], 'apex');
    if (srcState(ctx, p, s, 'the paper scan', 560, 46)) return;
    const d = s.data, tab = state.tab.apex, lastOf = sym => d.bySym[sym]?.last ?? null;

    if (tab === 'radar') {
      bigNumber(ctx, String(d.qualifiedCount), ['qualified today', `of ${Number(d.scanned ?? 0).toLocaleString()} stocks scanned`], 450);
      text(ctx, 'TOP 5 BY SCORE', SP, 528, { size: 30, weight: 600, color: C.soft });
      text(ctx, 'REWARD / RISK', W - SP, 528, { size: 30, weight: 600, color: C.soft, align: 'right' });
      d.qualified.slice(0, 5).forEach((q, i) => {
        const y = 548 + i * 112;
        rowBox(ctx, p, 'radar-' + q.sym, y, 112, isSel('apex', q.sym), APEX, () => select('apex', q.sym));
        text(ctx, String(q.rank ?? i + 1), SP + 24, y + 66, { size: 36, color: C.soft });
        text(ctx, q.sym, SP + 84, y + 70, { size: 60, weight: 600, display: true });
        text(ctx, `${q.setupLabel || ''} · score ${Number(q.composite).toFixed(1)}`, SP + 360, y + 66, { size: 36, color: C.soft, max: 420 });
        text(ctx, q.rr == null ? '–' : `${Number(q.rr).toFixed(1)}×`, W - SP - 24, y + 70, { size: 58, weight: 600, display: true, align: 'right', color: q.rr >= 2 ? UP : C.ink });
      });
      text(ctx, 'Pinch a name and the market wall follows it.', SP, 1152, { size: 32, color: C.soft });
    }

    if (tab === 'positions') {
      const pos = d.positions.slice(-8);
      if (!pos.length) { text(ctx, 'No paper positions yet.', W / 2, 600, { size: 46, color: C.soft, align: 'center' }); return; }
      bigNumber(ctx, String(d.positions.length), ['paper positions', `${d.cohortCount} Monday cohorts · 30-session hold`], 450);
      text(ctx, 'STOP', SP + 300, 524, { size: 28, weight: 600, color: DOWN, align: 'center' });
      text(ctx, 'TARGET', SP + 780, 524, { size: 28, weight: 600, color: UP, align: 'center' });
      text(ctx, 'SINCE ENTRY', W - SP, 524, { size: 28, weight: 600, color: C.soft, align: 'right' });
      const rh = Math.min(100, 620 / pos.length);
      pos.forEach((k, i) => {
        const y = 540 + i * rh, last = lastOf(k.sym) ?? k.path?.[k.path.length - 1]?.[3] ?? null, ch = chg(last, k.entryPx);
        rowBox(ctx, p, 'pos-' + k.sym + i, y, rh, isSel('apex', k.sym), APEX, () => select('apex', k.sym));
        text(ctx, k.sym, SP + 22, y + rh / 2 + 12, { size: 50, weight: 600, display: true, max: 230 });
        rangeBar(ctx, SP + 300, y + rh / 2 - 5, 480, { stop: k.stop, target: k.tp1, eLo: k.entryPx, eHi: k.entryPx, last });
        text(ctx, pct(ch), W - SP - 22, y + rh / 2 + 12, { size: 46, weight: 600, display: true, color: tone(ch), align: 'right' });
      });
    }

    if (tab === 'perf') {
      const mk = d.marks.slice(-6), m5 = d.metrics5;
      if (!mk.length || !m5) { text(ctx, 'No 5-session results yet.', W / 2, 600, { size: 46, color: C.soft, align: 'center' }); return; }
      const a = m5.avgAlpha;
      bigNumber(ctx, `${a > 0 ? '+' : a < 0 ? '−' : ''}${Math.abs(a).toFixed(1)}`, ['points vs SPY, on average', `5 sessions after entry · ${Math.round(m5.hit * m5.n)} of ${m5.n} beat SPY`], 450, tone(a));
      // one bar per name: its 5-session return; the white line is SPY over the same days
      const x0 = SP + 20, x1 = W - SP - 20, yb = 1010, yt = 590;
      const hi = Math.max(1, ...mk.flatMap(k => [k.ret, k.spyRet])), lo = Math.min(0, ...mk.flatMap(k => [k.ret, k.spyRet]));
      const Y = v => yb - (yb - yt) * (v - lo) / (hi - lo), gw = (x1 - x0) / mk.length, bw = Math.min(150, gw * 0.56);
      ctx.fillStyle = C.soft; ctx.fillRect(x0 - 20, Y(0), x1 - x0 + 40, 3);
      mk.forEach((k, i) => {
        const cx = x0 + gw * (i + 0.5), id = 'mk-' + i, on = isSel('apex', k.sym), hover = p.hoverId === id;
        roundRect(ctx, cx - bw / 2, Math.min(Y(k.ret), Y(0)), bw, Math.max(6, Math.abs(Y(k.ret) - Y(0))), 10); ctx.fillStyle = tone(k.ret); ctx.globalAlpha = on || hover ? 1 : 0.8; ctx.fill(); ctx.globalAlpha = 1;
        if (on || hover) { ctx.strokeStyle = C.ink; ctx.lineWidth = 5; ctx.stroke(); }
        ctx.fillStyle = C.ink; ctx.fillRect(cx - bw / 2 - 16, Y(k.spyRet) - 3, bw + 32, 6);
        text(ctx, pct(k.ret), cx, Math.min(Y(k.ret), Y(0)) - 18, { size: 44, weight: 600, display: true, align: 'center', color: tone(k.ret) });
        text(ctx, k.sym, cx, yb + 62, { size: 46, weight: 600, display: true, align: 'center' });
        p.region(id, cx - gw / 2, yt - 70, gw, yb - yt + 150, () => select('apex', k.sym));
      });
      ctx.fillStyle = C.ink; ctx.fillRect(SP, 1132, 56, 6);
      text(ctx, `SPY over the same days · ${d.cohortCount} cohorts so far, too few to judge`, SP + 72, 1146, { size: 32, color: C.soft, max: W - SP * 2 - 72 });
    }

    if (tab === 'risk') {
      const b = d.batch;
      if (!b?.picks?.length) { text(ctx, 'No indicative batch in this scan.', W / 2, 600, { size: 46, color: C.soft, align: 'center' }); return; }
      bigNumber(ctx, `${Math.round(b.cashPct)}%`, ['cash', 'if the paper batch were picked today'], 450);
      const segs = [...b.picks.map(k => [k.sym, k.weightPct]), ['Cash', b.cashPct]], tot = segs.reduce((t, k) => t + (k[1] || 0), 0) || 1;
      let x = SP; const bw = W - SP * 2;
      segs.forEach(([sym, w], i) => {
        const sw = bw * w / tot, cash = sym === 'Cash', id = 'seg-' + sym, on = !cash && isSel('apex', sym);
        roundRect(ctx, x, 540, sw - 8, 120, 14); ctx.fillStyle = cash ? C.line : APEX.fg; ctx.globalAlpha = cash ? 1 : on ? 1 : 0.55 + 0.1 * (i % 2); ctx.fill(); ctx.globalAlpha = 1;
        if (on) { ctx.strokeStyle = C.ink; ctx.lineWidth = 5; ctx.stroke(); }
        text(ctx, sym, x + (sw - 8) / 2, 614, { size: 40, weight: 600, display: true, color: cash ? C.ink : APEX.ink, align: 'center', max: sw - 20 });
        text(ctx, `${Math.round(w)}%`, x + (sw - 8) / 2, 712, { size: 38, weight: 600, color: C.soft, align: 'center' });
        if (!cash) p.region(id, x, 540, sw - 8, 180, () => select('apex', sym));
        x += sw;
      });
      const risks = b.picks.map(k => chg(d.bySym[k.sym]?.stop, d.bySym[k.sym]?.entry)).filter(v => v != null);
      const big = [...b.picks].sort((u, v) => v.weightPct - u.weightPct)[0];
      const rows = [
        ['Tech share of the batch', d.techBatchPct == null ? '–' : `${Number(d.techBatchPct).toFixed(0)}%`, 'rule: 40% max', d.techBatchPct > 40 ? DOWN : C.ink],
        ['Average drop to the stop', risks.length ? pct(risks.reduce((t, v) => t + v, 0) / risks.length) : '–', 'per name, from entry', DOWN],
        ['Largest position', `${big.sym} ${Math.round(big.weightPct)}%`, 'sized by volatility', C.ink],
      ];
      rows.forEach(([k, v, sub, col], i) => {
        const y = 830 + i * 104;
        ctx.fillStyle = C.line; ctx.fillRect(SP, y - 66, W - SP * 2, 2);
        text(ctx, k, SP, y - 8, { size: 42, weight: 500 });
        text(ctx, sub, SP, y + 28, { size: 30, color: C.soft });
        text(ctx, v, W - SP, y + 10, { size: 60, weight: 600, display: true, color: col, align: 'right' });
      });
      text(ctx, 'Margin is not in the published paper file.', SP, 1152, { size: 32, color: C.soft });
    }
  }

  // ---------- Agentic (real account: published targets and weights only) ----------
  function drawLocked(ctx, p, what) {
    const cx = p.W / 2, y = 470, B = AGENTIC;
    ctx.strokeStyle = B.fg; ctx.lineWidth = 16; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, y, 62, Math.PI, 0); ctx.lineTo(cx + 62, y + 50); ctx.moveTo(cx - 62, y); ctx.lineTo(cx - 62, y + 50); ctx.stroke(); ctx.lineCap = 'butt';
    roundRect(ctx, cx - 104, y + 50, 208, 156, 26); ctx.fillStyle = B.fg; ctx.fill();
    ctx.fillStyle = B.ink; ctx.beginPath(); ctx.arc(cx, y + 112, 20, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(cx - 8, y + 112, 16, 54);
    text(ctx, `${what} is locked`, cx, 790, { size: 68, weight: 600, display: true, align: 'center', max: p.W - SP * 2 });
    let ty = wrap(ctx, 'It will show here only from an encrypted file, opened with your passphrase inside the headset.', cx, 870, p.W - SP * 4, { size: 42, align: 'center', lineH: 1.35 });
    wrap(ctx, 'That file is not set up yet. Until it is, this room shows published targets and weights only.', cx, ty + 24, p.W - SP * 4, { size: 36, color: C.soft, align: 'center', lineH: 1.35 });
  }
  function drawAgentic(ctx, p) {
    const s = live.agentic, W = p.W, B = AGENTIC;
    sideHeader(ctx, p, B, s, 'agentic', [['alloc', 'Allocation'], ['targets', 'Targets'], ['perf', 'Performance'], ['activity', 'Activity']], 'agentic');
    const tab = state.tab.agentic;
    if (tab === 'perf') return drawLocked(ctx, p, 'Performance');
    if (tab === 'activity') return drawLocked(ctx, p, 'Trade activity');
    if (srcState(ctx, p, s, 'Agentic targets', 560, 46)) return;
    const d = s.data, names = d.names.filter(n => n.weightPct > 0);
    if (!names.length) { text(ctx, 'No target weights in this file.', W / 2, 600, { size: 46, color: C.soft, align: 'center' }); return; }

    if (tab === 'alloc') {
      const TOP = 6, slices = names.slice(0, TOP).map(n => [n.ticker, n.weightPct]);
      const rest = names.slice(TOP).reduce((t, n) => t + n.weightPct, 0);
      if (rest > 0) slices.push([`${names.length - TOP} more`, rest]);
      const used = slices.reduce((t, x) => t + x[1], 0), free = Math.max(0, 100 - used);
      if (free > 0.05) slices.push(['Unallocated', free]);
      const tot = Math.max(100, used), cx = SP + 250, cy = 640, R = 250, r0 = 156;
      let a = -Math.PI / 2;
      const col = (name, i) => (name === 'Unallocated' ? C.line : / more$/.test(name) ? '#5d6b8c' : C.series[i % C.series.length]);
      slices.forEach(([name, w], i) => {
        const da = Math.PI * 2 * w / tot, plain = name === 'Unallocated' || / more$/.test(name), on = !plain && (isSel('agentic', name) || p.hoverId === 'don-' + name);
        ctx.beginPath(); ctx.arc(cx, cy, on ? R + 16 : R, a + 0.014, a + da - 0.014); ctx.arc(cx, cy, r0, a + da - 0.014, a + 0.014, true); ctx.closePath();
        ctx.fillStyle = col(name, i); ctx.fill();
        a += da;
      });
      text(ctx, String(names.length), cx, cy + 22, { size: 130, weight: 600, display: true, align: 'center' });
      text(ctx, 'names', cx, cy + 72, { size: 38, color: C.soft, align: 'center' });
      const lx = SP + 580, lh = Math.min(92, 640 / slices.length);
      slices.forEach(([name, w], i) => {
        const y = 320 + i * lh, id = 'don-' + name, plain = name === 'Unallocated' || / more$/.test(name), on = !plain && isSel('agentic', name), hover = !plain && p.hoverId === id;
        if (on || hover) { roundRect(ctx, lx - 16, y + 4, W - SP - lx + 16, lh - 8, 14); ctx.fillStyle = C.face2; ctx.fill(); ctx.strokeStyle = on ? B.fg : C.lamp; ctx.lineWidth = on ? 5 : 3; ctx.stroke(); }
        roundRect(ctx, lx, y + lh / 2 - 17, 34, 34, 8); ctx.fillStyle = col(name, i); ctx.fill();
        text(ctx, name, lx + 52, y + lh / 2 + 16, { size: plain ? 38 : 48, weight: 600, display: !plain, color: plain ? C.soft : C.ink, max: 250 });
        text(ctx, `${Number(w).toFixed(1)}%`, W - SP - 16, y + lh / 2 + 16, { size: 46, weight: 600, display: true, align: 'right', color: plain ? C.soft : C.ink });
        if (!plain) p.region(id, lx - 16, y + 4, W - SP - lx + 16, lh - 8, () => select('agentic', name));
      });
      const big = names[0];
      tiles(ctx, SP, 980, W - SP * 2, 172, [
        ['Largest target', `${big.ticker} ${Number(big.weightPct).toFixed(1)}%`],
        ['Megacap tech', d.megacapPct == null ? '–' : `${Number(d.megacapPct).toFixed(0)}%`],
        ['Index core', d.indexPct == null ? '–' : `${Number(d.indexPct).toFixed(1)}%`],
      ], { label: 30, value: 64 });
    }

    if (tab === 'targets') {
      text(ctx, 'STOP', SP + 330, 336, { size: 28, weight: 600, color: DOWN, align: 'center' });
      text(ctx, 'ENTRY ZONE · SPOT', SP + 560, 336, { size: 28, weight: 600, color: C.soft, align: 'center' });
      text(ctx, 'TARGET', SP + 790, 336, { size: 28, weight: 600, color: UP, align: 'center' });
      text(ctx, 'TO TARGET', W - SP, 336, { size: 28, weight: 600, color: C.soft, align: 'right' });
      names.slice(0, 6).forEach((n, i) => {
        const y = 356 + i * 128;
        rowBox(ctx, p, 'tg-' + n.ticker, y, 128, isSel('agentic', n.ticker), B, () => select('agentic', n.ticker));
        text(ctx, n.ticker, SP + 22, y + 64, { size: 56, weight: 600, display: true, max: 250 });
        text(ctx, `${Number(n.weightPct).toFixed(1)}% target`, SP + 22, y + 102, { size: 30, color: C.soft });
        rangeBar(ctx, SP + 330, y + 58, 460, { stop: n.stop, target: n.target, eLo: n.zoneLo, eHi: n.zoneHi, last: n.spot });
        const up = chg(n.target, n.spot);
        text(ctx, pct(up, 0), W - SP - 22, y + 76, { size: 54, weight: 600, display: true, color: up == null ? C.soft : UP, align: 'right' });
      });
      text(ctx, `Top 6 of ${names.length} by weight. Pinch a name and the wall follows.`, SP, 1152, { size: 32, color: C.soft });
    }
  }

  // =====================================================================================================
  // RESEARCH DESK — 1400 × 700 px on a 1 m screen 0.8 m away: 1 px ≈ 0.7 mm, body 30 px ≈ 1.5°, labels 24 px
  // =====================================================================================================
  function drawDesk(ctx, p) {
    const PAD = 40, W = p.W, H = p.H, m = current();
    if (!m) { text(ctx, 'RESEARCH DESK', PAD, 110, { size: 28, weight: 600, color: C.soft }); srcState(ctx, p, live.paper, 'the paper scan', 320, 34); return; }
    const B = m.brand;
    pill(ctx, `${B.label} · ${B.tag}`, PAD, 76, B.fg, B.bg, 24);
    let ss = 92; while (ss > 56 && width(ctx, m.sym, ss, 600, true) > 300) ss -= 6;
    text(ctx, m.sym, PAD - 2, 176, { size: ss, weight: 600, display: true });
    text(ctx, m.name, PAD + width(ctx, m.sym, ss, 600, true) + 22, 172, { size: 30, color: C.soft, max: 560 - width(ctx, m.sym, ss, 600, true) - 22 });
    tabs(ctx, p, 'desk', [['analyze', 'Analyze'], ['research', 'Research'], ['trades', 'Paper trades']], 620, 104, W - PAD - 620, 84, 32, B);
    ctx.fillStyle = B.fg; ctx.globalAlpha = 0.7; ctx.fillRect(PAD, 210, W - PAD * 2, 3); ctx.globalAlpha = 1;
    const tab = state.tab.desk, cw = W - PAD * 2, ty = 238, th = 220, q = m.q, n = m.n;
    const T = { label: 26, value: 88 };

    if (tab === 'analyze' && m.kind === 'apex') {
      if (!q) { wrap(ctx, 'This name is in a paper cohort but not in today\'s scan, so it has no fresh scores.', PAD, 320, cw, { size: 34 }); return; }
      tiles(ctx, PAD, ty, cw, th, [['Score', Number(q.composite).toFixed(1)], ['Momentum', Number(q.momentum).toFixed(1)], ['Fundamental', Number(q.fundamental).toFixed(1)], ['RSI', q.rsi == null ? '–' : Math.round(q.rsi)]], T);
      let y = wrap(ctx, `${q.setupLabel ? q.setupLabel[0].toUpperCase() + q.setupLabel.slice(1) : 'Setup'} setup, ranked ${q.rank} today. Scores are out of 10.`, PAD, ty + th + 62, cw, { size: 34, weight: 500 });
      if (q.statusReason) wrap(ctx, q.statusReason[0].toUpperCase() + q.statusReason.slice(1) + '.', PAD, y + 12, cw, { size: 30, color: C.soft });
    }
    if (tab === 'analyze' && m.kind === 'agentic') {
      tiles(ctx, PAD, ty, cw, th, [['Target weight', n.weightPct == null ? '–' : `${Number(n.weightPct).toFixed(1)}%`, B.fg], ['Entry zone', m.zone ? `${zr(m.zone[0])}–${zr(m.zone[1])}` : '–'], ['Stop', usd(n.stop), DOWN], ['Target', usd(n.target), UP]], T);
      const dr = Array.isArray(n.drivers) && n.drivers.length ? `Driven by ${n.drivers.join(', ')}.` : '';
      let y = wrap(ctx, [dr, n.phaseOut ? 'Being phased out: held one more cycle, then dropped.' : ''].filter(Boolean).join(' ') || 'No driver notes in the target file.', PAD, ty + th + 62, cw, { size: 34, weight: 500 });
      wrap(ctx, 'Targets only. The real account\'s positions and fills are not shown here.', PAD, y + 12, cw, { size: 30, color: C.soft });
    }
    if (tab === 'research' && m.kind === 'apex') {
      if (!q) { wrap(ctx, 'No research fields for this name in today\'s scan.', PAD, 320, cw, { size: 34 }); return; }
      tiles(ctx, PAD, ty, cw, th, [['Revenue growth', q.revGrowthPct == null ? '–' : `${Math.round(q.revGrowthPct)}%`, q.revGrowthPct > 0 ? UP : DOWN], [`P/E ${q.peType || ''}`.trim(), q.pe == null ? '–' : Number(q.pe).toFixed(1)], ['Market cap', q.marketCapB == null ? '–' : `$${Number(q.marketCapB).toFixed(1)}B`], ['Next earnings', q.earningsDate ? day(q.earningsDate) : '–']], T);
      wrap(ctx, `${q.sector || ''}. Volume is ${q.relVol == null ? '–' : Number(q.relVol).toFixed(2) + '×'} its average; up ${q.rs3 == null ? '–' : Math.round(q.rs3) + '%'} over 3 months and ${q.rs6 == null ? '–' : Math.round(q.rs6) + '%'} over 6.`, PAD, ty + th + 62, cw, { size: 34, weight: 500 });
    }
    if (tab === 'research' && m.kind === 'agentic') {
      const t = String(n.thesis || 'No thesis in the target file.');
      wrap(ctx, t.length > 420 ? t.slice(0, 418).replace(/\s+\S*$/, '') + '…' : t, PAD, ty + 50, cw, { size: 36, lineH: 1.4 });
    }
    if (tab === 'trades') {
      const bw = 380, bh = 84;
      if (m.kind === 'agentic') {
        wrap(ctx, 'Paper trades belong to Apex. Agentic is the real account: its orders and fills stay out of this room until the encrypted file exists.', PAD, ty + 50, cw, { size: 36, weight: 500, lineH: 1.4 });
      } else if (m.pos) {
        tiles(ctx, PAD, ty, cw, th, [['Entered ' + day(m.pos.entryDate), usd(m.pos.entryPx)], ['Weight', `${Number(m.pos.w).toFixed(1)}%`, B.fg], ['Stop', usd(m.pos.stop), DOWN], ['Target', usd(m.pos.tp1), UP]], T);
        const mk = m.pos.mark;
        wrap(ctx, `In the ${day(m.pos.cohort)} paper cohort.` + (mk ? ` After 5 sessions: ${pct(mk.ret)} against SPY ${pct(mk.spyRet)}.` : ' No 5-session result yet.'), PAD, ty + th + 62, cw - bw - 30, { size: 34, weight: 500 });
      } else {
        const w = live.paper.data?.batch?.picks?.find(k => k.sym === m.sym)?.weightPct;
        tiles(ctx, PAD, ty, cw, th, [['Entry ' + (q.entryType || ''), usd(q.entry)], ['Stop', usd(q.stop), DOWN], ['Target', usd(q.tp1), UP], ['Batch weight', w == null ? '–' : `${Number(w).toFixed(1)}%`, B.fg]], T);
        wrap(ctx, w == null ? 'Not in today\'s indicative paper batch.' : 'In today\'s indicative paper batch. The real paper cohort is frozen each Monday.', PAD, ty + th + 62, cw - bw - 30, { size: 34, weight: 500 });
      }
      p.button('open-portfolio', W - PAD - bw, H - PAD - bh, bw, bh, 'Open Portfolio', () => act.openApp('portfolio'), { main: true, size: 32 });
    }
  }

  return { hero: drawHero, apex: drawApex, agentic: drawAgentic, desk: drawDesk };
}

// The ticker band's content: every qualified name with the scan's last price, then where the prices came from.
export function tickerItems() {
  const s = live.paper;
  if (s.state !== 'ok') return null;
  const items = [];
  for (const q of s.data.qualified.slice(0, 14)) {
    items.push([q.sym, '#ffffff'], [`${Number(q.last).toFixed(2)}`, '#ffb454'], [q.rr == null ? '' : `R/R ${Number(q.rr).toFixed(1)}`, q.rr >= 2 ? '#5fe0a5' : '#9fb0d2'], ['·', '#44506e']);
  }
  items.push([`APEX PAPER SCAN · ${isStale('paper') ? 'STALE · ' : ''}${stamp(s.data.asOf).toUpperCase()}`, isStale('paper') ? '#ff8a80' : '#4fd6e8'], ['·', '#44506e']);
  return items;
}
