// The Investments room's four screens, built for the headset rather than a desktop:
// each has one job, one big number and one chart, with details on tap.
//   hero    the market wall: the selected name, its price, and one chart of stop, entry and target
//   apex    left, amber: the paper model (Performance · Positions · Buy radar · Risk)
//   agentic right, cyan: the real account's published targets (Allocation · Targets; the rest stays locked)
//   desk    the research desk: Analyze · Research · Paper trades for the selected name
// Apex (paper) and Agentic (real account) never share a screen. Every figure comes from live.js; nothing is made up.
import { C, text, wrap, pill, roundRect } from './panel.js?v=f9ec1b3';
import { live, stamp, isStale, loadLive } from './live.js?v=f9ec1b3';

export const APEX = '#ffc46b', AGENTIC = '#4fd6e8';
const APEX_BG = 'rgba(255,180,84,0.16)', AGENTIC_BG = 'rgba(79,214,232,0.16)';
const FONT = '"Inter","Segoe UI",system-ui,sans-serif', DISPLAY = '"Space Grotesk","Segoe UI",system-ui,sans-serif';

const money = v => (v == null ? '–' : `$${Number(v).toFixed(2)}`);
const pct = (v, d = 1) => (v == null || !Number.isFinite(v) ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}%`);
const pctOf = (a, b) => (a == null || b == null || !b ? null : (a - b) / b * 100);
const day = iso => new Date(String(iso).slice(0, 10) + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' });
const upDown = v => (v == null ? C.ink : v >= 0 ? C.moving : C.blocked);
function width(ctx, s, size, weight = 400, display = false) { ctx.font = `${weight} ${size}px ${display ? DISPLAY : FONT}`; return ctx.measureText(s).width; }

// a coloured edge so each screen's owner is obvious from across the room
function frame(ctx, p, color) {
  ctx.save(); ctx.globalAlpha = 0.75; ctx.strokeStyle = color; ctx.lineWidth = 6;
  roundRect(ctx, 3, 3, p.W - 6, p.H - 6, p.radius); ctx.stroke(); ctx.restore();
}
// the source's own timestamp, right-aligned; flagged when stale
function stampTag(ctx, key, right, y, size = 30) {
  const src = live[key];
  if (src.state !== 'ok') return;
  const stale = isStale(key);
  text(ctx, (stale ? 'Stale · ' : '') + stamp(src.data.asOf), right, y, { size, weight: stale ? 600 : 500, color: stale ? C.blocked : C.soft, align: 'right' });
}
// shown in place of content while a source loads or after it fails; never falls back to made-up numbers
function waiting(ctx, p, src, name, y, size = 44) {
  if (src.state === 'ok') return false;
  const loading = src.state === 'loading';
  text(ctx, loading ? `Loading ${name}…` : `Couldn't load ${name}`, p.W / 2, y, { size, weight: 600, display: true, align: 'center', max: p.W - 100 });
  if (!loading) {
    text(ctx, src.error || '', p.W / 2, y + size * 1.2, { size: 30, color: C.soft, align: 'center', max: p.W - 100 });
    p.button('retry', p.W / 2 - 170, y + size * 1.2 + 36, 340, 88, 'Try again', () => loadLive(), { main: true, size: 34 });
  }
  return true;
}
// draw at `size`, stepping down (never below `min`) until it fits `max`: a number is never cut off with an ellipsis
function fitText(ctx, s, x, y, o) {
  let size = o.size;
  while (size > (o.min || 24) && width(ctx, s, size, o.weight, o.display) > o.max) size -= 2;
  text(ctx, s, x, y, { ...o, size });
}
function clip(s, n) { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; }

export function makeInvestViews({ state, act }) {
  state.tab ??= { apex: 'positions', agentic: 'alloc', desk: 'analyze' };
  state.read ??= null; // what was last tapped on the wall chart: 'tag-stop', 'bar-2', …

  const pick = (kind, id) => () => { state.sel = { kind, id }; state.read = null; act.redrawZone(); };
  const isSel = (kind, id) => { const s = subject(); return !!s && s.kind === kind && s.id === id; };
  const setTab = (panel, tab) => () => { state.tab[panel] = tab; act.redrawZone(); };

  // ---------- the selected name, in one shape whichever side it came from ----------
  function candSubject(q, P) {
    return { kind: 'apex', id: q.sym, sym: q.sym, name: q.name || '', tag: 'APEX · PAPER CANDIDATE', short: 'PAPER', color: APEX, bg: APEX_BG, src: 'paper',
      last: q.last, lastNote: `scan price · ${stamp(P.asOf)}`, lastLabel: 'LAST', entry: q.entry, stop: q.stop, target: q.tp1, atr: q.atr, bars: [],
      stopNote: q.stopBasis, targetNote: q.tp1Basis, entryNote: `${q.entryType || 'limit'} order in the paper plan`, raw: q };
  }
  function posSubject(k, P) {
    return { kind: 'pos', id: k.sym, sym: k.sym, name: `${k.theme || ''} · paper position`, tag: 'APEX · PAPER POSITION', short: 'PAPER', color: APEX, bg: APEX_BG, src: 'paper',
      last: k.last, lastNote: k.lastFrom === 'scan' ? `scan price · ${stamp(P.asOf)}` : k.lastFrom ? `close on ${day(k.lastFrom)}` : 'no price in the file yet', lastLabel: 'LAST',
      entry: k.entry, stop: k.stop, target: k.tp1, bars: k.bars,
      stopNote: 'frozen when the batch was picked', targetNote: 'frozen when the batch was picked', entryNote: `paper fill at the open on ${day(k.entryDate)}`, raw: k };
  }
  function agSubject(n, A) {
    const mid = n.entryLo != null && n.entryHi != null ? (n.entryLo + n.entryHi) / 2 : null;
    return { kind: 'agentic', id: n.ticker, sym: n.ticker, name: `${n.sector || ''}${n.phaseOut ? ' · phasing out' : ''}`, tag: 'AGENTIC · REAL ACCOUNT TARGET', short: 'REAL TARGET', color: AGENTIC, bg: AGENTIC_BG, src: 'agentic',
      last: n.spot, lastNote: `price when the target was set · ${stamp(A.asOf)}`, lastLabel: `PRICE ${stamp(A.asOf).toUpperCase()}`,
      entry: mid, entryLo: n.entryLo, entryHi: n.entryHi, stop: n.stop, target: n.target, bars: [],
      stopNote: 'published stop', targetNote: 'published target', entryNote: 'published entry zone', raw: n };
  }
  function subject() {
    const P = live.paper.state === 'ok' ? live.paper.data : null, A = live.agentic.state === 'ok' ? live.agentic.data : null, sel = state.sel;
    if (sel?.kind === 'agentic' && A) { const n = A.names.find(x => x.ticker === sel.id); if (n) return agSubject(n, A); }
    if (sel?.kind === 'pos' && P) { const k = P.positions.find(x => x.sym === sel.id); if (k) return posSubject(k, P); }
    // real first (Jack, Dec 3): with nothing picked, the wall and desk open on the largest Agentic target, not a paper candidate
    if (!sel && A?.names[0]) return agSubject(A.names[0], A);
    if (P) {
      const q = (sel?.kind === 'apex' && P.qualified.find(x => x.sym === sel.id)) || P.qualified[0];
      if (q) return candSubject(q, P);
      if (P.positions[0]) return posSubject(P.positions[0], P);
    }
    if (A?.names[0]) return agSubject(A.names[0], A);
    return null;
  }

  // ---------- hero market wall ----------
  function drawHero(ctx, p) {
    const s = subject();
    frame(ctx, p, s ? s.color : C.edge);
    if (!s) {
      if (!waiting(ctx, p, live.paper.state !== 'ok' ? live.paper : live.agentic, 'the market data', p.H / 2 - 20, 60))
        text(ctx, 'Nothing to show in today\'s files.', p.W / 2, p.H / 2, { size: 54, align: 'center' });
      return;
    }
    const L = 64;
    stampTag(ctx, s.src, p.W - 128, 62, 30);
    pill(ctx, s.tag, L, 128, s.color, s.bg, 30);
    text(ctx, s.sym, L, 268, { size: 150, weight: 600, display: true });
    text(ctx, s.name, L, 322, { size: 38, color: C.soft, max: 730 });
    text(ctx, money(s.last), L, 446, { size: 104, weight: 600, display: true });
    text(ctx, s.lastNote, L, 494, { size: 32, color: C.soft, max: 730 });
    // three numbers: how far to the stop, how far to the target, and what the trade pays for what it risks
    const base = s.last ?? s.entry, from = s.last != null ? '' : ' (from entry)';
    const rr = s.entry != null && s.stop != null && s.target != null && s.entry > s.stop ? (s.target - s.entry) / (s.entry - s.stop) : null;
    const tiles = [['TO STOP' + from, pct(pctOf(s.stop, base)), C.blocked], ['TO TARGET' + from, pct(pctOf(s.target, base)), C.moving], ['REWARD : RISK', rr == null ? '–' : `${rr.toFixed(1)}×`, C.ink]];
    const tw = 236, gap = 16;
    tiles.forEach(([k, v, col], i) => {
      const x = L + i * (tw + gap);
      roundRect(ctx, x, 532, tw, 160, 20); ctx.fillStyle = C.white; ctx.fill();
      text(ctx, k, x + 18, 578, { size: 26, weight: 600, color: C.soft, max: tw - 30 });
      fitText(ctx, v, x + 18, 660, { size: 56, min: 40, weight: 600, display: true, color: col, max: tw - 30 });
    });

    // one chart: price on the vertical axis, with the stop, entry and target drawn across it
    const x0 = 880, x1 = 1790, y0 = 124, y1 = 606;
    const vals = [s.stop, s.target, s.entry, s.entryLo, s.entryHi, s.last, ...s.bars.flatMap(b => [b.open, b.low, b.close])].filter(v => v != null);
    if (vals.length < 2) { text(ctx, 'No price levels in the file for this name.', (x0 + x1) / 2, (y0 + y1) / 2, { size: 40, color: C.soft, align: 'center' }); return; }
    let lo = Math.min(...vals), hi = Math.max(...vals); const padV = (hi - lo || 1) * 0.1; lo -= padV; hi += padV;
    const Y = v => y1 - (y1 - y0) * (v - lo) / (hi - lo);
    roundRect(ctx, x0 - 20, y0 - 20, x1 - x0 + 40, y1 - y0 + 40, 22); ctx.fillStyle = 'rgba(255,255,255,0.035)'; ctx.fill();
    const eLo = s.entryLo ?? s.entry, eHi = s.entryHi ?? s.entry;
    if (s.stop != null && eLo != null) { ctx.fillStyle = 'rgba(255,110,100,0.13)'; ctx.fillRect(x0, Y(eLo), x1 - x0, Y(s.stop) - Y(eLo)); }
    if (s.target != null && eHi != null) { ctx.fillStyle = 'rgba(80,220,160,0.11)'; ctx.fillRect(x0, Y(s.target), x1 - x0, Y(eHi) - Y(s.target)); }
    if (s.entryLo != null && s.entryHi != null) { ctx.fillStyle = 'rgba(79,214,232,0.30)'; ctx.fillRect(x0, Y(s.entryHi), x1 - x0, Math.max(6, Y(s.entryLo) - Y(s.entryHi))); }
    const hline = (v, col, dash) => { if (v == null) return; ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 5; if (dash) ctx.setLineDash([18, 12]); ctx.beginPath(); ctx.moveTo(x0, Y(v)); ctx.lineTo(x1, Y(v)); ctx.stroke(); ctx.restore(); };
    hline(s.stop, C.blocked); hline(s.target, C.moving); if (s.entryLo == null) hline(s.entry, C.ink, true);

    let hint, lastX = x0 + 96;
    if (s.bars.length) {
      // real daily bars from the paper file: open to close as the body, the day's low as the wick
      const step = Math.min(170, (x1 - x0 - 260) / s.bars.length);
      s.bars.forEach((b, i) => {
        const cx = x0 + 110 + i * step, up = b.close >= b.open, col = up ? C.moving : C.blocked, id = 'bar-' + i, on = state.read === id || p.hoverId === id;
        if (on) { roundRect(ctx, cx - step / 2 + 6, y0 - 8, step - 12, y1 - y0 + 16, 14); ctx.fillStyle = C.face2; ctx.fill(); }
        ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(cx, Y(b.low)); ctx.lineTo(cx, Y(Math.max(b.open, b.close))); ctx.stroke();
        const top = Y(Math.max(b.open, b.close)), bot = Y(Math.min(b.open, b.close));
        ctx.fillStyle = col; ctx.fillRect(cx - 34, top, 68, Math.max(8, bot - top));
        text(ctx, day(b.date), cx, y1 + 52, { size: 30, weight: on ? 600 : 400, color: on ? C.ink : C.soft, align: 'center' });
        p.region(id, cx - step / 2, y0 - 20, step, y1 - y0 + 90, () => { state.read = state.read === id ? null : id; act.redrawZone(); });
      });
      lastX = x0 + 110 + s.bars.length * step;
      hint = 'Real daily bars from the paper file. Tap a bar or a tag to read it.';
    } else if (s.kind === 'pos') {
      text(ctx, 'No daily prices stored for this batch yet.', x0 + 40, y0 + 44, { size: 34, color: C.soft });
      hint = 'Levels are from the paper file. Tap a tag to read it.';
    } else if (s.atr != null && s.last != null) {
      // no public price history exists for candidates, so show how far it typically moves instead; clearly not a forecast
      const xa = lastX, xb = x1 - 30, n = 10, up = [], dn = [];
      for (let d = 0; d <= n; d++) { const x = xa + (xb - xa) * d / n, r = s.atr * Math.sqrt(d); up.push([x, Y(Math.min(hi, s.last + r))]); dn.push([x, Y(Math.max(lo, s.last - r))]); }
      ctx.beginPath(); up.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); dn.reverse().forEach(([x, y]) => ctx.lineTo(x, y)); ctx.closePath();
      ctx.fillStyle = 'rgba(255,196,107,0.20)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,196,107,0.55)'; ctx.lineWidth = 3; ctx.setLineDash([10, 10]); ctx.stroke(); ctx.setLineDash([]);
      text(ctx, 'TYPICAL 10-DAY RANGE · NOT A FORECAST', xb - 8, y0 + 34, { size: 28, weight: 600, color: APEX, align: 'right' });
      hint = 'Shaded: typical range from its daily volatility, calculated. Tap a tag to read it.';
    } else hint = s.kind === 'agentic' ? 'Band: entry zone. Dot: price when the target was set. Tap a tag to read it.' : 'Tap a tag to read it.';
    if (s.last != null) { ctx.beginPath(); ctx.arc(lastX, Y(s.last), 17, 0, Math.PI * 2); ctx.fillStyle = C.lamp; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = C.face; ctx.stroke(); }

    // tags down the right edge carry the numbers; they are spread apart so none overlap, and each is a tap target
    const tags = [
      ['target', 'TARGET', money(s.target), s.target, C.moving],
      ['entry', s.entryLo != null ? 'ENTRY ZONE' : s.kind === 'pos' ? 'PAPER FILL' : 'ENTRY', s.entryLo != null ? `$${s.entryLo}–${s.entryHi}` : money(s.entry), s.entry, s.entryLo != null ? AGENTIC : C.ink],
      ['last', s.lastLabel, money(s.last), s.last, C.lamp],
      ['stop', 'STOP', money(s.stop), s.stop, C.blocked],
    ].filter(t => t[3] != null).map(t => ({ k: t[0], label: t[1], val: t[2], v: t[3], col: t[4], y: Y(t[3]) })).sort((a, b) => a.y - b.y);
    const TH = 96, TG = 8, tx = 1816, tW = p.W - tx - 48;
    for (let i = 1; i < tags.length; i++) tags[i].y = Math.max(tags[i].y, tags[i - 1].y + TH + TG);
    const over = tags.length ? tags[tags.length - 1].y + TH / 2 - (y1 + 60) : 0;
    if (over > 0) { tags[tags.length - 1].y -= over; for (let i = tags.length - 2; i >= 0; i--) tags[i].y = Math.min(tags[i].y, tags[i + 1].y - TH - TG); }
    for (const t of tags) {
      const id = 'tag-' + t.k, on = state.read === id || p.hoverId === id;
      ctx.strokeStyle = t.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x1, Y(t.v)); ctx.lineTo(tx, t.y); ctx.stroke();
      roundRect(ctx, tx, t.y - TH / 2, tW, TH, 18); ctx.fillStyle = on ? C.line : C.face; ctx.fill();
      ctx.strokeStyle = t.col; ctx.lineWidth = on ? 6 : 3; ctx.stroke();
      text(ctx, t.label, tx + 18, t.y - 10, { size: 26, weight: 600, color: t.col, max: tW - 30 });
      fitText(ctx, t.val, tx + 18, t.y + 36, { size: 44, min: 32, weight: 600, display: true, max: tW - 30 });
      p.region(id, tx, t.y - TH / 2, tW, TH, () => { state.read = state.read === id ? null : id; act.redrawZone(); });
    }

    // readout: what the tapped tag or bar means, in one line
    let line = hint, m;
    if ((m = /^bar-(\d+)$/.exec(state.read || '')) && s.bars[m[1]]) { const b = s.bars[m[1]]; line = `${day(b.date)}: opened ${money(b.open)}, low ${money(b.low)}, closed ${money(b.close)} (${pct(pctOf(b.close, s.entry))} vs the paper fill)`; }
    else if (state.read === 'tag-target') line = `Target ${money(s.target)}: ${s.targetNote || ''}, ${pct(pctOf(s.target, base))} from ${s.last != null ? 'the last price' : 'entry'}`;
    else if (state.read === 'tag-stop') line = `Stop ${money(s.stop)}: ${s.stopNote || ''}, ${pct(pctOf(s.stop, base))} from ${s.last != null ? 'the last price' : 'entry'}`;
    else if (state.read === 'tag-entry') line = s.entryLo != null ? `Entry zone $${s.entryLo} to $${s.entryHi}: ${s.entryNote}` : `${money(s.entry)}: ${s.entryNote}`;
    else if (state.read === 'tag-last') line = `${money(s.last)}: ${s.lastNote}`;
    text(ctx, line, x0 - 20, 712, { size: 34, weight: state.read ? 600 : 400, color: state.read ? C.ink : C.soft, max: p.W - 48 - (x0 - 20) });
  }

  // ---------- shared chrome for the two side screens ----------
  function chrome(ctx, p, { title, color, bg, chip, key, panel, tabs }) {
    frame(ctx, p, color);
    text(ctx, title, 56, 172, { size: 84, weight: 600, display: true, color });
    pill(ctx, chip, 56 + width(ctx, title, 84, 600, true) + 22, 164, color, bg, 30);
    stampTag(ctx, key, p.W - 56, 130, 30);
    const gap = 12, tw = (p.W - 112 - gap * (tabs.length - 1)) / tabs.length;
    tabs.forEach(([id, label], i) => p.button(`${panel}-tab-${id}`, 56 + i * (tw + gap), 206, tw, 84, label, setTab(panel, id), { active: state.tab[panel] === id, size: 30 }));
  }
  function big(ctx, p, value, label, color = C.ink) {
    fitText(ctx, value, 56, 452, { size: 140, min: 80, weight: 600, display: true, color, max: p.W - 112 });
    text(ctx, label, 56, 508, { size: 36, color: C.soft, max: p.W - 112 });
  }
  const foot = (ctx, p, s, color) => text(ctx, s, 56, p.H - 40, { size: 28, weight: 600, color, max: p.W - 112 });
  function rowBg(ctx, p, id, on, y, h) {
    if (on || p.hoverId === id) { roundRect(ctx, 40, y + 3, p.W - 80, h - 6, 14); ctx.fillStyle = on ? C.line : C.face2; ctx.fill(); }
  }
  const TOP = 560, BOT = 1012; // the chart area of a side screen

  // ---------- Apex (paper), left ----------
  function drawApex(ctx, p) {
    chrome(ctx, p, { title: 'APEX', color: APEX, bg: APEX_BG, chip: 'PAPER', key: 'paper', panel: 'apex', tabs: [['perf', 'Performance'], ['positions', 'Positions'], ['radar', 'Buy radar'], ['risk', 'Risk']] });
    if (waiting(ctx, p, live.paper, 'the paper scan', 520)) return;
    const d = live.paper.data, tab = state.tab.apex;
    if (tab === 'perf') {
      const g = d.graded, rows = d.positions.filter(k => k.mark);
      if (!g || !rows.length) { big(ctx, p, '–', 'No graded paper picks yet'); foot(ctx, p, 'Paper only. Not orders.', APEX); return; }
      big(ctx, p, `${g.avgAlpha > 0 ? '+' : g.avgAlpha < 0 ? '−' : ''}${Math.abs(g.avgAlpha).toFixed(1)} pts`, `vs the S&P 500 after ${g.horizon} days · ${Math.round(g.hit * g.n)} of ${g.n} picks beat it`, upDown(g.avgAlpha));
      const spy = rows[0].mark.spyRet, vals = rows.flatMap(k => [k.mark.ret, k.mark.spyRet, 0]);
      const lo = Math.min(...vals), hi = Math.max(...vals) * 1.05, bx0 = 230, bx1 = p.W - 220, X = v => bx0 + (bx1 - bx0) * (v - lo) / (hi - lo || 1);
      const rh = Math.min(104, (BOT - TOP - 44) / rows.length);
      rows.forEach((k, i) => {
        const y = TOP + 44 + i * rh, id = 'perf-' + k.sym;
        rowBg(ctx, p, id, isSel('pos', k.sym), y, rh);
        text(ctx, k.sym, 56, y + rh / 2 + 14, { size: 40, weight: 600 });
        const a = X(0), b = X(k.mark.ret);
        roundRect(ctx, Math.min(a, b), y + rh / 2 - 20, Math.max(8, Math.abs(b - a)), 40, 8); ctx.fillStyle = k.mark.ret >= spy ? APEX : C.soft; ctx.fill();
        text(ctx, pct(k.mark.ret), p.W - 56, y + rh / 2 + 13, { size: 38, weight: 600, align: 'right', color: upDown(k.mark.ret) });
        p.region(id, 40, y, p.W - 80, rh, pick('pos', k.sym));
      });
      ctx.save(); ctx.strokeStyle = C.ink; ctx.lineWidth = 4; ctx.setLineDash([12, 10]); ctx.beginPath(); ctx.moveTo(X(spy), TOP + 40); ctx.lineTo(X(spy), TOP + 44 + rows.length * rh); ctx.stroke(); ctx.restore();
      text(ctx, `S&P 500 ${pct(spy)}`, X(spy), TOP + 26, { size: 28, weight: 600, align: 'center' });
      foot(ctx, p, 'Paper only. Too few picks to judge yet.', APEX);
    } else if (tab === 'positions') {
      const rows = d.positions.slice(0, 8);
      big(ctx, p, String(d.positions.length), `paper positions open · ${d.cohortCount} weekly batch${d.cohortCount === 1 ? '' : 'es'}`);
      if (rows.length) {
        const lo = Math.min(-5, ...rows.map(k => pctOf(k.stop, k.entry) ?? 0)), hi = Math.max(5, ...rows.map(k => pctOf(k.tp1, k.entry) ?? 0));
        const ax0 = 220, ax1 = p.W - 220, A = v => ax0 + (ax1 - ax0) * (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo), rh = Math.min(64, (BOT - TOP) / rows.length);
        rows.forEach((k, i) => {
          const y = TOP + i * rh, cy = y + rh / 2, id = 'pos-' + k.sym, since = pctOf(k.last, k.entry);
          rowBg(ctx, p, id, isSel('pos', k.sym), y, rh);
          text(ctx, k.sym, 56, cy + 13, { size: 36, weight: 600, max: 150 });
          const sp = pctOf(k.stop, k.entry), tp = pctOf(k.tp1, k.entry);
          if (sp != null) { ctx.fillStyle = 'rgba(255,110,100,0.28)'; ctx.fillRect(A(sp), cy - 9, A(0) - A(sp), 18); ctx.fillStyle = C.blocked; ctx.fillRect(A(sp) - 3, cy - 16, 6, 32); }
          if (tp != null) { ctx.fillStyle = 'rgba(80,220,160,0.26)'; ctx.fillRect(A(0), cy - 9, A(tp) - A(0), 18); ctx.fillStyle = C.moving; ctx.fillRect(A(tp) - 3, cy - 16, 6, 32); }
          ctx.fillStyle = C.ink; ctx.fillRect(A(0) - 2, cy - 16, 4, 32);
          if (since != null) { ctx.beginPath(); ctx.arc(A(since), cy, 12, 0, Math.PI * 2); ctx.fillStyle = C.lamp; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = C.face; ctx.stroke(); }
          text(ctx, since == null ? 'no price' : pct(since), p.W - 56, cy + 12, { size: 34, weight: 600, align: 'right', color: since == null ? C.soft : upDown(since) });
          p.region(id, 40, y, p.W - 80, rh, pick('pos', k.sym));
        });
      }
      foot(ctx, p, 'Paper only. Stop · fill · target; dot = latest price.', APEX);
    } else if (tab === 'radar') {
      big(ctx, p, String(d.qualifiedCount), `of ${d.scanned == null ? '–' : Number(d.scanned).toLocaleString()} stocks qualify today`);
      const rows = d.qualified.slice(0, 6), rh = Math.min(70, (BOT - TOP - 40) / Math.max(rows.length, 1)), bx0 = 420, bx1 = p.W - 300;
      text(ctx, 'SCORE / 10', bx0, TOP + 22, { size: 26, weight: 600, color: C.soft });
      text(ctx, 'PAYS', p.W - 56, TOP + 22, { size: 26, weight: 600, color: C.soft, align: 'right' });
      rows.forEach((q, i) => {
        const y = TOP + 40 + i * rh, cy = y + rh / 2, id = 'radar-' + q.sym;
        rowBg(ctx, p, id, isSel('apex', q.sym), y, rh);
        text(ctx, q.sym, 56, cy + 14, { size: 40, weight: 600, max: 170 });
        text(ctx, q.setupLabel || q.setup || '', 236, cy + 11, { size: 30, color: C.soft, max: 170 });
        roundRect(ctx, bx0, cy - 15, Math.max(8, (bx1 - bx0) * (q.composite || 0) / 10), 30, 8); ctx.fillStyle = APEX; ctx.fill();
        text(ctx, q.composite == null ? '–' : q.composite.toFixed(1), bx0 + (bx1 - bx0) * (q.composite || 0) / 10 + 14, cy + 12, { size: 34, weight: 600 });
        text(ctx, q.rr == null ? '–' : `${q.rr.toFixed(1)}×`, p.W - 56, cy + 13, { size: 38, weight: 600, color: C.moving, align: 'right' });
        p.region(id, 40, y, p.W - 80, rh, pick('apex', q.sym));
      });
      foot(ctx, p, 'Paper only. Model output, not orders or advice.', APEX);
    } else {
      const b = d.batch;
      big(ctx, p, b?.cashPct == null ? '–' : `${Math.round(b.cashPct)}%`, 'cash if the paper batch were picked today');
      if (b?.picks?.length) {
        const segs = [...b.picks.map(k => [k.sym, k.weightPct]), ['Cash', b.cashPct || 0]], total = segs.reduce((t, k) => t + (k[1] || 0), 0) || 1;
        let x = 56; const bw = p.W - 112, by = TOP + 10, bh = 96;
        segs.forEach(([sym, w], i) => {
          const sw = bw * w / total, cash = sym === 'Cash', id = 'risk-' + sym;
          ctx.fillStyle = cash ? C.line : i % 2 ? 'rgba(255,196,107,0.62)' : APEX; ctx.fillRect(x, by, sw - 4, bh);
          if (!cash && (isSel('apex', sym) || p.hoverId === id)) { ctx.strokeStyle = C.ink; ctx.lineWidth = 5; ctx.strokeRect(x + 2, by + 2, sw - 8, bh - 4); }
          fitText(ctx, sym, x + 10, by + 60, { size: 34, min: 24, weight: 600, color: cash ? C.ink : C.lampInk, max: sw - 18 });
          text(ctx, `${Math.round(w)}%`, x + 2, by + bh + 40, { size: 32, color: C.soft });
          if (!cash) p.region(id, x, by, sw, bh + 50, pick('apex', sym));
          x += sw;
        });
      }
      const y = TOP + 210, tech = d.techBatchPct;
      text(ctx, 'TECH SHARE', 56, y, { size: 28, weight: 600, color: C.soft });
      text(ctx, tech == null ? '–' : `${Math.round(tech)}%`, 56, y + 64, { size: 60, weight: 600, display: true });
      const gx = 300, gw = p.W - 56 - gx;
      roundRect(ctx, gx, y + 24, gw, 28, 8); ctx.fillStyle = C.face2; ctx.fill();
      if (tech != null) { roundRect(ctx, gx, y + 24, Math.max(8, gw * Math.min(tech, 60) / 60), 28, 8); ctx.fillStyle = tech > 40 ? C.blocked : APEX; ctx.fill(); }
      ctx.fillStyle = C.ink; ctx.fillRect(gx + gw * 40 / 60 - 2, y + 10, 4, 56);
      text(ctx, '40% limit', gx + gw * 40 / 60, y - 2, { size: 28, color: C.soft, align: 'center' });
      text(ctx, 'WORST SINGLE DROP SO FAR', 56, y + 130, { size: 28, weight: 600, color: C.soft });
      text(ctx, pct(d.worstNameDrawdownPct), 56, y + 194, { size: 60, weight: 600, display: true, color: d.worstNameDrawdownPct == null ? C.ink : C.blocked });
      text(ctx, 'Margin interest is not modelled.', 300, y + 186, { size: 32, color: C.soft, max: p.W - 356 });
      foot(ctx, p, 'Paper only. An indicative batch, not positions.', APEX);
    }
  }

  // ---------- Agentic (real account), right ----------
  function locked(ctx, p, what) {
    const cx = p.W / 2, cy = 520;
    ctx.strokeStyle = AGENTIC; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(cx, cy - 40, 52, Math.PI, 0); ctx.lineTo(cx + 52, cy); ctx.moveTo(cx - 52, cy - 40); ctx.lineTo(cx - 52, cy); ctx.stroke();
    roundRect(ctx, cx - 84, cy, 168, 128, 22); ctx.fillStyle = AGENTIC; ctx.fill();
    text(ctx, 'Locked', cx, cy + 250, { size: 96, weight: 600, display: true, align: 'center' });
    wrap(ctx, `${what} opens only from the encrypted file, with your passphrase, in the headset. That reader is not built yet.`, cx, cy + 320, p.W - 160, { size: 36, color: C.soft, align: 'center', lineH: 1.35 });
  }
  function drawAgentic(ctx, p) {
    chrome(ctx, p, { title: 'AGENTIC', color: AGENTIC, bg: AGENTIC_BG, chip: 'REAL TARGETS', key: 'agentic', panel: 'agentic', tabs: [['perf', 'Performance'], ['alloc', 'Allocation'], ['targets', 'Targets'], ['activity', 'Activity']] });
    const tab = state.tab.agentic, FOOT = 'Real account targets. Weights only: no balances or orders.';
    if (tab === 'perf' || tab === 'activity') { locked(ctx, p, tab === 'perf' ? 'Performance' : 'Trade activity'); return; }
    if (waiting(ctx, p, live.agentic, 'Agentic targets', 520)) return;
    const d = live.agentic.data, names = d.names.slice(0, 12), cols = 2, gap = 24, cw = (p.W - 112 - gap) / cols;
    const per = Math.ceil(names.length / cols), rh = Math.min(72, (BOT - TOP) / Math.max(per, 1));
    const cell = i => [56 + Math.floor(i / per) * (cw + gap), TOP + (i % per) * rh];
    const hit = (n, x, y, id) => {
      const on = isSel('agentic', n.ticker);
      if (on || p.hoverId === id) { roundRect(ctx, x - 12, y + 3, cw + 24, rh - 6, 14); ctx.fillStyle = on ? C.line : C.face2; ctx.fill(); }
      text(ctx, n.ticker, x, y + rh / 2 + 13, { size: 36, weight: 600, color: n.phaseOut ? C.soft : C.ink, max: 116 });
      p.region(id, x - 12, y, cw + 24, rh, pick('agentic', n.ticker));
    };
    if (tab === 'alloc') {
      big(ctx, p, String(d.names.length), d.active != null ? `names · ${d.active} active, ${d.phaseOut} phasing out` : 'names in the target');
      const maxW = Math.max(...names.map(n => n.weightPct || 0), 1);
      names.forEach((n, i) => {
        const [x, y] = cell(i), cy = y + rh / 2, bx = x + 124, bw = (cw - 124 - 118) * (n.weightPct || 0) / maxW;
        hit(n, x, y, 'alloc-' + n.ticker);
        roundRect(ctx, bx, cy - 15, Math.max(8, bw), 30, 8);
        if (n.phaseOut) { ctx.strokeStyle = AGENTIC; ctx.lineWidth = 3; ctx.stroke(); } else { ctx.fillStyle = AGENTIC; ctx.fill(); }
        text(ctx, `${(n.weightPct || 0).toFixed(1)}%`, x + cw, cy + 12, { size: 32, weight: 600, align: 'right' });
      });
      foot(ctx, p, FOOT, AGENTIC);
    } else {
      // room to the target from the price when the target was set, weighted by target weight (calculated here from the published file)
      let wsum = 0, acc = 0;
      for (const n of d.names) { const up = pctOf(n.target, n.spot); if (up != null && n.weightPct) { wsum += n.weightPct; acc += up * n.weightPct; } }
      big(ctx, p, wsum ? pct(acc / wsum, 0) : '–', `room to target, weighted · prices as of ${stamp(d.asOf)}`, wsum ? C.moving : C.ink);
      const rows = names.map(n => [n, pctOf(n.stop, n.spot), pctOf(n.target, n.spot)]);
      const lo = Math.min(-5, ...rows.map(r => r[1] ?? 0)), hi = Math.max(5, ...rows.map(r => r[2] ?? 0));
      rows.forEach(([n, sp, tp], i) => {
        const [x, y] = cell(i), cy = y + rh / 2, ax0 = x + 124, ax1 = x + cw - 96, A = v => ax0 + (ax1 - ax0) * (v - lo) / (hi - lo);
        hit(n, x, y, 'tgt-' + n.ticker);
        if (sp != null) { ctx.fillStyle = C.blocked; ctx.fillRect(A(sp), cy - 13, A(0) - A(sp), 26); }
        if (tp != null) { ctx.fillStyle = C.moving; ctx.fillRect(A(0), cy - 13, A(tp) - A(0), 26); }
        ctx.fillStyle = C.ink; ctx.fillRect(A(0) - 2, cy - 20, 4, 40);
        text(ctx, tp == null ? '–' : pct(tp, 0), x + cw, cy + 12, { size: 32, weight: 600, align: 'right', color: C.moving });
      });
      foot(ctx, p, 'Red: down to the stop. Green: up to the target. Weights only.', AGENTIC);
    }
  }

  // ---------- research desk: the selected name up close ----------
  function drawDesk(ctx, p) {
    const s = subject();
    frame(ctx, p, s ? s.color : C.edge);
    const tabs = [['analyze', 'Analyze'], ['research', 'Research'], ['trades', 'Paper trades']], tx0 = 560, gap = 12, tw = (p.W - 48 - tx0 - gap * 2) / 3;
    tabs.forEach(([id, label], i) => p.button('desk-tab-' + id, tx0 + i * (tw + gap), 92, tw, 72, label, setTab('desk', id), { active: state.tab.desk === id, size: 30 }));
    const tab = state.tab.desk, L = 48, CW = p.W - 96;
    if (tab === 'trades') {
      // the one place the paper trades are listed
      text(ctx, 'Paper trades', L, 150, { size: 54, weight: 600, display: true, color: APEX });
      if (waiting(ctx, p, live.paper, 'the paper scan', 330, 40)) return;
      const rows = live.paper.data.positions.slice(0, 8), g = 16, cw = (CW - g * 3) / 4, ch = 164;
      if (!rows.length) text(ctx, 'No paper positions in the file.', p.W / 2, 340, { size: 36, color: C.soft, align: 'center' });
      rows.forEach((k, i) => {
        const x = L + (i % 4) * (cw + g), y = 196 + Math.floor(i / 4) * (ch + g), id = 'trade-' + k.sym, on = isSel('pos', k.sym), since = pctOf(k.last, k.entry);
        roundRect(ctx, x, y, cw, ch, 18); ctx.fillStyle = on ? C.line : p.hoverId === id ? C.face2 : C.white; ctx.fill();
        if (on) { ctx.strokeStyle = APEX; ctx.lineWidth = 4; ctx.stroke(); }
        text(ctx, k.sym, x + 18, y + 56, { size: 44, weight: 600, display: true, max: cw - 30 });
        text(ctx, `${day(k.entryDate)} · ${money(k.entry)}`, x + 18, y + 96, { size: 28, color: C.soft, max: cw - 30 });
        text(ctx, since == null ? 'no price yet' : pct(since), x + 18, y + 144, { size: since == null ? 30 : 42, weight: 600, color: since == null ? C.soft : upDown(since) });
        p.region(id, x, y, cw, ch, pick('pos', k.sym));
      });
      return;
    }
    if (!s) { waiting(ctx, p, live.paper.state !== 'ok' ? live.paper : live.agentic, 'the market data', 330, 40); return; }
    text(ctx, s.sym, L, 152, { size: 64, weight: 600, display: true });
    pill(ctx, s.short, L + width(ctx, s.sym, 64, 600, true) + 18, 146, s.color, s.bg, 26);
    const r = s.raw;
    if (tab === 'analyze') {
      const n1 = v => (v == null ? '–' : Number(v).toFixed(1));
      const tiles = s.kind === 'apex' ? [['Score', n1(r.composite)], ['Momentum', n1(r.momentum)], ['Fundamentals', n1(r.fundamental)], ['RSI', r.rsi == null ? '–' : Math.round(r.rsi)]]
        : s.kind === 'pos' ? [['Batch weight', r.weightPct == null ? '–' : `${r.weightPct}%`], ['Paper fill', money(r.entry)], ['Since fill', pct(pctOf(r.last, r.entry))], ['5-day vs S&P', r.mark ? `${r.mark.alpha > 0 ? '+' : ''}${r.mark.alpha.toFixed(1)}` : '–']]
        : [['Target weight', `${(r.weightPct || 0).toFixed(1)}%`], ['Weight cap', r.capPct == null ? '–' : `${Math.round(r.capPct)}%`], ['Stop', money(r.stop)], ['Target', money(r.target)]];
      const g = 16, cw = (CW - g * 3) / 4;
      tiles.forEach(([k, v], i) => {
        const x = L + i * (cw + g);
        roundRect(ctx, x, 196, cw, 176, 18); ctx.fillStyle = C.white; ctx.fill();
        text(ctx, k.toUpperCase(), x + 18, 244, { size: 28, weight: 600, color: C.soft, max: cw - 30 });
        fitText(ctx, String(v), x + 18, 336, { size: 72, min: 44, weight: 600, display: true, max: cw - 34 });
      });
      const line1 = s.kind === 'apex' ? [r.setupLabel, r.sector, `rank ${r.rank}`, r.earningsDate ? `earnings ${day(r.earningsDate)}` : null].filter(Boolean).join('  ·  ')
        : s.kind === 'pos' ? `Filled ${day(r.entryDate)} at the open  ·  stop ${money(r.stop)}  ·  target ${money(r.tp1)}`
        : `Entry zone ${r.entryLo != null ? `$${r.entryLo} to $${r.entryHi}` : '–'}${r.phaseOut ? '  ·  phasing out' : ''}`;
      const line2 = s.kind === 'apex' ? clip(r.statusReason, 90) : s.kind === 'pos' ? `Paper only. Latest price: ${s.lastNote}.` : 'Real account target. Weights only: no balances or orders.';
      text(ctx, line1, L, 432, { size: 34, weight: 500, max: CW });
      text(ctx, line2, L, 488, { size: 30, color: C.soft, max: CW });
    } else {
      const body = s.kind === 'apex' ? `${r.why || ''}. Stop: ${r.stopBasis || '–'}. Target: ${r.tp1Basis || '–'}. ${r.statusReason || ''}`
        : s.kind === 'pos' ? `Picked in the weekly paper batch and filled at the open on ${day(r.entryDate)} at ${money(r.entry)}. Setup ${r.setup || '–'}, theme ${r.theme || '–'}. Stop ${money(r.stop)} and target ${money(r.tp1)} were frozen when it was picked.${r.mark ? ` After ${r.mark.horizon} days it had returned ${pct(r.mark.ret)} against ${pct(r.mark.spyRet)} for the S&P 500.` : ''} Paper only: no order was placed.`
        : String(r.thesis || 'No thesis in the file.');
      wrap(ctx, clip(body, 400), L, 236, CW, { size: 34, lineH: 1.32 });
    }
  }

  // the ticker band: today's scan prices, stamped with the scan's own time (the newest published file; not a live quote feed)
  function tickerText() {
    if (live.paper.state !== 'ok') return null;
    const d = live.paper.data;
    return d.qualified.slice(0, 12).map(q => `${q.sym}  $${Number(q.last).toFixed(2)}`).join('     ·     ') + `     ·     APEX PAPER SCAN · ${stamp(d.asOf).toUpperCase()}${isStale('paper') ? ' · STALE' : ''}`;
  }

  return { views: { hero: drawHero, apex: drawApex, agentic: drawAgentic, desk: drawDesk }, tickerText };
}
