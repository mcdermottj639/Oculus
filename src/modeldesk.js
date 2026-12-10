// One read-only desk for the selected Sports Hub league and ESPN event.
// Saved pregame statements, graded decisions and historical tests stay separate.
import { C, text, roundRect } from './panel.js?v=248419d';
import { includeGame } from './scorefeed.js?v=248419d';
import {
  college,
  modelFor,
  validEvent,
  markets,
  marketName,
  researchOnly,
  loadForecast,
  loadResults,
  summarize,
  hasTest,
  loadTest,
  hubLink,
} from './modeldata.js?v=248419d';

const mint = '#80e3c3',
  blue = '#8dd6ff',
  dim = '#bed0df',
  amber = '#ffca79';
const tabs = { forecast: 'Forecast', results: 'Results', research: 'Research' };
const finite = Number.isFinite;
const pct = (n) => (finite(n) ? (n * 100).toFixed(1) + '%' : '—');
const num = (n) => (finite(n) ? n.toFixed(1) : '—');
const grade = { pending: 'Ungraded', win: 'Won', loss: 'Lost', push: 'Push' };
const compactDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'America/New_York',
});
const fullDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'America/New_York',
});
const day = (iso, year = false) =>
  finite(Date.parse(iso)) ? (year ? fullDay : compactDay).format(new Date(iso)) : 'Undated';
const gameDay = (g) => (g?.date ? day(g.date) : '');
function team(g, side) {
  const rank = g[side + 'Rank'];
  return (Number.isInteger(rank) && rank > 0 && rank <= 25 ? '#' + rank + ' ' : '') + g[side];
}
function label(c, s, x, y, w, size = 34, color = C.ink, align = 'left', bold = false) {
  text(c, String(s), x, y, { max: w, size, color, align, weight: bold ? 600 : 500, display: size >= 45 });
}
function box(c, x, y, w, h, color, r = 15) {
  if (w <= 0 || h <= 0) return;
  roundRect(c, x, y, w, h, Math.min(r, w / 2, h / 2));
  c.fillStyle = color;
  c.fill();
}
function button(p, id, x, y, w, title, action, active = false) {
  p.button('model-' + id, x, y, w, 76, title, action, { active, size: 33 });
}
function message(c, title, note) {
  label(c, title, 650, 314, 1198, 48, C.ink, 'center', true);
  label(c, note, 650, 382, 1198, 34, dim, 'center');
}
function tiles(c, p, items) {
  items.forEach(({ id, title, value, note, color = blue, tap, rate }, i) => {
    const x = 46 + i * 408,
      name = 'model-' + id;
    box(c, x, 232, 392, 171, tap && p.isHovered(name) ? '#31495c' : '#172a3a');
    if (finite(rate)) {
      box(c, x + 19, 386, 354, 7, C.line, 3);
      box(c, x + 19, 386, 354 * Math.max(0, Math.min(1, rate)), 7, color, 3);
    }
    label(c, title, x + 19, 272, 354, 32, color);
    label(c, value, x + 19, 330, 354, value.length > 12 ? 36 : 48, C.ink, 'left', true);
    label(c, note, x + 19, 372, 354, 30, dim);
    if (tap) p.region(name, x, 232, 392, 171, tap);
  });
}
function hint(c, s, color = dim) {
  c.font = '500 32px "Inter","Segoe UI",system-ui,sans-serif';
  const size = Math.min(32, Math.max(26, Math.floor((32 * 1204) / Math.max(1, c.measureText(s).width))));
  label(c, s, 48, 444, 1204, size, color);
}
const researchLabel = (key, market) => (researchOnly(key, market) ? ' · study' : '');
function shortSelection(r, g) {
  if (r.market === 'moneyline' && r.home !== null) return (r.home ? g.home : g.away) || r.selection;
  return r.selection;
}
function margin(n, g) {
  if (!finite(n)) return '—';
  if (!n) return 'Even';
  return (n > 0 ? g.home : g.away) + ' by ' + num(Math.abs(n));
}
const dateRange = (rows) => {
  const times = rows.map((r) => Date.parse(r.start)).filter(finite);
  if (!times.length) return 'No graded games';
  const first = new Date(Math.min(...times)).toISOString(),
    last = new Date(Math.max(...times)).toISOString();
  return day(first, true) === day(last, true) ? day(first, true) : day(first, true) + ' – ' + day(last, true);
};

export function makeModelDesk({ state, act, selection }) {
  let tab = 'forecast',
    detail = null,
    index = 0,
    historical = false,
    lastIdentity = '';
  const cache = new Map();
  let priorPick = state.modelSelection,
    priorGame = state.scoreGame;
  function syncPick() {
    // Only an explicit game choice returns to Forecast. A background change
    // of the preferred game must leave Results and Research undisturbed.
    if (state.modelSelection !== priorPick || (state.scoreGame != null && state.scoreGame !== priorGame)) {
      tab = 'forecast';
      detail = null;
      index = 0;
    }
    priorPick = state.modelSelection;
    priorGame = state.scoreGame;
  }
  const active = () => state.dock === 'sports' && !state.sportsToday && !state.sportsArchive;
  const redraw = () => {
    if (active()) act.redrawZone();
  };
  const scope = () => {
    syncPick();
    const { key, game: selected } = selection() || {};
    const game = selected && includeGame(key, selected) ? selected : null;
    const identity = key + '/' + (tab === 'forecast' ? game?.id || '' : tab);
    if (identity !== lastIdentity) {
      detail = null;
      index = 0;
      lastIdentity = identity;
    }
    if (!modelFor(key)) return { key, game };
    if (tab === 'forecast')
      return {
        key,
        game,
        ...(validEvent(game?.id) ? { id: identity, load: () => loadForecast(key, game.id) } : {}),
      };
    return tab === 'research' && historical && hasTest(key)
      ? { key, game, id: key + '/test', load: () => loadTest(key) }
      : { key, game, id: key + '/results', load: () => loadResults(key) };
  };
  // A late response stays in its own league/event slot. Never carry a
  // previous game's forecasts forward on a missing match or failed refresh.
  function request({ id, load }, force = false) {
    if (!id) return;
    const old = cache.get(id);
    if (old?.pending) return old.pending;
    if (!force && old && Date.now() - old.at < (old.status === 'error' ? 60_000 : 300_000)) return;
    const item = { status: 'loading' };
    cache.set(id, item);
    item.pending = load()
      .then((data) => {
        item.data = data;
        item.status = Array.isArray(data) && !data.length ? 'empty' : 'ready';
      })
      .catch(() => {
        item.status = 'error';
      })
      .finally(() => {
        item.at = Date.now();
        item.pending = null;
        if (cache.size > 48)
          for (const [k, v] of cache) {
            if (k !== id && !v.pending && cache.size > 48) cache.delete(k);
          }
        if (state.dock === 'sports' && !state.sportsArchive && (state.sportsToday || scope().id === id))
          act.redrawZone();
      });
    return item.pending;
  }
  function refresh(force = false) {
    if (active()) return request(scope(), force);
  }
  // Called only for visible rows of Today's wall. Use the identical scoped
  // query, cache and freshness rule as the desk. No speculative slate reads.
  function preview(key, game) {
    if (
      state.dock !== 'sports' ||
      state.sportsArchive ||
      !state.sportsToday ||
      (state.focus && state.focus !== 'board') ||
      !modelFor(key) ||
      !validEvent(game?.id) ||
      !includeGame(key, game)
    )
      return null;
    const id = key + '/' + game.id;
    request({ id, load: () => loadForecast(key, game.id) });
    return cache.get(id)?.data?.find((r) => r.market === 'moneyline') || null;
  }
  function select(next) {
    syncPick();
    tab = Object.hasOwn(tabs, next) ? next : 'forecast';
    detail = null;
    index = 0;
    refresh();
    redraw();
  }
  function open(next = 'forecast') {
    select(next);
    act.showPanel('sportsdesk', true);
  }
  function inspect(m) {
    detail = m;
    index = 0;
    redraw();
  }
  function forecast(c, p, key, g, rows) {
    const selected = rows.find((r) => r.market === detail);
    if (selected) {
      const r = selected;
      const projected =
        r.market === 'moneyline' && finite(r.margin) && finite(r.total)
          ? 'Margin ' + margin(r.margin, g) + '   ·   Total ' + num(r.total)
          : '';
      const first =
        r.market === 'spread'
          ? ['Model margin', margin(r.projection, g)]
          : r.market === 'total'
            ? ['Model total', num(r.projection)]
            : ['Win chance', pct(r.prob)];
      tiles(c, p, [
        {
          title: marketName[r.market] + researchLabel(key, r.market),
          value: shortSelection(r, g),
          note: grade[r.result],
          color: r.research ? amber : blue,
        },
        {
          title: first[0],
          value: first[1],
          note: r.market === 'moneyline' ? 'Saved forecast' : 'At capture',
          color: mint,
        },
        { title: 'No-vig chance', value: pct(r.marketProb), note: r.provider || 'Source unavailable' },
      ]);
      hint(
        c,
        'Saved ' + day(r.captured, true) + '   ·   ' + (r.warning || projected || r.selection),
        r.warning ? amber : dim,
      );
      return;
    }
    const winner = rows.find((r) => r.market === 'moneyline');
    tiles(
      c,
      p,
      markets.map((m) => {
        const r = rows.find((v) => v.market === m),
          title = marketName[m] + researchLabel(key, m);
        if (!r) return { title, value: '—', note: 'No saved forecast', color: dim };
        const prob = finite(r.prob) ? pct(r.prob) + '   ·   ' : '';
        return {
          id: 'market-' + m,
          title: title + '  ›',
          value: shortSelection(r, g),
          note: prob + grade[r.result],
          color: r.research ? amber : mint,
          tap: () => inspect(m),
        };
      }),
    );
    const dates = [...new Set(rows.map((r) => day(r.captured, true)))];
    const dateTag = dates.length === 1 ? 'Saved ' + dates[0] : 'Dates vary by market';
    const warning = rows.find((r) => r.warning)?.warning;
    const projected =
      winner && finite(winner.margin) && finite(winner.total)
        ? '   ·   Projected margin ' + margin(winner.margin, g) + '   ·   Total ' + num(winner.total)
        : '   ·   Saved before play';
    hint(c, dateTag + (warning ? '   ·   ' + warning : projected), warning ? amber : dim);
  }
  function results(c, p, key, rows) {
    if (!college(key) && detail && rows[detail]?.length) {
      const list = rows[detail];
      index = Math.min(index, list.length - 1);
      const r = list[index];
      const score = finite(r.awayScore) && finite(r.homeScore) ? '   ' + r.awayScore + '–' + r.homeScore : '';
      label(
        c,
        marketName[detail] +
          researchLabel(key, detail) +
          '   /   ' +
          day(r.start, true) +
          '   /   ' +
          r.matchup +
          score,
        48,
        270,
        964,
        36,
        blue,
      );
      label(c, index + 1 + ' of ' + list.length, 1252, 270, 321, 33, dim, 'right');
      label(c, r.selection, 48, 344, 748, 51, C.ink, 'left', true);
      label(
        c,
        grade[r.result],
        1252,
        344,
        450,
        52,
        r.result === 'win' ? mint : r.result === 'loss' ? C.blocked : dim,
        'right',
        true,
      );
      if (index > 0)
        button(p, 'newer', 46, 371, 205, '‹ Newer', () => {
          index--;
          redraw();
        });
      if (index + 1 < list.length)
        button(p, 'older', 1048, 371, 206, 'Older ›', () => {
          index++;
          redraw();
        });
      label(
        c,
        'Saved ' + day(r.captured) + '   ·   Model chance ' + pct(r.prob),
        650,
        420,
        764,
        34,
        dim,
        'center',
      );
      return;
    }
    const all = markets.flatMap((m) => rows[m] || []);
    tiles(
      c,
      p,
      markets.map((m) => {
        const list = rows[m],
          title = marketName[m] + researchLabel(key, m);
        if (!list?.length)
          return { title, value: '—', note: list ? 'No grades' : 'Feed unavailable', color: dim };
        const { wins, losses, pushes, rate } = summarize(list);
        return {
          id: 'record-' + m,
          title: college(key) ? title : title + '  ›',
          value: pct(rate),
          note: wins + ' W   ' + losses + ' L   ' + pushes + (pushes === 1 ? ' push' : ' pushes'),
          rate,
          color: researchOnly(key, m) ? amber : mint,
          tap: college(key) ? null : () => inspect(m),
        };
      }),
    );
    hint(
      c,
      (college(key) ? 'All ranks · ' : '') + 'Up to 30 per market · Pushes excluded · ' + dateRange(all),
    );
  }
  function research(c, p, key, data) {
    if (historical && hasTest(key)) {
      const d = data;
      tiles(c, p, [
        {
          title: 'Winner accuracy',
          value: pct(d.accuracy),
          note: d.sample.toLocaleString() + ' decisions',
          rate: d.accuracy,
          color: mint,
        },
        {
          title: key === 'nfl' ? 'Prior model' : 'Home baseline',
          value: pct(d.baseline),
          note: 'Winner accuracy',
          rate: d.baseline,
        },
        {
          title: 'Avg. margin error',
          value: num(d.margin) + ' pts',
          note: 'Avg. total error ' + num(d.total) + ' pts',
        },
      ]);
      hint(
        c,
        d.season +
          ' retrospective test   ·   ' +
          (key === 'nfl'
            ? 'Corrected plays. Season reused in research.'
            : key === 'cbb'
              ? 'Top 25 games only. Research only.'
              : 'Season ending ' + d.season + '.'),
      );
      return;
    }
    const list = data.moneyline;
    if (!list?.length)
      return message(
        c,
        list ? 'No graded winners yet' : 'Winner research unavailable',
        hasTest(key) ? 'Historical tests are available below.' : 'Open the full model method in Sports Hub.',
      );
    const s = summarize(list);
    if (!s.n)
      return message(c, 'No saved win probabilities', 'The Results tab still shows available grades.');
    tiles(c, p, [
      { title: 'Mean win chance', value: pct(s.expected), note: 'Model expectation', rate: s.expected },
      {
        title: 'Actual win rate',
        value: pct(s.observed),
        note: 'Same decisions',
        rate: s.observed,
        color: mint,
      },
      { title: 'Brier score', value: s.brier.toFixed(3), note: 'Lower error is better' },
    ]);
    hint(
      c,
      (college(key) ? 'All ranks · ' : '') +
        s.n +
        ' of ' +
        list.length +
        ' grades   ·   ' +
        dateRange(list.filter((r) => finite(r.prob) && r.result !== 'push')) +
        '   ·   Small sample',
    );
  }
  function desk(c, p) {
    refresh();
    const { key, game: g, id } = scope(),
      item = cache.get(id);
    const status = (state.modelStatus = item?.status || 'idle');
    const name = modelFor(key) ? key.toUpperCase() : 'Sports';
    const context =
      tab === 'forecast' && g
        ? team(g, 'away') + (g.neutral ? ' vs ' : ' at ') + team(g, 'home') + '   ·   ' + gameDay(g)
        : tab === 'results'
          ? 'Graded forecasts'
          : tab === 'research'
            ? historical && hasTest(key)
              ? 'Historical test'
              : 'Winner accuracy'
            : 'Saved forecasts';
    const coverage =
      college(key) && tab !== 'forecast'
        ? tab === 'research' && historical && hasTest(key)
          ? 'Top 25'
          : 'Full model'
        : '';
    label(
      c,
      [name, coverage, context].filter(Boolean).join('   /   '),
      46,
      123,
      820,
      coverage ? 38 : 44,
      C.ink,
      'left',
      true,
    );
    label(
      c,
      (key === 'cbb' ? 'Research only   ·   ' : '') + (modelFor(key) || 'Sports Hub'),
      1238,
      122,
      360,
      31,
      key === 'cbb' ? amber : dim,
      'right',
    );
    Object.entries(tabs).forEach(([id, title], i) =>
      button(p, id, 46 + 308 * i, 144, 292, title, () => select(id), tab === id),
    );
    button(p, 'refresh', 970, 144, 284, 'Refresh', () => {
      refresh(true);
      redraw();
    });
    if (status === 'loading') message(c, 'Checking Sports Hub…', 'Reading published records');
    else if (status === 'error')
      message(c, tabs[tab] + ' unavailable', 'Refresh to retry or open the same section in Sports Hub.');
    else if (status === 'idle')
      message(
        c,
        college(key) ? 'Select a Top 25 matchup' : 'Select a matchup on the wall',
        'League results and research also work without a game.',
      );
    else if (status === 'empty')
      message(
        c,
        'No saved forecast for this game',
        key === 'cfb'
          ? 'College football coverage focuses on ranked teams.'
          : 'The current model has no published pregame record for this matchup.',
      );
    else if (tab === 'forecast') forecast(c, p, key, g, item.data);
    else if (tab === 'results') results(c, p, key, item.data);
    else research(c, p, key, item.data);
    button(p, 'back', 46, 464, 255, '‹ Scores', () => act.showPanel('board', true));
    if (detail)
      button(p, 'overview', 318, 464, 382, tab === 'results' ? 'All results' : 'All forecasts', () =>
        inspect(null),
      );
    else if (tab === 'research' && hasTest(key))
      button(p, 'test', 318, 464, 382, historical ? 'Recent decisions' : 'Historical test', () => {
        historical = !historical;
        refresh();
        redraw();
      });
    else if (item?.at) label(c, 'Checked ' + day(new Date(item.at).toISOString()), 325, 512, 370, 30, dim);
    button(
      p,
      'hub',
      718,
      464,
      536,
      (college(key) ? 'Full Hub  /  ' : 'Sports Hub  /  ') +
        (tab === 'research' ? 'Method' : tabs[tab]) +
        ' ↗︎',
      () => act.openLink('Sports Hub', hubLink(key, tab)),
    );
  }
  return { desk, refresh, open, preview };
}
