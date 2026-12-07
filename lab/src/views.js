// Read-only room panels. Keep the top strip free for the shared move and focus controls.
import { C, text, rule, roundRect } from './panel.js?v=d589df7';
import { APPS, CARDS } from './content.js?v=d589df7';
import { live, stamp, loadLive, isStale } from './live.js?v=d589df7';
import { makeInvestViews } from './invest.js?v=d589df7';

const PAD = 44;
const WHO = { chatgpt: 'ChatGPT', claude: 'Claude', third: 'Third party', jack: 'You' };
const cyan = '#74d8ee';
const dateLabel = (iso) => {
  if (!iso) return '';
  const d = new Date(/^\d{4}-\d\d-\d\d$/.test(iso) ? iso + 'T12:00:00' : iso);
  return Number.isFinite(+d) ? d.toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
};
function box(ctx, x, y, w, h, color, radius = 15) {
  roundRect(ctx, x, y, w, h, Math.min(radius, w / 2, h / 2));
  ctx.fillStyle = color;
  ctx.fill();
}
function heading(ctx, p, label, tag = '', color = C.soft) {
  const w = p.W - PAD * 2;
  text(ctx, label, PAD, 119, { size: 48, display: true, weight: 600, max: w * 0.54 });
  text(ctx, tag, p.W - PAD, 117, { size: 30, color, align: 'right', max: w * 0.46 });
  rule(ctx, PAD, 148, w);
}
function stampFor(key) {
  const s = live[key];
  return s.state === 'ok' ? (isStale(key) ? 'Stale · ' : '') + (stamp(s.data.asOf) || 'Undated') : '';
}
function ready(ctx, p, label, key) {
  const s = live[key];
  heading(ctx, p, label, stampFor(key), isStale(key) ? C.blocked : C.soft);
  if (s.state === 'ok') return true;
  const loading = s.state === 'loading',
    x = p.W / 2;
  text(ctx, loading ? 'Loading…' : 'Source unavailable', x, 340, { size: 48, weight: 600, align: 'center' });
  if (!loading) {
    text(ctx, s.error || '', x, 400, { size: 32, color: C.soft, align: 'center', max: p.W - 2 * PAD });
    p.button('retry', x - 150, 452, 300, 84, 'Try again', () => loadLive(), { main: true });
  }
  return false;
}

// Break even long strings into readable lines so every detail can be paged.
function lines(ctx, message, width, size) {
  ctx.font = '400 ' + size + 'px "Inter","Segoe UI",system-ui,sans-serif';
  const result = [];
  for (const paragraph of String(message).split('\n')) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (ctx.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) result.push(line);
      line = '';
      for (const ch of word) {
        if (ctx.measureText(line + ch).width > width) {
          result.push(line);
          line = '';
        }
        line += ch;
      }
    }
    result.push(line);
  }
  return result;
}

export function makeViews({ state, act }) {
  const redraw = act.redrawZone;
  const pages = {};
  let queue = 'needs',
    detail = null,
    areaName = null;
  function page(ctx, p, key, rows, limit, y) {
    const total = Math.max(1, Math.ceil(rows.length / limit));
    const i = (pages[key] = Math.min(pages[key] || 0, total - 1));
    const step = (n) => () => {
      pages[key] = i + n;
      redraw();
    };
    if (total > 1) {
      if (i) p.button(key + '-prev', PAD, y, 220, 80, 'Previous', step(-1));
      if (i + 1 < total) p.button(key + '-next', p.W - PAD - 220, y, 220, 80, 'Next', step(1));
      text(ctx, i + 1 + ' / ' + total, p.W / 2, y + 51, { size: 34, align: 'center' });
    }
    return rows.slice(i * limit, (i + 1) * limit);
  }

  function drawOps(ctx, p) {
    const w = p.W - 2 * PAD;
    p.button('open-ops', PAD, p.H - PAD - 80, w, 80, 'Open Operations HQ', () => act.openApp('ops'), {
      main: true,
    });
    if (!ready(ctx, p, live.ops.data?.partial ? 'Partial queue' : 'Action queue', 'ops')) return;
    const d = live.ops.data,
      items = d[queue];
    const selected = items.find((n) => n.title === detail);
    if (selected) {
      p.button('queue-back', PAD, 168, 250, 82, 'Back to list', () => {
        detail = null;
        redraw();
      });
      const owner = queue === 'needs' ? 'You' : WHO[selected.who] || selected.who || 'Unassigned';
      text(ctx, 'Owner · ' + owner, p.W - PAD, 222, {
        size: 36,
        weight: 600,
        color: C.need,
        align: 'right',
        max: w - 265,
      });
      const steps = (selected.steps || []).map((step, i) => i + 1 + '. ' + step);
      const body = [
        selected.title,
        selected.note,
        selected.desc,
        steps.length ? 'Check the latest status in Operations before acting.' : '',
        ...steps,
        d.partial,
      ]
        .filter(Boolean)
        .join('\n');
      const rows = lines(ctx, body, w, 36);
      page(ctx, p, 'detail', rows, 7, 624).forEach((line, i) => text(ctx, line, PAD, 311 + i * 46, { size: 36 }));
      return;
    }
    detail = null;
    const tw = (w - 18) / 2;
    for (const [i, k] of ['needs', 'blocked'].entries()) {
      const label = (i ? 'Waiting on others' : 'Needs you') + ' · ' + d[k].length;
      p.button(
        'queue-' + k,
        PAD + i * (tw + 18),
        168,
        tw,
        82,
        label,
        () => {
          queue = k;
          redraw();
        },
        { active: k === queue, size: 32 },
      );
    }
    if (!items.length)
      text(ctx, d.partial ? 'Queue incomplete.' : 'Nothing waiting here.', PAD, 356, { size: 40, color: C.soft });
    page(ctx, p, queue, items, 4, 624).forEach((item, i) => {
      const y = 267 + i * 87,
        id = 'item-' + i;
      box(ctx, PAD, y, w, 78, p.isHovered(id) ? C.face2 : C.white);
      text(ctx, item.title, PAD + 20, y + 51, { size: 35, max: w - 96 });
      text(ctx, '›', p.W - PAD - 22, y + 52, { size: 44, align: 'right', color: C.need });
      p.region(id, PAD, y, w, 78, () => {
        detail = item.title;
        pages.detail = 0;
        redraw();
      });
    });
  }

  // Verification is a separate ledger field. Never infer it from a successful run.
  function drawOpsCenter(ctx, p) {
    if (!ready(ctx, p, 'Automation results', 'ops')) return;
    const d = live.ops.data,
      w = p.W - 2 * PAD;
    const team = d.areas.find((a) => a.name === areaName);
    if (team) {
      p.button('areas-back', PAD, 175, 260, 82, 'All areas', () => {
        areaName = null;
        redraw();
      });
      text(ctx, team.name, p.W - PAD, 232, { size: 48, display: true, weight: 600, align: 'right', max: w - 300 });
      const tasks = team.tasks || [];
      if (!tasks.length) text(ctx, 'No individual runs available.', PAD, 360, { size: 36, color: C.soft });
      page(ctx, p, 'tasks', tasks, 5, 900).forEach((task, i) => {
        const y = 323 + i * 118;
        const [label, color] =
          task.status === 'ok'
            ? task.verified === true
              ? ['Success verified', C.moving]
              : ['Success unverified', C.need]
            : task.status === 'fail'
              ? ['Failed', C.blocked]
              : ['No result', C.soft];
        text(ctx, task.name, PAD, y, { size: 38, weight: 600, max: w });
        text(ctx, task.last?.replace(/\s+\d{1,2}:\d{2}\s*[ap]m(?:\s+ET)?$/i, '') || 'No run date', PAD, y + 45, {
          size: 32,
          color: C.soft,
          max: w * 0.55,
        });
        text(ctx, label, p.W - PAD, y + 45, { size: 32, color, align: 'right' });
        rule(ctx, PAD, y + 67, w);
      });
      return;
    }
    const counts = (a) => [a.verified, a.ok - a.verified, a.fail, a.total - a.ok - a.fail];
    const totals = d.areas.reduce((sum, a) => counts(a).map((n, i) => n + sum[i]), [0, 0, 0, 0]);
    const colors = [C.moving, C.need, C.blocked, C.soft];
    ['Verified OK', 'Unverified OK', 'Failed', 'No result'].forEach((label, i) => {
      const x = PAD + (i * w) / 4;
      text(ctx, String(totals[i]), x, 255, {
        size: 84,
        weight: 600,
        display: true,
        color: totals[i] ? colors[i] : C.soft,
      });
      text(ctx, label, x, 306, { size: 31, weight: 600 });
    });
    text(ctx, 'Choose an area to inspect runs', PAD, 377, { size: 32, color: C.soft });
    text(ctx, d.paused + ' paused', p.W - PAD, 377, { size: 32, align: 'right', color: C.soft });
    page(ctx, p, 'areas', d.areas, 6, 900).forEach((a, i) => {
      const y = 401 + i * 81,
        id = 'area-' + i;
      box(ctx, PAD, y, w, 73, p.isHovered(id) ? C.face2 : C.white);
      text(ctx, a.name, PAD + 20, y + 49, { size: 36, max: 315 });
      let x = PAD + 355;
      counts(a).forEach((n, j) => {
        if (!n) return;
        const length = (300 * n) / a.total;
        ctx.fillStyle = colors[j];
        ctx.fillRect(x, y + 26, length, 21);
        x += length;
      });
      text(ctx, a.verified + ' of ' + a.total + ' verified OK  ›', p.W - PAD - 20, y + 47, {
        size: 30,
        align: 'right',
        max: w - 680,
      });
      p.region(id, PAD, y, w, 73, () => {
        areaName = a.name;
        pages.tasks = 0;
        redraw();
      });
    });
  }

  // The feed may supply scores without a final whistle or kickoff status.
  function selectedGame(data) {
    return data.games.find((g) => g.id === state.game) || data.games[0];
  }
  const score = (v) => (Number.isFinite(v) ? String(v) : '–');
  function gameLabel(g) {
    return [dateLabel(g.date), g.status || (g.homeScore == null || g.awayScore == null ? 'Pending' : 'Score')]
      .filter(Boolean)
      .join(' · ');
  }
  function drawBoard(ctx, p) {
    const s = live.nfl,
      week = s.data?.week;
    if (!ready(ctx, p, week ? 'NFL  /  Week ' + week : 'NFL', 'nfl')) return;
    const current = selectedGame(s.data);
    if (!current) {
      text(ctx, 'No games reported yet', p.W / 2, 395, { size: 58, weight: 600, align: 'center' });
      p.button('retry', p.W / 2 - 180, 475, 360, 94, 'Refresh scores', () => loadLive(), { size: 36 });
      return;
    }
    text(ctx, 'Select a matchup for the game breakdown', PAD, 209, { size: 36, color: C.soft });
    const gap = 24,
      w = (p.W - PAD * 2 - gap) / 2;
    page(ctx, p, 'games-' + week, s.data.games, 8, 796).forEach((g, i) => {
      const x = PAD + (i % 2) * (w + gap),
        y = 248 + Math.floor(i / 2) * 135;
      const id = 'game-' + g.id,
        on = g.id === current.id;
      box(ctx, x, y, w, 119, on ? '#18374b' : p.isHovered(id) ? C.face2 : C.white);
      if (on || p.isHovered(id)) {
        ctx.strokeStyle = on ? cyan : C.soft;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      text(ctx, gameLabel(g), x + w / 2, y + 37, { size: 29, color: on ? cyan : C.soft, align: 'center' });
      const center = x + w / 2;
      text(ctx, '–', center, y + 94, { size: 40, align: 'center', color: C.soft });
      for (const side of [-1, 1]) {
        const away = side < 0,
          team = away ? g.away : g.home,
          points = away ? g.awayScore : g.homeScore;
        const other = away ? g.homeScore : g.awayScore;
        const color = points != null && other != null && points < other ? C.soft : C.ink;
        text(ctx, team || 'TBD', center + side * (w / 2 - 28), y + 94, {
          size: 52,
          weight: 600,
          color,
          align: away ? 'left' : 'right',
          max: w / 2 - 180,
        });
        text(ctx, score(points), center + side * 88, y + 96, {
          size: 62,
          display: true,
          weight: 600,
          color,
          align: 'center',
        });
      }
      p.region(id, x, y, w, 119, () => {
        state.game = g.id;
        redraw();
      });
    });
  }

  function drawGame(ctx, p) {
    const w = p.W - PAD * 2,
      bw = (w - 40) / 3;
    [
      ['sports', 'Sports Hub'],
      ['survivor', 'Family Survivor'],
      ['caddie', 'Caddie HQ'],
    ].forEach(([id, label], i) =>
      p.button('open-' + id, PAD + i * (bw + 20), p.H - PAD - 84, bw, 84, label, () => act.openApp(id), {
        main: !i,
        size: 32,
      }),
    );
    if (!ready(ctx, p, 'Game breakdown', 'nfl')) return;
    const g = selectedGame(live.nfl.data),
      mid = p.W / 2;
    if (!g) {
      text(ctx, 'Waiting for the first matchup', mid, 405, { size: 46, align: 'center' });
      text(ctx, 'Open Sports Hub for schedules and picks.', mid, 475, {
        size: 34,
        color: C.soft,
        align: 'center',
      });
      return;
    }
    text(ctx, gameLabel(g), mid, 215, { size: 36, color: cyan, align: 'center' });
    const away = g.sides?.[g.away] || {},
      home = g.sides?.[g.home] || {};
    const metrics = [
      ['Passing EPA', 'passEPA'],
      ['Rushing EPA', 'rushEPA'],
    ];
    const max = Math.max(1, ...metrics.flatMap(([, k]) => [Math.abs(away[k] || 0), Math.abs(home[k] || 0)]));
    for (const [i, team, points, side] of [
      [0, g.away, g.awayScore, away],
      [1, g.home, g.homeScore, home],
    ]) {
      const x = i ? p.W - PAD : PAD,
        align = i ? 'right' : 'left';
      text(ctx, team || 'TBD', x, 336, { size: 74, display: true, weight: 600, align, max: 267 });
      text(ctx, score(points), mid + (i ? 110 : -110), 338, {
        size: 108,
        display: true,
        weight: 600,
        align: 'center',
      });
      text(ctx, side.qb || 'QB unavailable', x, 409, { size: 36, align, color: C.soft, max: w / 2 - 20 });
      metrics.forEach(([, k], j) => {
        const y = 515 + 127 * j,
          v = side[k];
        const color = !Number.isFinite(v) || v === 0 ? C.soft : v > 0 ? C.moving : C.blocked;
        text(ctx, Number.isFinite(v) ? (v > 0 ? '+' : '') + v.toFixed(1) : '–', x, y, {
          size: 50,
          weight: 600,
          color,
          align,
        });
        const width = w / 2 - 22,
          len = Number.isFinite(v) ? (width * Math.abs(v)) / max : 0;
        box(ctx, i ? x - width : x, y + 22, width, 19, C.face2);
        if (len) box(ctx, i ? x - len : x, y + 22, len, 19, color);
      });
      const pct =
        side.plays > 0 && Number.isFinite(side.success)
          ? Math.round((100 * side.success) / side.plays) + '%'
          : '–';
      text(ctx, pct, x, 781, { size: 47, weight: 600, align });
    }
    text(ctx, '–', mid, 327, { size: 43, align: 'center', color: C.soft });
    for (const [i, label] of ['Passing EPA', 'Rushing EPA', 'Play success rate'].entries())
      text(ctx, label, mid, i === 2 ? 781 : 510 + i * 127, { size: 37, align: 'center' });
    text(ctx, 'EPA measures expected points added. Longer bars indicate larger swings.', mid, 853, {
      size: 28,
      color: C.soft,
      align: 'center',
      max: w,
    });
  }

  function drawStudy(ctx, p) {
    const st = state.study,
      n = CARDS.length,
      w = p.W - PAD * 2,
      mid = p.W / 2;
    heading(ctx, p, 'FP513', st.got.size + ' of ' + n + ' learned', cyan);
    box(ctx, PAD, 177, w, 15, C.face2);
    if (st.got.size) box(ctx, PAD, 177, (w * st.got.size) / n, 15, cyan);
    if (st.pos >= st.order.length) {
      text(ctx, 'Deck complete', mid, 425, { size: 72, weight: 600, align: 'center' });
      text(ctx, st.got.size + ' cards learned', mid, 510, { size: 44, color: C.moving, align: 'center' });
      p.button('restart', mid - 208, 620, 416, 105, 'Start over', act.restartDeck, { main: true, size: 40 });
      return;
    }
    const [q, a] = CARDS[st.order[st.pos]],
      color = st.flipped ? C.moving : cyan;
    box(ctx, PAD, 226, w, 554, p.isHovered('flip') ? C.face2 : C.white, 24);
    text(ctx, st.flipped ? 'ANSWER' : 'QUESTION', PAD + 40, 303, { size: 32, color, weight: 600 });
    const body = st.flipped ? a : q;
    let size = 58,
      rows = lines(ctx, body, w - 80, size);
    while (rows.length * size * 1.28 > 342 && size > 38) rows = lines(ctx, body, w - 80, (size -= 2));
    rows.forEach((line, i) => text(ctx, line, PAD + 40, 390 + i * size * 1.28, { size }));
    text(ctx, st.flipped ? 'Tap to review the question' : 'Tap to reveal the answer', PAD + 40, 729, {
      size: 34,
      color,
    });
    p.region('flip', PAD, 226, w, 554, () => {
      st.flipped = !st.flipped;
      redraw();
    });
    const bw = (w - 22) / 2;
    p.button('again', PAD, 819, bw, 108, 'Review again', () => act.answer(false), { size: 40 });
    p.button('got', PAD + bw + 22, 819, bw, 108, 'Got it', () => act.answer(true), { main: true, size: 40 });
    text(ctx, 'Review again puts this card back in the queue.', mid, 980, {
      size: 30,
      color: C.soft,
      align: 'center',
    });
  }

  function drawSession(ctx, p) {
    const st = state.study,
      t = state.timer,
      seconds = Math.ceil(t.left),
      cx = p.W / 2,
      cy = 365,
      r = 172;
    heading(ctx, p, 'Focus timer', Math.max(0, st.order.length - st.pos) + ' cards remaining');
    const arc = (amount, color) => {
      ctx.lineWidth = 17;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI * (2 * amount - 0.5));
      ctx.stroke();
    };
    arc(1, C.face2);
    arc(Math.max(0, Math.min(1, t.left / t.total)), cyan);
    const clock = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    text(ctx, seconds ? clock : 'Done', cx, cy + 25, { size: 92, weight: 600, display: true, align: 'center' });
    text(
      ctx,
      t.running ? 'In progress' : !seconds ? 'Time is up' : t.left < t.total ? 'Paused' : 'Ready',
      cx,
      cy + 86,
      { size: 32, color: C.soft, align: 'center' },
    );
    const bw = (p.W - PAD * 2 - 20) / 2;
    const label = t.running ? 'Pause' : t.left > 0 && t.left < t.total ? 'Resume' : 'Start';
    p.button('timer', PAD, 592, bw, 96, label, act.toggleTimer, { main: !t.running, size: 36 });
    p.button('timer-reset', PAD + bw + 20, 592, bw, 96, 'Reset', act.resetTimer, { size: 36 });
    p.button('open-cfp', PAD, p.H - PAD - 80, p.W - PAD * 2, 80, 'Open CFP Study Lab', () => act.openApp('cfp'));
  }

  function drawBrief(ctx, p) {
    const w = p.W - PAD * 2,
      mid = p.W / 2;
    heading(ctx, p, 'Today', dateLabel(Date.now()));
    const s = live.paper,
      f = live.nfl;
    const rows = [
      [
        'invest',
        'Investments',
        s.state === 'ok'
          ? s.data.qualifiedCount + ' Apex paper candidates'
          : 'Paper scan ' + (s.state === 'loading' ? 'loading' : 'unavailable'),
        'paper',
      ],
      [
        'sports',
        'Sports',
        f.state === 'ok'
          ? f.data.games.length
            ? 'NFL · Week ' + f.data.week + ' · ' + f.data.games.length + ' games'
            : 'No games reported'
          : 'Scores ' + (f.state === 'loading' ? 'loading' : 'unavailable'),
        'nfl',
      ],
      ['study', 'Study', 'FP513 · ' + (CARDS.length - state.study.got.size) + ' cards remaining', null],
    ];
    rows.forEach(([zone, label, value, key], i) => {
      const y = 169 + i * 103,
        id = 'go-' + zone;
      box(ctx, PAD, y, w, 94, p.isHovered(id) ? C.face2 : C.white);
      text(ctx, label, PAD + 18, y + 58, { size: 35, weight: 600 });
      text(ctx, value, p.W - PAD - 18, y + (key ? 39 : 58), { size: 32, align: 'right', max: w - 260 });
      if (key)
        text(ctx, stampFor(key), p.W - PAD - 18, y + 75, {
          size: 28,
          color: isStale(key) ? C.blocked : C.soft,
          align: 'right',
        });
      p.region(id, PAD, y, w, 94, () => act.setDock(zone));
    });
    text(ctx, 'Opening an app leaves headset view', mid, 522, { size: 30, color: C.soft, align: 'center' });
    const bw = (w - 16) / 2;
    APPS.forEach((app, i) =>
      p.button(
        'app-' + app.id,
        PAD + (i % 2) * (bw + 16),
        548 + Math.floor(i / 2) * 89,
        bw,
        78,
        app.name,
        () => act.openApp(app.id),
        { size: 32 },
      ),
    );
  }

  const inv = makeInvestViews({ state, act });
  return {
    needs: drawOps,
    health: drawOpsCenter,
    today: drawBrief,
    ...inv.views,
    tickerText: inv.tickerText,
    board: drawBoard,
    game: drawGame,
    deck: drawStudy,
    session: drawSession,
  };
}
