// What each panel shows. All figures come from live.js (real, public data) or the study deck.
import { C, text, wrap, pill, rule, roundRect } from './panel.js?v=a41dfc8';
import { APPS, CARDS } from './content.js?v=a41dfc8';
import { live, stamp, loadLive, isStale } from './live.js?v=a41dfc8';
import { makeInvestViews } from './invest.js?v=a41dfc8';

const PAD = 44;
const WHO = { chatgpt: 'ChatGPT', claude: 'Claude', third: 'Third party', jack: 'You' };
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

  // ---------- Investments: four screens built for the headset, in invest.js ----------
  const inv = makeInvestViews({ state, act });

  return { needs: drawOps, health: drawOpsCenter, today: drawBrief, ...inv.views, tickerText: inv.tickerText, board: drawBoard, game: drawGame, deck: drawStudy, session: drawSession };
}
