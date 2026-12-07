// Three connected surfaces: decisions, automation evidence and room/app navigation.
import { C, text, roundRect } from './panel.js?v=6d7312e';
import { APPS, CARDS } from './content.js?v=6d7312e';
import { live, stamp, isStale, loadLive } from './live.js?v=6d7312e';

const pad = 44,
  ice = '#87d8ff',
  mist = '#bacbde',
  navy = '#112137',
  violet = '#c6b9ff';
const owners = { jack: 'You', claude: 'Claude', chatgpt: 'ChatGPT', third: 'Third party' };
const owner = (item) => owners[item.who] || item.who || 'Unassigned';
const groups = {
  failed: {
    label: 'Failed',
    color: '#ff9485',
    note: 'The scheduler reported a failure. Check its last error before relying on the output.',
  },
  unverified: {
    label: 'Unverified success',
    color: '#ffc373',
    note: 'The scheduler reported success. The ledger has no confirmation of the output.',
  },
  unknown: {
    label: 'No result',
    color: '#92a6c7',
    note: 'The ledger has no success or failure to report. Check the last run before drawing a conclusion.',
  },
  verified: {
    label: 'Verified success',
    color: '#63dfbb',
    note: 'The scheduler reported success and the ledger marks the result verified.',
  },
  paused: { label: 'Paused', color: violet, note: 'The ledger lists this task separately from active work.' },
};
const active = ['verified', 'unverified', 'unknown', 'failed'];
const priority = ['failed', 'unverified', 'unknown', 'verified', 'paused'];
const statusOf = (task) =>
  task.status === 'ok'
    ? task.verified === true
      ? 'verified'
      : 'unverified'
    : task.status === 'fail'
      ? 'failed'
      : 'unknown';
const runDate = (value) => String(value || 'No date').replace(/\s+\d{1,2}:\d\d\s*[ap]m(?:\s+ET)?$/i, '');
const asOf = (key) => (isStale(key) ? 'Stale · ' : '') + stamp(live[key].data.asOf);
const sourceColor = (key) => (isStale(key) ? C.blocked : mist);

function label(ctx, value, x, y, size, color = C.ink, align = 'left', max, weight = 500) {
  text(ctx, String(value), x, y, { size, color, align, max, weight, display: size >= 48 });
}
function surface(ctx, x, y, w, h, fill, edge) {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = edge;
    ctx.stroke();
  }
}
function target(ctx, p, id, x, y, w, h, action, tint = ice, selected = false) {
  const hover = p.isHovered(id);
  surface(ctx, x, y, w, h, hover ? '#28435b' : selected ? '#223949' : navy, hover || selected ? tint : '#2c4058');
  p.region(id, x, y, w, h, action);
}
function button(ctx, p, id, x, y, w, h, title, action, color = C.ink, selected = false) {
  target(ctx, p, id, x, y, w, h, action, selected ? color : ice, selected);
  label(ctx, title, x + w / 2, y + h / 2 + 12, 35, color, 'center', w - 20, 600);
}
function header(ctx, p, title) {
  const wide = p.W > 1000;
  label(ctx, title, pad, 128, wide ? 60 : 48, C.ink, 'left', wide ? 790 : 505, 600);
  if (live.ops.state === 'ok') {
    label(
      ctx,
      asOf('ops'),
      p.W - pad - (wide ? 270 : 0),
      126,
      wide ? 38 : 32,
      sourceColor('ops'),
      'right',
      wide ? 445 : 297,
    );
    if (wide) button(ctx, p, 'refresh', p.W - pad - 234, 78, 234, 69, 'Refresh', loadLive, ice);
    return true;
  }
  const wait = live.ops.state === 'loading';
  label(
    ctx,
    wait ? 'Loading Operations…' : 'Operations unavailable',
    p.W / 2,
    370,
    46,
    C.ink,
    'center',
    p.W - 2 * pad,
  );
  if (!wait) {
    label(ctx, live.ops.error || 'Check the connection.', p.W / 2, 442, 34, mist, 'center', p.W - 2 * pad);
    button(ctx, p, 'retry', p.W / 2 - 160, 500, 320, 90, 'Try again', loadLive, ice);
  }
  return false;
}

// Match the canvas font used for full text. Even a single unbroken source token must paginate.
function wrap(ctx, message, w, size) {
  ctx.font = '500 ' + size + 'px "Inter","Segoe UI",system-ui,sans-serif';
  const out = [];
  for (const paragraph of String(message).split('\n')) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (ctx.measureText(next).width <= w) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      line = '';
      for (const char of word) {
        if (ctx.measureText(line + char).width > w) {
          out.push(line);
          line = '';
        }
        line += char;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

// Put any known failures first. Leave all other controls in a stable order.
const priorityForDisplay = (counts) => (counts.failed ? ['failed', 'unverified', 'unknown', 'verified'] : active);

// A colored arc per status shares its denominator with the four status controls.
function distribution(ctx, counts) {
  const total = active.reduce((sum, k) => sum + counts[k], 0);
  const x = 285,
    y = 365,
    r = 155;
  ctx.save();
  ctx.lineWidth = 36;
  ctx.lineCap = 'butt';
  const arc = (from, to, color) => {
    ctx.beginPath();
    ctx.arc(x, y, r, from, to);
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  arc(0, Math.PI * 2, '#203245');
  let start = -Math.PI / 2;
  for (const k of priorityForDisplay(counts)) {
    if (!counts[k]) continue;
    const span = (2 * Math.PI * counts[k]) / total;
    const gap = counts[k] === total ? 0 : Math.min(0.024, span * 0.1);
    arc(start + gap, start + span - gap, groups[k].color);
    start += span;
  }
  ctx.restore();
  label(ctx, total, x, y + 18, 104, C.ink, 'center', 195, 600);
  label(ctx, 'Tracked', x, y + 73, 38, mist, 'center');
}

export function makeOperations({ state, act }) {
  const pages = {};
  let queue = 'needs',
    chosen = null,
    filter = null,
    selectedTask = null;
  const change = (fn) => () => {
    fn();
    act.redrawZone();
  };
  const open = (id) => () => act.openApp(id);
  function page(ctx, p, key, rows, limit, y, left = pad, right = p.W - pad) {
    const n = Math.max(1, Math.ceil(rows.length / limit));
    const i = (pages[key] = Math.min(pages[key] || 0, n - 1));
    if (n > 1) {
      if (i > 0)
        button(
          ctx,
          p,
          key + '-prev',
          left,
          y,
          211,
          78,
          'Previous',
          change(() => {
            pages[key] = i - 1;
          }),
        );
      label(ctx, i + 1 + ' / ' + n, (left + right) / 2, y + 51, 35, mist, 'center');
      if (i + 1 < n)
        button(
          ctx,
          p,
          key + '-next',
          right - 211,
          y,
          211,
          78,
          'Next',
          change(() => {
            pages[key] = i + 1;
          }),
          ice,
        );
    }
    return rows.slice(i * limit, (i + 1) * limit);
  }

  function needs(ctx, p) {
    const w = p.W - 2 * pad;
    button(ctx, p, 'open-ops', pad, 735, w, 78, 'Open Operations HQ  ↗︎', open('ops'), ice);
    if (!header(ctx, p, live.ops.data?.partial ? 'Partial queue' : 'Action queue')) return;
    const d = live.ops.data,
      items = d[queue];
    const current = chosen && items.find((t) => t.title === chosen.title && t.who === chosen.who);
    if (current) {
      button(
        ctx,
        p,
        'queue-back',
        pad,
        164,
        200,
        78,
        '‹  Queue',
        change(() => {
          chosen = null;
        }),
      );
      label(ctx, 'Owner · ' + owner(current), p.W - pad, 217, 36, C.need, 'right', w - 225);
      const steps = (current.steps || []).map((step, i) => i + 1 + '. ' + step);
      const body = [
        current.title,
        (current.checkNote || steps.length) && 'Confirm the current status before acting.',
        current.checkNote && 'Latest check · ' + current.checkNote,
        current.desc && 'Project note · ' + current.desc,
        current.note,
        ...steps,
        d.partial,
      ]
        .filter(Boolean)
        .join('\n');
      const lines = wrap(ctx, body, w, 37);
      page(ctx, p, 'detail', lines, 7, 635).forEach((line, i) => label(ctx, line, pad, 308 + i * 48, 37));
      return;
    }
    chosen = null;
    for (const [i, key] of ['needs', 'blocked'].entries()) {
      const activeTab = key === queue;
      button(
        ctx,
        p,
        'queue-' + key,
        pad + i * 415,
        165,
        397,
        81,
        (i ? 'Others' : 'For you') + '   ' + d[key].length,
        change(() => {
          queue = key;
        }),
        activeTab ? C.need : mist,
        activeTab,
      );
    }
    if (!items.length) label(ctx, d.partial || 'Nothing waiting here.', pad, 381, 38, mist, 'left', w);
    page(ctx, p, queue, items, 3, 635).forEach((item, i) => {
      const y = 265 + i * 121;
      target(
        ctx,
        p,
        'item-' + i,
        pad,
        y,
        w,
        108,
        change(() => {
          chosen = item;
          pages.detail = 0;
        }),
        C.need,
      );
      const lines = wrap(ctx, item.title || 'Untitled item', w - 108, 36);
      const secondary =
        queue === 'blocked' ? 'Owner · ' + owner(item) : item.checkNote ? 'Review the latest check' : item.note;
      label(ctx, lines[0], pad + 22, y + 43, 36, C.ink, 'left', w - 108);
      label(
        ctx,
        secondary || (lines[1] || 'View details') + (lines.length > 2 ? '…' : ''),
        pad + 22,
        y + 86,
        32,
        mist,
        'left',
        w - 108,
      );
      label(ctx, '›', p.W - pad - 26, y + 72, 51, C.need, 'right');
    });
  }

  function showFilter(kind, value) {
    filter = { kind, value };
    selectedTask = null;
    pages.tasks = 0;
  }

  function overview(ctx, p, d, tasks) {
    const counts = Object.fromEntries(active.map((k) => [k, tasks.filter((t) => t.group === k).length]));
    distribution(ctx, counts);
    priorityForDisplay(counts).forEach((k, i) => {
      const x = 533 + (i % 2) * 521,
        y = 185 + Math.floor(i / 2) * 183;
      const color = counts[k] ? groups[k].color : mist;
      target(
        ctx,
        p,
        'status-' + k,
        x,
        y,
        500,
        161,
        change(() => showFilter('status', k)),
        color,
      );
      label(ctx, counts[k], x + 26, y + 81, 76, color, 'left', 390, 600);
      label(ctx, groups[k].label, x + 26, y + 130, 38, C.ink, 'left', 435);
      label(ctx, '›', x + 470, y + 86, 55, color, 'right');
    });
    label(ctx, 'Browse by area', pad, 599, 41, mist);
    button(
      ctx,
      p,
      'paused',
      p.W - pad - 284,
      545,
      284,
      77,
      d.paused + ' paused',
      change(() => showFilter('status', 'paused')),
      violet,
    );
    const visible = page(ctx, p, 'areas', d.areas, 6, 535, 475, 1190);
    visible.forEach((a, i) => {
      const x = pad + (i % 3) * 511,
        y = 642 + Math.floor(i / 3) * 113;
      const failures = a.tasks.filter((t) => statusOf(t) === 'failed').length;
      const color = failures ? C.blocked : ice;
      target(
        ctx,
        p,
        'area-' + i,
        x,
        y,
        490,
        96,
        change(() => showFilter('area', a.name)),
        color,
      );
      label(ctx, a.name, x + 22, y + 62, 39, C.ink, 'left', 347);
      label(
        ctx,
        failures ? '! ' + failures + ' ›' : a.tasks.length + ' ›',
        x + 465,
        y + 61,
        38,
        color,
        'right',
        102,
      );
    });
  }

  function taskDetail(ctx, p, t) {
    button(
      ctx,
      p,
      'task-back',
      pad,
      177,
      240,
      81,
      '‹  Results',
      change(() => {
        selectedTask = null;
      }),
    );
    const g = groups[t.group];
    label(ctx, g.label, p.W - pad, 239, 45, g.color, 'right', 1080, 600);
    const content = [
      t.name,
      t.area,
      t.group !== 'paused' && 'Last run · ' + runDate(t.last),
      t.cadence && 'Schedule · ' + t.cadence,
      t.group === 'unknown' && t.status === 'sched'
        ? 'This task is scheduled. Its result is unavailable.'
        : t.group === 'unknown' && t.status === 'new'
          ? 'This task has no recorded first run.'
          : g.note,
    ]
      .filter(Boolean)
      .join('\n');
    const lines = wrap(ctx, content, p.W - 2 * pad, 43);
    page(ctx, p, 'task-detail', lines, 8, 798, pad, 1030).forEach((line, i) =>
      label(ctx, line, pad, 327 + i * 58, 43, i === 0 ? C.ink : mist),
    );
    button(ctx, p, 'task-source', 1100, 798, 456, 78, 'Open Operations HQ  ↗︎', open('ops'), ice);
  }

  function health(ctx, p) {
    if (!header(ctx, p, 'Automation monitor')) return;
    const d = live.ops.data;
    const tasks = d.areas.flatMap((a) => a.tasks.map((t) => ({ ...t, area: a.name, group: statusOf(t) })));
    const paused = (d.pausedNames || []).map((name) => ({ name, area: 'Paused tasks', group: 'paused' }));
    if (!filter) {
      overview(ctx, p, d, tasks);
      return;
    }
    const rows =
      filter.kind === 'area'
        ? tasks.filter((t) => t.area === filter.value)
        : filter.value === 'paused'
          ? paused
          : tasks.filter((t) => t.group === filter.value);
    rows.sort((a, b) => priority.indexOf(a.group) - priority.indexOf(b.group));
    const task = selectedTask && rows.find((t) => t.name === selectedTask.name && t.area === selectedTask.area);
    if (task) {
      taskDetail(ctx, p, task);
      return;
    }
    selectedTask = null;
    button(
      ctx,
      p,
      'tasks-back',
      pad,
      177,
      280,
      80,
      '‹  Overview',
      change(() => {
        filter = null;
      }),
    );
    const title = filter.kind === 'area' ? filter.value : groups[filter.value].label;
    label(ctx, title + '  ·  ' + rows.length, 362, 235, 47, C.ink, 'left', 1180, 600);
    if (!rows.length) label(ctx, 'No tasks in this group.', pad, 406, 44, mist);
    page(ctx, p, 'tasks', rows, 5, 796).forEach((t, i) => {
      const y = 280 + i * 100;
      target(
        ctx,
        p,
        'task-' + i,
        pad,
        y,
        p.W - 2 * pad,
        89,
        change(() => {
          selectedTask = t;
          pages['task-detail'] = 0;
        }),
        groups[t.group].color,
      );
      label(ctx, t.name, pad + 22, y + 58, 39, C.ink, 'left', 850);
      label(ctx, t.group === 'paused' ? '' : runDate(t.last), 1106, y + 58, 34, mist, 'right', 180);
      label(ctx, groups[t.group].label + '  ›', p.W - pad - 24, y + 58, 36, groups[t.group].color, 'right', 404);
    });
  }

  function today(ctx, p) {
    const w = p.W - 2 * pad,
      center = p.W / 2;
    label(ctx, 'Today', pad, 128, 50, C.ink, 'left', 360, 600);
    label(
      ctx,
      new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }),
      p.W - pad,
      126,
      35,
      mist,
      'right',
      445,
    );
    const paper = live.paper,
      nfl = live.nfl,
      remaining = CARDS.length - (state.study?.got?.size || 0);
    const rows = [
      [
        'invest',
        'Investments',
        paper.state === 'ok'
          ? paper.data.qualifiedCount + ' Apex paper candidates'
          : 'Paper scan ' + (paper.state === 'loading' ? 'loading' : 'unavailable'),
        'paper',
        C.need,
      ],
      [
        'sports',
        'Sports',
        nfl.state === 'ok'
          ? nfl.data.week
            ? 'NFL week ' + nfl.data.week + ' · ' + nfl.data.games.length + ' games'
            : 'No games reported'
          : 'Scores ' + (nfl.state === 'loading' ? 'loading' : 'unavailable'),
        'nfl',
        ice,
      ],
      ['study', 'Study', remaining + ' cards remaining', null, violet],
    ];
    rows.forEach(([zone, name, summary, key, color], i) => {
      const y = 163 + i * 110;
      target(ctx, p, 'go-' + zone, pad, y, w, 97, () => act.setDock(zone), color);
      label(ctx, name, pad + 18, y + 61, 38, color, 'left', 245, 600);
      const date = key && live[key].state === 'ok' ? asOf(key) : null;
      label(ctx, summary, p.W - pad - 63, y + (date ? 40 : 61), 34, C.ink, 'right', 452);
      if (date) label(ctx, date, p.W - pad - 63, y + 80, 31, sourceColor(key), 'right');
      label(ctx, '›', p.W - pad - 22, y + 63, 46, color, 'right');
    });
    label(ctx, 'Apps open outside the room', center, 535, 32, mist, 'center');
    const bw = (w - 16) / 2;
    APPS.forEach((app, i) =>
      button(
        ctx,
        p,
        'app-' + app.id,
        pad + (i % 2) * (bw + 16),
        558 + Math.floor(i / 2) * 89,
        bw,
        77,
        app.name + '  ↗︎',
        open(app.id),
      ),
    );
  }
  return { needs, health, today };
}
