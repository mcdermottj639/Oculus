// What each panel shows. All figures come from live.js (real, public data) or the study deck.
import { C, text, wrap, pill, rule, roundRect } from './panel.js';
import { APPS, CARDS } from './content.js';
import { live, stamp, loadLive, isStale } from './live.js';

const PAD = 44;
const WHO = { chatgpt: 'ChatGPT', claude: 'Claude', third: 'Third party', jack: 'You' };
const money = v => (v == null ? '–' : `$${Number(v).toFixed(2)}`);
const num = (v, d = 1) => (v == null ? '–' : Number(v).toFixed(d));

// tag: the source's own timestamp. stale: true paints it as a warning.
function header(ctx, p, title, tag, stale) {
  const right = p.W - PAD - (p.grab ? 76 : 0);
  text(ctx, title, PAD, 110, { size: 44, weight: 600, display: true, color: C.ink, max: p.W * 0.5 });
  if (tag) {
    if (stale) tag = `Stale · ${tag}`;
    ctx.font = '500 24px "Inter",system-ui,sans-serif';
    const w = ctx.measureText(tag).width + 28;
    roundRect(ctx, right - w, 80, w, 40, 20); ctx.fillStyle = stale ? C.blockedBg : C.face2; ctx.fill();
    text(ctx, tag, right - w / 2, 108, { size: 24, weight: stale ? 600 : 500, color: stale ? C.blocked : C.soft, align: 'center' });
  }
}
const tagOf = (src, key) => (src.state === 'ok' ? [stamp(src.data.asOf), isStale(key)] : [null, false]);

function groupLabel(ctx, label, y, count, fg, bg) {
  text(ctx, label.toUpperCase(), PAD, y, { size: 24, weight: 600, color: C.soft });
  ctx.font = '600 24px "Inter",system-ui,sans-serif';
  pill(ctx, String(count), PAD + ctx.measureText(label.toUpperCase()).width + 16, y, fg, bg, 24);
}

function listRow(ctx, p, y, left, right) {
  rule(ctx, PAD, y - 40, p.W - PAD * 2);
  text(ctx, left, PAD, y, { size: 30, color: C.ink, max: right ? p.W * 0.6 : p.W - PAD * 2 });
  if (right) text(ctx, right, p.W - PAD, y, { size: 24, color: C.soft, align: 'right', max: p.W * 0.3 });
}

// Shown in place of content while a source loads or after it fails. Never falls back to made-up numbers.
function sourceState(ctx, p, src, name, y = 300) {
  if (src.state === 'ok') return false;
  const loading = src.state === 'loading';
  text(ctx, loading ? `Loading ${name}…` : `Couldn't load ${name}`, p.W / 2, y, { size: 36, weight: 600, display: true, align: 'center' });
  if (!loading) {
    text(ctx, src.error || '', p.W / 2, y + 48, { size: 24, color: C.soft, align: 'center', max: p.W - PAD * 2 });
    p.button('retry', p.W / 2 - 150, y + 84, 300, 80, 'Try again', () => loadLive(), { main: true });
  }
  return true;
}

export function makeViews({ state, act }) {
  const fmtClock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  // ---------- Operations ----------
  function drawOps(ctx, p) {
    const o = live.ops;
    header(ctx, p, 'Needs you', ...tagOf(o, 'ops'));
    if (!sourceState(ctx, p, o, 'Operations HQ')) {
      const d = o.data;
      let y = 178;
      groupLabel(ctx, 'Needs you', y, d.needs.length, C.need, C.needBg); y += 54;
      if (!d.needs.length) { text(ctx, 'Nothing is waiting on you.', PAD, y, { size: 28, color: C.soft }); y += 54; }
      for (const n of d.needs.slice(0, 2)) { listRow(ctx, p, y, n.title, n.note); y += 54; }
      y += 12;
      groupLabel(ctx, 'Blocked', y, d.blocked.length, C.blocked, C.blockedBg); y += 54;
      if (!d.blocked.length) { text(ctx, 'Nothing is blocked.', PAD, y, { size: 28, color: C.soft }); y += 54; }
      for (const b of d.blocked.slice(0, 2)) { listRow(ctx, p, y, b.title, WHO[b.who] || b.who); y += 54; }
      y += 12;
      text(ctx, 'TASK HEALTH', PAD, y, { size: 24, weight: 600, color: C.soft }); y += 22;
      const barX = PAD + 250, barW = p.W - PAD - barX - 110;
      for (const a of d.areas.slice(0, 6)) {
        text(ctx, a.name, PAD, y + 24, { size: 26, max: 236 });
        let x = barX;
        for (const [k, col] of [['ok', C.moving], ['norec', C.lamp], ['fail', C.blocked], ['other', C.line]]) {
          const w = a.total ? barW * a[k] / a.total : 0;
          if (w > 0) { ctx.fillStyle = col; ctx.fillRect(x, y + 6, Math.max(2, w - 3), 20); x += w; }
        }
        text(ctx, `${a.ok}/${a.total}`, p.W - PAD, y + 24, { size: 26, weight: 600, align: 'right' });
        y += 36;
      }
    }
    p.button('open-ops', PAD, p.H - PAD - 80, p.W - PAD * 2, 80, 'Open Operations HQ', () => act.openApp('ops'), { main: true });
  }

  function drawOpsCenter(ctx, p) {
    const o = live.ops;
    header(ctx, p, 'Task health', ...tagOf(o, 'ops'));
    if (!sourceState(ctx, p, o, 'Operations HQ')) {
      const d = o.data;
      const cols = 3, gap = 18, tw = (p.W - PAD * 2 - gap * 2) / cols, th = 150;
      d.areas.slice(0, 6).forEach((a, i) => {
        const x = PAD + (i % cols) * (tw + gap), y = 160 + Math.floor(i / cols) * (th + gap);
        roundRect(ctx, x, y, tw, th, 22); ctx.fillStyle = C.white; ctx.fill();
        text(ctx, a.name, x + 22, y + 42, { size: 26, weight: 600, max: tw - 44 });
        text(ctx, `${a.ok}`, x + 22, y + 112, { size: 60, weight: 600, display: true, color: a.fail ? C.blocked : C.moving });
        ctx.font = '600 60px "Space Grotesk",system-ui,sans-serif';
        const nw = ctx.measureText(`${a.ok}`).width;
        text(ctx, `of ${a.total} confirmed ok`, x + 30 + nw, y + 108, { size: 22, color: C.soft, max: tw - nw - 56 });
        const unk = a.norec + a.other;
        if (a.fail || unk) text(ctx, a.fail ? `${a.fail} failed` : `${unk} no result read`, x + 22, y + 138, { size: 20, weight: 600, color: a.fail ? C.blocked : C.need });
      });
      let y = 160 + 2 * (th + gap) + 34;
      groupLabel(ctx, 'Open blockers', y, d.blocked.length, C.blocked, C.blockedBg); y += 50;
      for (const b of d.blocked.slice(0, 4)) {
        rule(ctx, PAD, y - 34, p.W - PAD * 2);
        text(ctx, WHO[b.who] || b.who, p.W - PAD, y, { size: 22, weight: 600, color: C.soft, align: 'right' });
        y = wrap(ctx, b.title.length > 150 ? b.title.slice(0, 148) + '…' : b.title, PAD, y, p.W - PAD * 2 - 170, { size: 24, lineH: 1.3 }) + 16;
        if (y > p.H - 150) break;
      }
      text(ctx, `${d.paused} tasks paused`, PAD, p.H - PAD - 20, { size: 22, color: C.soft });
    }
  }

  // ---------- Investments (center) ----------
  function drawApex(ctx, p) {
    const s = live.paper;
    header(ctx, p, 'Apex · paper scan', ...tagOf(s, 'paper'));
    if (!sourceState(ctx, p, s, 'the paper scan')) {
      const d = s.data;
      // funnel: scanned → setups → qualified
      const tiles = [[d.scanned, 'stocks scanned'], [d.setups, 'matched a setup'], [d.qualifiedCount, 'qualified']];
      const gap = 44, tw = (p.W - PAD * 2 - gap * 2) / 3;
      tiles.forEach(([n, label], i) => {
        const x = PAD + i * (tw + gap);
        roundRect(ctx, x, 140, tw, 104, 22); ctx.fillStyle = i === 2 ? C.ink : C.white; ctx.fill();
        text(ctx, n == null ? '–' : Number(n).toLocaleString(), x + 24, 196, { size: 46, weight: 600, display: true, color: i === 2 ? C.face : C.ink });
        text(ctx, label, x + 24, 228, { size: 22, color: i === 2 ? C.line : C.soft });
        if (i < 2) text(ctx, '›', x + tw + gap / 2, 206, { size: 44, color: C.soft, align: 'center' });
      });
      // table of top candidates. Entry and target are always shown.
      const cols = [['#', 0, 'left'], ['Symbol', 54, 'left'], ['Setup', 230, 'left'], ['Score', 470, 'right'], ['Entry', 620, 'right'], ['Stop', 760, 'right'], ['Target', 900, 'right'], ['R/R', 1012, 'right']];
      let y = 296;
      for (const [h, x, al] of cols) text(ctx, h.toUpperCase(), PAD + x, y, { size: 20, weight: 600, color: C.soft, align: al });
      y += 14;
      d.qualified.slice(0, 6).forEach((q, i) => {
        const ry = y + i * 62, id = 'pick-' + q.sym, hover = p.hoverId === id || (state.sel?.kind === 'apex' ? state.sel.id === q.sym : !state.sel && i === 0);
        if (hover) { roundRect(ctx, PAD - 12, ry + 4, p.W - PAD * 2 + 24, 58, 12); ctx.fillStyle = C.face2; ctx.fill(); }
        else rule(ctx, PAD, ry + 2, p.W - PAD * 2);
        const by = ry + 44;
        text(ctx, String(q.rank ?? i + 1), PAD, by, { size: 26, color: C.soft });
        text(ctx, q.sym, PAD + 54, by, { size: 30, weight: 600 });
        text(ctx, q.setupLabel || q.setup || '', PAD + 230, by, { size: 24, color: C.soft, max: 170 });
        text(ctx, num(q.composite, 1), PAD + 470, by, { size: 28, weight: 600, align: 'right' });
        text(ctx, money(q.entry), PAD + 620, by, { size: 26, align: 'right' });
        text(ctx, money(q.stop), PAD + 760, by, { size: 26, align: 'right', color: C.blocked });
        text(ctx, money(q.tp1), PAD + 900, by, { size: 26, align: 'right', color: C.moving });
        text(ctx, num(q.rr, 2), PAD + 1012, by, { size: 26, weight: 600, align: 'right' });
        p.region(id, PAD - 12, ry + 4, p.W - PAD * 2 + 24, 58, () => { state.sel = { kind: 'apex', id: q.sym }; act.redrawZone(); });
      });
      y += 6 * 62 + 44;
      // indicative batch: weights plus cash as one bar
      const b = d.batch;
      if (b?.picks?.length) {
        text(ctx, 'IF THE PAPER BATCH WERE PICKED TODAY', PAD, y, { size: 20, weight: 600, color: C.soft });
        const bx = PAD, bw = p.W - PAD * 2, by = y + 16, bh = 46;
        let x = bx;
        const segs = [...b.picks.map(k => [k.sym, k.weightPct]), ['Cash', b.cashPct]];
        const total = segs.reduce((t, k) => t + (k[1] || 0), 0) || 1;
        segs.forEach(([sym, w], i) => {
          const sw = bw * w / total;
          ctx.fillStyle = sym === 'Cash' ? C.line : i % 2 ? C.soft : C.ink;
          ctx.fillRect(x, by, sw - 3, bh);
          text(ctx, sym, x + 10, by + 31, { size: 22, weight: 600, color: sym === 'Cash' ? C.ink : C.face, max: sw - 16 });
          text(ctx, `${Math.round(w)}%`, x + 2, by + bh + 26, { size: 20, color: C.soft });
          x += sw;
        });
      }
      text(ctx, 'PAPER ONLY. Model output, not positions, orders or advice. Tap a row to analyse it.', PAD, p.H - PAD - 104, { size: 22, weight: 600, color: C.need });
    }
    p.button('open-portfolio', PAD, p.H - PAD - 80, p.W - PAD * 2, 80, 'Open Portfolio', () => act.openApp('portfolio'), { main: true });
  }

  function drawDetail(ctx, p) {
    if (state.sel?.kind === 'agentic' && live.agentic.state === 'ok') return drawAgenticName(ctx, p, live.agentic.data.names.find(n => n.ticker === state.sel.id) || live.agentic.data.names[0]);
    const s = live.paper;
    if (sourceState(ctx, p, s, 'the paper scan')) return;
    const q = s.data.qualified.find(x => x.sym === state.sel?.id) || s.data.qualified[0];
    if (!q) { text(ctx, 'No qualified candidates today.', p.W / 2, 300, { size: 34, align: 'center' }); return; }
    pill(ctx, 'APEX · PAPER', PAD, 96, C.need, C.needBg, 22);
    text(ctx, q.sym, PAD, 170, { size: 60, weight: 600, display: true });
    ctx.font = '600 60px "Space Grotesk",system-ui,sans-serif';
    const sw = ctx.measureText(q.sym).width;
    text(ctx, q.name || '', PAD + 20 + sw, 166, { size: 26, color: C.soft, max: p.W - PAD * 2 - 100 - sw });
    ctx.translate(0, 40);
    text(ctx, [q.setupLabel, q.sector, `rank ${q.rank}`].filter(Boolean).join('  ·  '), PAD, 186, { size: 26, color: C.soft });

    // price ladder: stop, entry, last, target on one scale
    const lx = PAD + 20, lw = p.W - PAD * 2 - 40, ly = 290;
    const vals = [q.stop, q.entry, q.last, q.tp1].filter(v => v != null);
    const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
    const X = v => lx + lw * (v - lo) / span;
    ctx.fillStyle = C.blockedBg; ctx.fillRect(X(q.stop), ly - 8, X(q.entry) - X(q.stop), 16);
    ctx.fillStyle = C.movingBg; ctx.fillRect(X(q.entry), ly - 8, X(q.tp1) - X(q.entry), 16);
    for (const [v, label, col, up] of [[q.stop, 'Stop', C.blocked, false], [q.entry, 'Entry', C.ink, true], [q.tp1, 'Target', C.moving, false]]) {
      if (v == null) continue;
      ctx.fillStyle = col; ctx.fillRect(X(v) - 3, ly - 26, 6, 52);
      const al = v === lo ? 'left' : v === hi ? 'right' : 'center';
      text(ctx, label.toUpperCase(), X(v), up ? ly - 76 : ly + 62, { size: 20, weight: 600, color: C.soft, align: al });
      text(ctx, money(v), X(v), up ? ly - 42 : ly + 96, { size: 30, weight: 600, color: col, align: al });
    }
    if (q.last != null) {
      ctx.beginPath(); ctx.arc(X(q.last), ly, 11, 0, Math.PI * 2); ctx.fillStyle = C.lamp; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke();
    }
    text(ctx, `Last ${money(q.last)}  ·  reward/risk ${num(q.rr, 2)}  ·  ${q.stopBasis || ''}`, PAD, 434, { size: 24, color: C.soft, max: p.W - PAD * 2 });

    const stats = [
      ['Score', num(q.composite, 2)], ['Momentum', num(q.momentum, 1)], ['Fundamental', num(q.fundamental, 1)], ['RSI', num(q.rsi, 0)],
      ['Rel. volume', num(q.relVol, 2)], ['Rev. growth', q.revGrowthPct == null ? '–' : `${Math.round(q.revGrowthPct)}%`],
      ['P/E', q.pe == null ? '–' : `${num(q.pe, 1)} ${q.peType || ''}`], ['Mkt cap', q.marketCapB == null ? '–' : `$${num(q.marketCapB, 1)}B`],
    ];
    const cols = 4, gap = 16, tw = (p.W - PAD * 2 - gap * 3) / cols, th = 112;
    stats.forEach(([k, v], i) => {
      const x = PAD + (i % cols) * (tw + gap), y = 470 + Math.floor(i / cols) * (th + gap);
      roundRect(ctx, x, y, tw, th, 18); ctx.fillStyle = C.white; ctx.fill();
      text(ctx, k.toUpperCase(), x + 18, y + 38, { size: 18, weight: 600, color: C.soft });
      text(ctx, v, x + 18, y + 88, { size: 34, weight: 600, display: true, max: tw - 30 });
    });
    let y = 470 + 2 * (th + gap) + 34;
    if (q.why) y = wrap(ctx, q.why, PAD, y, p.W - PAD * 2, { size: 28, weight: 500 }) + 6;
    if (q.earningsDate) { text(ctx, `Earnings ${q.earningsDate}`, PAD, y + 6, { size: 24, color: C.soft }); y += 40; }
    if (q.statusReason) wrap(ctx, q.statusReason, PAD, y + 6, p.W - PAD * 2, { size: 22, color: C.soft });
    ctx.translate(0, -40);
  }

  // ---------- Agentic (its own screen, never mixed with Apex) ----------
  const entryShort = e => String(e ?? '–').split(' (')[0];
  function drawAgentic(ctx, p) {
    const s = live.agentic;
    header(ctx, p, 'Agentic · targets', ...tagOf(s, 'agentic'));
    if (!sourceState(ctx, p, s, 'Agentic targets')) {
      const d = s.data;
      const cols = [['Ticker', 0, 'left'], ['Target weight', 150, 'left'], ['Entry zone', 640, 'right'], ['Stop', 800, 'right'], ['Target', 1012, 'right']];
      let y = 176;
      for (const [h, x, al] of cols) text(ctx, h.toUpperCase(), PAD + x, y, { size: 20, weight: 600, color: C.soft, align: al });
      y += 14;
      const maxW = Math.max(...d.names.map(n => n.weightPct || 0), 1);
      d.names.slice(0, 10).forEach((n, i) => {
        const ry = y + i * 62, id = 'ag-' + n.ticker, hover = p.hoverId === id || (state.sel?.kind === 'agentic' && state.sel.id === n.ticker);
        if (hover) { roundRect(ctx, PAD - 12, ry + 4, p.W - PAD * 2 + 24, 58, 12); ctx.fillStyle = C.face2; ctx.fill(); }
        else rule(ctx, PAD, ry + 2, p.W - PAD * 2);
        const by = ry + 44;
        text(ctx, n.ticker, PAD, by, { size: 30, weight: 600 });
        ctx.fillStyle = C.ink; ctx.fillRect(PAD + 150, ry + 22, 230 * (n.weightPct || 0) / maxW, 22);
        text(ctx, `${num(n.weightPct, 1)}%`, PAD + 150 + 230 * (n.weightPct || 0) / maxW + 12, by, { size: 26, weight: 600 });
        text(ctx, entryShort(n.entry), PAD + 640, by, { size: 26, align: 'right' });
        text(ctx, money(n.stop), PAD + 800, by, { size: 26, align: 'right', color: C.blocked });
        text(ctx, money(n.target), PAD + 1012, by, { size: 26, align: 'right', color: C.moving });
        p.region(id, PAD - 12, ry + 4, p.W - PAD * 2 + 24, 58, () => { state.sel = { kind: 'agentic', id: n.ticker }; act.redrawZone(); });
      });
      text(ctx, 'REAL ACCOUNT TARGETS. Weights only: no balances, orders or fills shown here.', PAD, p.H - PAD - 104, { size: 22, weight: 600, color: C.moving });
    }
    p.button('open-portfolio-a', PAD, p.H - PAD - 80, p.W - PAD * 2, 80, 'Open Portfolio', () => act.openApp('portfolio'), { main: true });
  }

  function drawAgenticName(ctx, p, n) {
    pill(ctx, 'AGENTIC · REAL TARGET', PAD, 96, C.moving, C.movingBg, 22);
    text(ctx, n.ticker, PAD, 190, { size: 72, weight: 600, display: true });
    text(ctx, n.sector || '', PAD, 236, { size: 26, color: C.soft });
    const tiles = [['Target weight', `${num(n.weightPct, 1)}%`], ['Stop', money(n.stop)], ['Target', money(n.target)]];
    const gap = 16, tw = (p.W - PAD * 2 - gap * 2) / 3;
    tiles.forEach(([k, v], i) => {
      const x = PAD + i * (tw + gap);
      roundRect(ctx, x, 280, tw, 130, 18); ctx.fillStyle = C.white; ctx.fill();
      text(ctx, k.toUpperCase(), x + 18, 322, { size: 20, weight: 600, color: C.soft });
      text(ctx, v, x + 18, 384, { size: 46, weight: 600, display: true, color: i === 1 ? C.blocked : i === 2 ? C.moving : C.ink });
    });
    text(ctx, 'ENTRY', PAD, 470, { size: 20, weight: 600, color: C.soft });
    let y = wrap(ctx, String(n.entry ?? '–'), PAD, 512, p.W - PAD * 2, { size: 30, weight: 500 }) + 24;
    text(ctx, 'THESIS', PAD, y, { size: 20, weight: 600, color: C.soft });
    const th = String(n.thesis || '');
    wrap(ctx, th.length > 420 ? th.slice(0, 418) + '…' : th, PAD, y + 42, p.W - PAD * 2, { size: 28, lineH: 1.4 });
  }

  // ---------- Sports: a wide scoreboard wall, plus a game screen ----------
  function drawBoard(ctx, p) {
    const s = live.nfl;
    header(ctx, p, s.state === 'ok' ? `NFL · week ${s.data.week} finals` : 'NFL', ...tagOf(s, 'nfl'));
    if (sourceState(ctx, p, s, 'NFL results')) return;
    const games = s.data.games.slice(0, 16);
    const cols = 4, gap = 20, tw = (p.W - PAD * 2 - gap * 3) / cols, th = 164;
    const cur = state.game || games[0]?.id;
    games.forEach((g, i) => {
      const x = PAD + (i % cols) * (tw + gap), y = 150 + Math.floor(i / cols) * (th + 14), id = 'game-' + g.id, hover = p.hoverId === id || cur === g.id;
      roundRect(ctx, x, y, tw, th, 18); ctx.fillStyle = hover ? C.face2 : C.white; ctx.fill();
      if (hover) { ctx.strokeStyle = C.lamp; ctx.lineWidth = 5; ctx.stroke(); }
      [[g.away, g.awayScore, g.awayScore > g.homeScore], [g.home, g.homeScore, g.homeScore > g.awayScore]].forEach(([team, score, won], k) => {
        const ty = y + 62 + k * 70;
        text(ctx, team, x + 24, ty, { size: 44, weight: won ? 600 : 400, display: true, color: won ? C.ink : C.soft });
        text(ctx, String(score), x + tw - 24, ty, { size: 52, weight: won ? 600 : 400, display: true, align: 'right', color: won ? C.ink : C.soft });
      });
      p.region(id, x, y, tw, th, () => { state.game = g.id; act.redrawZone(); });
    });
  }

  function appRow(p) {
    const bw = (p.W - PAD * 2 - 40) / 3, by = p.H - PAD - 80;
    p.button('open-sports', PAD, by, bw, 80, 'Sports Hub', () => act.openApp('sports'), { main: true, size: 28 });
    p.button('open-survivor', PAD + bw + 20, by, bw, 80, 'Survivor', () => act.openApp('survivor'), { size: 28 });
    p.button('open-caddie', PAD + (bw + 20) * 2, by, bw, 80, 'Caddie HQ', () => act.openApp('caddie'), { size: 28 });
  }

  function drawGame(ctx, p) {
    const s = live.nfl;
    if (sourceState(ctx, p, s, 'NFL results')) { appRow(p); return; }
    const g = s.data.games.find(x => x.id === state.game) || s.data.games[0];
    const aw = g.awayScore > g.homeScore, mid = p.W / 2;
    text(ctx, g.away, mid - 250, 250, { size: 64, weight: 600, display: true, align: 'center', color: aw ? C.ink : C.soft });
    text(ctx, String(g.awayScore), mid - 80, 256, { size: 96, weight: 600, display: true, align: 'center', color: aw ? C.ink : C.soft });
    text(ctx, String(g.homeScore), mid + 80, 256, { size: 96, weight: 600, display: true, align: 'center', color: aw ? C.soft : C.ink });
    text(ctx, g.home, mid + 250, 250, { size: 64, weight: 600, display: true, align: 'center', color: aw ? C.soft : C.ink });
    text(ctx, new Date(g.date).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) + '  ·  final', mid, 310, { size: 24, color: C.soft, align: 'center' });
    const rows = [['Passing EPA', 'passEPA'], ['Rushing EPA', 'rushEPA']];
    const a = g.sides[g.away], h = g.sides[g.home];
    const maxAbs = Math.max(1, ...rows.flatMap(([, k]) => [Math.abs(a[k] ?? 0), Math.abs(h[k] ?? 0)]));
    const half = (p.W - PAD * 2) / 2 - 120;
    rows.forEach(([label, k], i) => {
      const y = 400 + i * 130;
      text(ctx, label.toUpperCase(), mid, y, { size: 20, weight: 600, color: C.soft, align: 'center' });
      for (const [side, dir] of [[a, -1], [h, 1]]) {
        const v = side[k];
        if (v == null) continue;
        const w = half * Math.abs(v) / maxAbs;
        ctx.fillStyle = v >= 0 ? C.moving : C.blocked;
        ctx.fillRect(dir < 0 ? mid - 60 - w : mid + 60, y + 22, w, 40);
        text(ctx, (v > 0 ? '+' : '') + num(v, 1), dir < 0 ? mid - 72 - w : mid + 72 + w, y + 52, { size: 28, weight: 600, align: dir < 0 ? 'right' : 'left' });
      }
    });
    const y = 690;
    for (const [side, x, al, team] of [[a, PAD, 'left', g.away], [h, p.W - PAD, 'right', g.home]]) {
      text(ctx, `${team} QB`, x, y, { size: 20, weight: 600, color: C.soft, align: al });
      text(ctx, side.qb || '–', x, y + 44, { size: 34, weight: 600, display: true, align: al });
      if (side.plays) text(ctx, `${Math.round(100 * side.success / side.plays)}% success on ${side.plays} plays`, x, y + 84, { size: 24, color: C.soft, align: al });
    }
    text(ctx, 'EPA: expected points added. Green helped the offense, red hurt it.', mid, y + 140, { size: 22, color: C.soft, align: 'center' });
    appRow(p);
  }

  // ---------- Study (center) ----------
  function drawStudy(ctx, p) {
    const st = state.study, n = CARDS.length;
    header(ctx, p, 'FP513 deck', `${st.got.size} of ${n} learned`);
    roundRect(ctx, PAD, 140, p.W - PAD * 2, 12, 6); ctx.fillStyle = C.face2; ctx.fill();
    roundRect(ctx, PAD, 140, Math.max(12, (p.W - PAD * 2) * st.got.size / n), 12, 6); ctx.fillStyle = C.ink; ctx.fill();
    const cx = PAD, cy = 180, cw = p.W - PAD * 2, ch = 420;
    if (st.pos >= st.order.length) {
      roundRect(ctx, cx, cy, cw, ch, 28); ctx.fillStyle = C.white; ctx.fill();
      text(ctx, 'Deck complete', cx + cw / 2, cy + 170, { size: 48, weight: 600, display: true, align: 'center' });
      text(ctx, `${st.got.size} of ${n} cards learned`, cx + cw / 2, cy + 230, { size: 30, color: C.soft, align: 'center' });
      p.button('restart', cx + cw / 2 - 180, cy + 270, 360, 80, 'Start over', act.restartDeck, { main: true });
    } else {
      const [q, a] = CARDS[st.order[st.pos]];
      const hover = p.hoverId === 'flip';
      roundRect(ctx, cx, cy, cw, ch, 28); ctx.fillStyle = C.white; ctx.fill();
      ctx.strokeStyle = hover ? C.lamp : C.line; ctx.lineWidth = hover ? 5 : 2; ctx.stroke();
      text(ctx, st.flipped ? 'ANSWER' : 'QUESTION', cx + 36, cy + 62, { size: 24, weight: 600, color: C.soft });
      wrap(ctx, st.flipped ? a : q, cx + 36, cy + 140, cw - 72, { size: 46, weight: 500, color: C.ink, lineH: 1.3 });
      text(ctx, st.flipped ? 'Tap to flip back' : 'Tap the card to see the answer', cx + 36, cy + ch - 32, { size: 28, color: C.soft });
      p.region('flip', cx, cy, cw, ch, () => { st.flipped = !st.flipped; act.redrawZone(); });
      const bw = (cw - 20) / 2;
      p.button('again', cx, cy + ch + 24, bw, 84, 'Again', () => act.answer(false));
      p.button('got', cx + bw + 20, cy + ch + 24, bw, 84, 'Got it', () => act.answer(true), { main: true });
    }
  }

  // The session screen: focus timer and progress, on the wall beside the desk.
  function drawSession(ctx, p) {
    const st = state.study, n = CARDS.length, t = state.timer;
    header(ctx, p, 'Study session', 'FP513');
    const cx = p.W / 2, cy = 360, r = 170;
    ctx.lineWidth = 26; ctx.strokeStyle = C.face2; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = C.ink; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, t.left / t.total)); ctx.stroke(); ctx.lineCap = 'butt';
    text(ctx, t.left <= 0 ? 'Done' : fmtClock(t.left), cx, cy + 28, { size: 88, weight: 600, display: true, align: 'center' });
    text(ctx, 'FOCUS TIMER', cx, cy - 70, { size: 20, weight: 600, color: C.soft, align: 'center' });
    const bw = (p.W - PAD * 2 - 20) / 2;
    p.button('timer', PAD, 580, bw, 84, t.running ? 'Pause' : 'Start', act.toggleTimer, { main: !t.running });
    p.button('timer-reset', PAD + bw + 20, 580, bw, 84, 'Reset', act.resetTimer);
    text(ctx, `${st.got.size} of ${n} cards learned`, PAD, 716, { size: 28, weight: 600 });
    text(ctx, `${Math.max(0, st.order.length - st.pos)} left in this pass`, p.W - PAD, 716, { size: 24, color: C.soft, align: 'right' });
    p.button('open-cfp', PAD, p.H - PAD - 80, p.W - PAD * 2, 80, 'Open CFP Study Lab', () => act.openApp('cfp'));
  }

  // ---------- Today (right panel): one real line per room, tap to go there ----------
  function drawBrief(ctx, p) {
    const now = new Date();
    header(ctx, p, 'Today', now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    text(ctx, now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }), PAD, 160, { size: 28, color: C.soft });
    const o = live.ops, s = live.paper, f = live.nfl;
    const top = s.state === 'ok' ? s.data.qualified[0] : null;
    const lines = [
      ['ops', o.state === 'ok' ? `${o.data.needs.length} need you, ${o.data.blocked.length} blocked` : o.state === 'loading' ? 'Loading Operations…' : 'Operations unavailable', 'Operations'],
      ['invest', s.state === 'ok' ? `${s.data.qualifiedCount} paper candidates${top ? `, top ${top.sym}` : ''}` : s.state === 'loading' ? 'Loading the scan…' : 'Scan unavailable', 'Investments'],
      ['sports', f.state === 'ok' ? `NFL week ${f.data.week}: ${f.data.games.length} finals` : f.state === 'loading' ? 'Loading NFL…' : 'NFL unavailable', 'Sports'],
      ['study', `FP513: ${CARDS.length - state.study.got.size} cards to go`, 'Study'],
    ];
    let y = 236;
    for (const [zone, left, right] of lines) {
      const id = 'go-' + zone;
      if (p.hoverId === id) { roundRect(ctx, PAD - 12, y - 42, p.W - PAD * 2 + 24, 60, 12); ctx.fillStyle = C.face2; ctx.fill(); }
      listRow(ctx, p, y, left, right);
      p.region(id, PAD - 12, y - 42, p.W - PAD * 2 + 24, 60, () => act.setDock(zone));
      y += 62;
    }
    text(ctx, 'OPEN AN APP', PAD, y + 14, { size: 24, weight: 600, color: C.soft });
    const cols = 2, gap = 16, tw = (p.W - PAD * 2 - gap) / cols, th = 88;
    APPS.forEach((app, i) => {
      const x = PAD + (i % cols) * (tw + gap), ty = y + 36 + Math.floor(i / cols) * (th + gap);
      const hover = p.hoverId === 'app-' + app.id;
      roundRect(ctx, x, ty, tw, th, 18); ctx.fillStyle = hover ? C.line : C.face2; ctx.fill();
      if (hover) { ctx.strokeStyle = C.lamp; ctx.lineWidth = 4; ctx.stroke(); }
      text(ctx, app.name, x + 22, ty + 40, { size: 28, weight: 600, max: tw - 40 });
      text(ctx, app.note, x + 22, ty + 70, { size: 22, color: C.soft });
      p.region('app-' + app.id, x, ty, tw, th, () => act.openApp(app.id));
    });
  }

  // ---------- Investments chart wall (Apex and Agentic on separate screens, always labelled) ----------
  const pctOf = (a, b) => (a == null || b == null || !b ? null : (a - b) / b * 100);
  const firstNum = s => { const m = String(s ?? '').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? Number(m[0]) : null; };
  function cardBox(ctx, x, y, w, h, title) {
    roundRect(ctx, x, y, w, h, 22); ctx.fillStyle = C.white; ctx.fill();
    ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, title.toUpperCase(), x + 24, y + 42, { size: 22, weight: 600, color: C.soft });
  }
  function selected(kind, id) { return state.sel?.kind === kind && state.sel.id === id; }
  const pick = (kind, id) => () => { state.sel = { kind, id }; act.redrawZone(); };

  function drawApexChart(ctx, p) {
    const s = live.paper;
    header(ctx, p, 'Apex · paper charts', ...tagOf(s, 'paper'));
    pill(ctx, 'PAPER ONLY', PAD, 158, C.need, C.needBg, 22);
    if (sourceState(ctx, p, s, 'the paper scan', 360)) return;
    const qs = s.data.qualified.slice(0, 10);
    if (!qs.length) { text(ctx, 'No qualified candidates in this scan.', p.W / 2, 400, { size: 34, align: 'center' }); return; }
    const top = 190, gap = 24, h = p.H - top - PAD, lw = (p.W - PAD * 2 - gap) * 0.54, rw = p.W - PAD * 2 - gap - lw;

    // 1. score vs reward/risk; bubble size = market cap
    const bx = PAD, by = top;
    cardBox(ctx, bx, by, lw, h, 'Score vs reward/risk · size = market cap');
    const px0 = bx + 86, px1 = bx + lw - 56, py0 = by + h - 70, py1 = by + 150;
    const xs = qs.map(q => q.composite).filter(v => v != null), ys = qs.map(q => q.rr).filter(v => v != null);
    const xlo = Math.min(...xs), xhi = Math.max(...xs), yhi = Math.max(3, ...ys);
    const xlo2 = xlo - (xhi - xlo || 1) * 0.1, xhi2 = xhi + (xhi - xlo || 1) * 0.1;
    const X = v => px0 + (px1 - px0) * (v - xlo2) / (xhi2 - xlo2), Y = v => py0 - (py0 - py1) * v / yhi;
    ctx.lineWidth = 2;
    for (let v = 0; v <= yhi; v += yhi > 6 ? 2 : 1) {
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(px0, Y(v)); ctx.lineTo(px1, Y(v)); ctx.stroke();
      text(ctx, `${v}×`, px0 - 14, Y(v) + 8, { size: 20, color: C.soft, align: 'right' });
    }
    // 2:1 line: setups above it pay at least twice what they risk
    ctx.setLineDash([10, 8]); ctx.strokeStyle = C.moving; ctx.beginPath(); ctx.moveTo(px0, Y(2)); ctx.lineTo(px1, Y(2)); ctx.stroke(); ctx.setLineDash([]);
    text(ctx, '2:1', px1, Y(2) - 10, { size: 20, weight: 600, color: C.moving, align: 'right' });
    text(ctx, 'score →', (px0 + px1) / 2, py0 + 44, { size: 20, color: C.soft, align: 'center' });
    text(ctx, `${num(xlo, 1)}`, X(xlo), py0 + 44, { size: 20, color: C.soft, align: 'center' });
    text(ctx, `${num(xhi, 1)}`, X(xhi), py0 + 44, { size: 20, color: C.soft, align: 'center' });
    const caps = qs.map(q => q.marketCapB || 1), cmax = Math.max(...caps);
    const setups = [...new Set(qs.map(q => q.setupLabel || q.setup || ''))];
    // largest first so small bubbles stay tappable on top
    [...qs].sort((a, b) => (b.marketCapB || 1) - (a.marketCapB || 1)).forEach(q => {
      if (q.composite == null || q.rr == null) return;
      const cx = X(q.composite), cy = Y(Math.min(q.rr, yhi)), r = 14 + 30 * Math.sqrt((q.marketCapB || 1) / cmax);
      const col = C.series[setups.indexOf(q.setupLabel || q.setup || '') % C.series.length];
      const id = 'bub-' + q.sym, on = selected('apex', q.sym) || p.hoverId === id;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.globalAlpha = on ? 0.95 : 0.55; ctx.fillStyle = col; ctx.fill(); ctx.globalAlpha = 1;
      ctx.lineWidth = on ? 5 : 2; ctx.strokeStyle = on ? C.ink : col; ctx.stroke();
      text(ctx, q.sym, cx, cy - r - 10, { size: 22, weight: 600, align: 'center' });
      p.region(id, cx - r, cy - r, r * 2, r * 2, pick('apex', q.sym));
    });
    let lx = px0;
    setups.forEach((name, i) => {
      if (!name) return;
      ctx.fillStyle = C.series[i % C.series.length]; ctx.beginPath(); ctx.arc(lx + 8, by + 76, 8, 0, Math.PI * 2); ctx.fill();
      ctx.font = '500 20px "Inter",system-ui,sans-serif';
      text(ctx, name, lx + 22, by + 83, { size: 20, color: C.soft });
      lx += ctx.measureText(name).width + 50;
    });

    // 2. where each price sits between its stop and target, in % from entry
    const rx = PAD + lw + gap;
    cardBox(ctx, rx, by, rw, h, 'Stop · entry · target');
    const rows = qs.slice(0, 8), lo = Math.min(-5, ...rows.map(q => pctOf(q.stop, q.entry) ?? 0)), hi = Math.max(5, ...rows.map(q => pctOf(q.tp1, q.entry) ?? 0));
    const ax0 = rx + 120, ax1 = rx + rw - 30, A = v => ax0 + (ax1 - ax0) * (v - lo) / (hi - lo);
    const rowH = Math.min(78, (h - 150) / rows.length);
    ctx.strokeStyle = C.soft; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(A(0), by + 70); ctx.lineTo(A(0), by + h - 50); ctx.stroke();
    text(ctx, `${Math.round(lo)}%`, ax0, by + h - 18, { size: 20, color: C.blocked });
    text(ctx, 'entry', A(0), by + h - 18, { size: 20, color: C.soft, align: 'center' });
    text(ctx, `+${Math.round(hi)}%`, ax1, by + h - 18, { size: 20, color: C.moving, align: 'right' });
    rows.forEach((q, i) => {
      const cy = by + 100 + i * rowH + rowH / 2, id = 'rng-' + q.sym, on = selected('apex', q.sym) || p.hoverId === id;
      if (on) { roundRect(ctx, rx + 10, cy - rowH / 2 + 4, rw - 20, rowH - 8, 12); ctx.fillStyle = C.face2; ctx.fill(); }
      text(ctx, q.sym, rx + 24, cy + 9, { size: 26, weight: 600, max: 92 });
      const sp = pctOf(q.stop, q.entry), tp = pctOf(q.tp1, q.entry), lp = pctOf(q.last, q.entry);
      if (sp != null) { ctx.fillStyle = C.blockedBg; ctx.fillRect(A(sp), cy - 11, A(0) - A(sp), 22); ctx.fillStyle = C.blocked; ctx.fillRect(A(sp) - 2, cy - 15, 4, 30); }
      if (tp != null) { ctx.fillStyle = C.movingBg; ctx.fillRect(A(0), cy - 11, A(tp) - A(0), 22); ctx.fillStyle = C.moving; ctx.fillRect(A(tp) - 2, cy - 15, 4, 30); }
      if (lp != null) { ctx.beginPath(); ctx.arc(A(Math.max(lo, Math.min(hi, lp))), cy, 10, 0, Math.PI * 2); ctx.fillStyle = C.lamp; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.face; ctx.stroke(); }
      p.region(id, rx + 10, cy - rowH / 2, rw - 20, rowH, pick('apex', q.sym));
    });
    ctx.beginPath(); ctx.arc(rx + 32, by + 76, 8, 0, Math.PI * 2); ctx.fillStyle = C.lamp; ctx.fill();
    text(ctx, 'last price', rx + 48, by + 83, { size: 20, color: C.soft });
  }

  function drawAgenticChart(ctx, p) {
    const s = live.agentic;
    header(ctx, p, 'Agentic · target mix', ...tagOf(s, 'agentic'));
    pill(ctx, 'REAL ACCOUNT TARGETS · WEIGHTS ONLY', PAD, 158, C.moving, C.movingBg, 22);
    if (sourceState(ctx, p, s, 'Agentic targets', 360)) return;
    const names = s.data.names.filter(n => n.weightPct > 0);
    if (!names.length) { text(ctx, 'No target weights in this file.', p.W / 2, 400, { size: 34, align: 'center' }); return; }
    const top = 190, gap = 24, h = p.H - top - PAD, lw = (p.W - PAD * 2 - gap) * 0.46, rw = p.W - PAD * 2 - gap - lw;

    // 1. donut of target weights; the rest of 100% is unallocated
    cardBox(ctx, PAD, top, lw, h, 'Target weights');
    const slices = names.slice(0, 7).map(n => [n.ticker, n.weightPct]);
    const restN = names.slice(7).reduce((t, n) => t + n.weightPct, 0);
    if (restN > 0) slices.push([`${names.length - 7} more`, restN]);
    const used = slices.reduce((t, x) => t + x[1], 0), free = Math.max(0, 100 - used);
    const cx = PAD + lw * 0.28, cy = top + h * 0.55, R = Math.min(lw * 0.22, h * 0.36), r0 = R * 0.62;
    let a = -Math.PI / 2;
    const all = [...slices, ...(free > 0.05 ? [['Unallocated', free]] : [])], tot = Math.max(100, used);
    all.forEach(([name, w], i) => {
      const da = Math.PI * 2 * w / tot, id = 'don-' + name, isFree = name === 'Unallocated';
      const on = !isFree && (selected('agentic', name) || p.hoverId === id);
      ctx.beginPath(); ctx.arc(cx, cy, on ? R + 12 : R, a + 0.012, a + da - 0.012); ctx.arc(cx, cy, r0, a + da - 0.012, a + 0.012, true); ctx.closePath();
      ctx.fillStyle = isFree ? C.line : C.series[i % C.series.length]; ctx.fill();
      a += da;
    });
    text(ctx, String(names.length), cx, cy + 6, { size: 64, weight: 600, display: true, align: 'center' });
    text(ctx, 'names', cx, cy + 42, { size: 22, color: C.soft, align: 'center' });
    // legend doubles as the tap target for each slice
    const lx = PAD + lw * 0.53, lh = Math.min(64, (h - 110) / all.length);
    all.forEach(([name, w], i) => {
      const ly = top + 90 + i * lh, id = 'don-' + name, isFree = name === 'Unallocated', isMore = / more$/.test(name);
      const on = !isFree && !isMore && (selected('agentic', name) || p.hoverId === id);
      if (on) { roundRect(ctx, lx - 14, ly, PAD + lw - lx, lh - 6, 10); ctx.fillStyle = C.face2; ctx.fill(); }
      roundRect(ctx, lx, ly + lh / 2 - 12, 20, 20, 5); ctx.fillStyle = isFree ? C.line : C.series[i % C.series.length]; ctx.fill();
      text(ctx, name, lx + 32, ly + lh / 2 + 6, { size: 24, weight: 600, max: PAD + lw - lx - 130 });
      text(ctx, `${num(w, 1)}%`, PAD + lw - 24, ly + lh / 2 + 6, { size: 24, color: C.soft, align: 'right' });
      if (!isFree && !isMore) p.region(id, lx - 14, ly, PAD + lw - lx, lh - 6, pick('agentic', name));
    });

    // 2. by sector
    const rx = PAD + lw + gap, sh = Math.round(h * 0.42);
    cardBox(ctx, rx, top, rw, sh, 'By sector');
    const sec = {};
    for (const n of names) sec[n.sector || 'Other'] = (sec[n.sector || 'Other'] || 0) + n.weightPct;
    const secs = Object.entries(sec).sort((x, y) => y[1] - x[1]).slice(0, 5), smax = Math.max(...secs.map(x => x[1]));
    const sRow = (sh - 80) / Math.max(secs.length, 1);
    secs.forEach(([name, w], i) => {
      const y = top + 70 + i * sRow + sRow / 2;
      text(ctx, name, rx + 24, y + 8, { size: 22, max: 190 });
      const bw = (rw - 330) * w / smax;
      roundRect(ctx, rx + 226, y - 12, Math.max(6, bw), 24, 6); ctx.fillStyle = C.series[0]; ctx.fill();
      text(ctx, `${num(w, 1)}%`, rx + 236 + bw, y + 8, { size: 22, weight: 600 });
    });

    // 3. risk vs reward per name: % down to stop and % up to target from the entry
    const ry = top + sh + gap, rh = h - sh - gap;
    cardBox(ctx, rx, ry, rw, rh, 'Risk ← entry → reward');
    const rows = names.slice(0, 6).map(n => { const e = firstNum(n.entry); return [n.ticker, pctOf(n.stop, e), pctOf(n.target, e)]; });
    const lo = Math.min(-5, ...rows.map(r => r[1] ?? 0)), hi = Math.max(5, ...rows.map(r => r[2] ?? 0));
    const ax0 = rx + 190, ax1 = rx + rw - 90, A = v => ax0 + (ax1 - ax0) * (v - lo) / (hi - lo), rr = (rh - 80) / rows.length;
    ctx.strokeStyle = C.soft; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(A(0), ry + 60); ctx.lineTo(A(0), ry + rh - 14); ctx.stroke();
    rows.forEach(([t, sp, tp], i) => {
      const y = ry + 66 + i * rr + rr / 2, id = 'rr-' + t, on = selected('agentic', t) || p.hoverId === id;
      if (on) { roundRect(ctx, rx + 10, y - rr / 2 + 2, rw - 20, rr - 4, 10); ctx.fillStyle = C.face2; ctx.fill(); }
      text(ctx, t, rx + 24, y + 8, { size: 22, weight: 600, max: 90 });
      const bh = Math.min(20, rr - 12);
      if (sp != null) { ctx.fillStyle = C.blocked; ctx.fillRect(A(sp), y - bh / 2, A(0) - A(sp), bh); text(ctx, `${Math.round(sp)}%`, A(sp) - 8, y + 7, { size: 18, color: C.blocked, align: 'right' }); }
      if (tp != null) { ctx.fillStyle = C.moving; ctx.fillRect(A(0), y - bh / 2, A(tp) - A(0), bh); text(ctx, `+${Math.round(tp)}%`, A(tp) + 8, y + 7, { size: 18, color: C.moving }); }
      if (sp == null && tp == null) text(ctx, 'no entry price', A(0) + 10, y + 7, { size: 18, color: C.soft });
      p.region(id, rx + 10, y - rr / 2, rw - 20, rr, pick('agentic', t));
    });
  }

  return { needs: drawOps, health: drawOpsCenter, today: drawBrief, apex: drawApex, agentic: drawAgentic, apexChart: drawApexChart, agenticChart: drawAgenticChart, detail: drawDetail, board: drawBoard, game: drawGame, deck: drawStudy, session: drawSession };
}
