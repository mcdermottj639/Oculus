// ESPN daily boards, team schedules and standings. The score wall and research
// desk read the same game. The separate NFL archive keeps its own selection.
import { C, text, roundRect } from './panel.js';
import {
  comparisonKey,
  loadComparison,
  teamForm,
  scorefeed,
  loadBoard,
  loadStandings,
  loadTeam,
  todayET,
  shiftDate,
} from './scorefeed.js';
import { ESPN, LIVE } from './samplemode.js';

const names = { nfl: 'NFL', mlb: 'MLB', nba: 'NBA', cfb: 'College football', cbb: 'College basketball' };
const college = (key) => key === 'cfb' || key === 'cbb';
const rankedName = (g, side) => (g[side + 'Rank'] ? '#' + g[side + 'Rank'] + ' ' : '') + g[side];
function emptyGames(s) {
  if (college(s.key)) return 'No verified Top 25 games';
  return s.team ? 'No team games published' : 'No games listed for this date';
}
function coverage(s) {
  const hidden = s.slate?.unverified;
  if (hidden) return hidden + (hidden === 1 ? ' game omitted' : ' games omitted') + ' with missing ranks';
  return s.team
    ? 'Only games with a published Top 25 rank appear.'
    : 'At least one team must have an ESPN rank of 1–25.';
}
const favorites = [
  { key: 'nfl', team: 'PHI', name: 'Eagles', color: '#78dbcf' },
  { key: 'mlb', team: 'BOS', name: 'Red Sox', color: '#ff9697' },
];
const blue = '#8bd9ff',
  green = '#79e3bc',
  dim = '#bbccdf',
  muted = '#202e43',
  dark = '#091725';
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (d) =>
  dayPattern.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const dayOf = (iso) =>
  validDay(iso) ? iso : Number.isFinite(Date.parse(iso)) ? todayET(new Date(iso).getTime()) : null;
const format = (iso, opts) =>
  !Number.isFinite(Date.parse(iso))
    ? 'Date unavailable'
    : new Date(iso).toLocaleString('en-US', { timeZone: validDay(iso) ? 'UTC' : 'America/New_York', ...opts });
const dateLabel = (iso) => format(iso, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const shortDay = (iso) => format(iso, { month: 'short', day: 'numeric' });
const clock = (iso) =>
  !iso || validDay(iso) || !Number.isFinite(Date.parse(iso))
    ? 'Time TBA'
    : format(iso, { hour: 'numeric', minute: '2-digit' }) + ' ET';
const score = (g, side) =>
  g.status !== 'Scheduled' && Number.isFinite(g[side + 'Score']) ? String(g[side + 'Score']) : '—';
const matchupTime = (g) =>
  g.status === 'Scheduled'
    ? /TBD|TBA/i.test(g.detail || '')
      ? 'Time TBA'
      : clock(g.date)
    : g.status === 'Live'
      ? LIVE
      : g.status || 'Status unavailable';
const preferred = (games, key, team) => {
  const favorite = favorites.find((f) => f.key === key)?.team;
  const isFavorite = (g) => favorite && (g.home === favorite || g.away === favorite);
  return (
    games.find((g) => g.status === 'Live' && isFavorite(g)) ||
    games.find((g) => g.status === 'Live') ||
    (!team && games.find(isFavorite)) ||
    games.find((g) => g.status === 'Scheduled') ||
    (team ? games.at(-1) : games[0]) ||
    null
  );
};
function label(c, value, x, y, size, color = C.ink, max, align = 'left', bold = false) {
  text(c, String(value), x, y, { size, color, max, align, weight: bold ? 650 : 500, display: size >= 52 });
}
function box(c, x, y, w, h, color, r = 16) {
  roundRect(c, x, y, w, h, Math.min(r, w / 2, h / 2));
  c.fillStyle = color;
  c.fill();
}
function button(p, id, x, y, w, h, title, run, active = false, size = 35, accent = blue) {
  const c = p.ctx,
    hot = run && p.isHovered(id);
  box(c, x, y, w, h, hot ? '#385775' : active ? accent : run ? muted : '#162131');
  label(
    c,
    title,
    x + w / 2,
    y + h / 2 + size * 0.34,
    size,
    active && !hot ? dark : run ? C.ink : '#8a9bb0',
    w - 18,
    'center',
    true,
  );
  if (run) p.region(id, x, y, w, h, run);
}
function source(c, entry, x, y, w) {
  const time = entry?.asOf
    ? format(entry.asOf, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET'
    : '';
  const stale = entry?.stale || entry?.state === 'error' || !!entry?.error;
  const status =
    entry?.state === 'error'
      ? 'Unavailable'
      : entry?.refreshing
        ? 'Refreshing'
        : time
          ? entry.sourceDated
            ? 'Updated'
            : 'Checked'
          : entry?.state === 'ok'
            ? 'Undated'
            : 'Loading';
  const msg = ESPN + '   ·   ' + (stale && time ? 'Stale   ·   ' : '') + status + (time ? ' ' + time : '');
  label(c, msg, x, y, 31, stale ? C.blocked : dim, w, 'right');
}
function unavailable(entry, empty) {
  if (entry?.state === 'error') return 'ESPN data unavailable';
  return entry?.state === 'ok' ? empty : 'Loading ESPN…';
}
function trim(value, fallback) {
  if (!/^#[\da-f]{6}$/i.test(value)) return fallback;
  // Lift very dark team colors above the navy background.
  return (
    '#' +
    value
      .slice(1)
      .match(/../g)
      .map((v) =>
        Math.round(69 + parseInt(v, 16) * 0.73)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
function side(c, g, which, x) {
  const home = which === 'home',
    code = g[which],
    name = g[which + 'Name'] || code;
  const tint = trim(g[which + 'Color'], home ? '#ffba83' : blue),
    points = score(g, which);
  const grad = c.createLinearGradient(x, 0, x + 601, 0);
  grad.addColorStop(home ? 1 : 0, tint + '4c');
  grad.addColorStop(home ? 0 : 1, '#192539');
  box(c, x, 269, 601, 280, grad, 26);
  box(c, home ? x + 592 : x, 291, 9, 236, tint);
  const rank = g[which + 'Rank'],
    record = g[which + 'Record'];
  label(
    c,
    (g.neutral ? 'Neutral' : home ? 'Home' : 'Away') + (rank ? '   ·   No. ' + rank : ''),
    x + 37,
    330,
    36,
    dim,
    291,
  );
  label(c, code, x + 34, 433, 86, C.ink, 306, 'left', true);
  label(c, name, x + 37, 505, 37, C.ink, 527);
  if (points !== '—') {
    label(c, points, x + 560, 437, 123, C.ink, 236, 'right', true);
    if (record) label(c, record, x + 560, 328, 35, dim, 211, 'right');
  } else if (record) {
    label(c, 'Record', x + 560, 330, 34, dim, 236, 'right');
    label(c, record, x + 560, 424, 46, C.ink, 236, 'right', true);
  }
}

export function makeScoreboard({ state, act }) {
  if (!Object.hasOwn(names, state.sportsKey)) state.sportsKey = 'nfl';
  if (!validDay(state.sportsDate)) state.sportsDate = null;
  state.sportsTeam = /^[a-z0-9]{1,12}$/i.test(state.sportsTeam || '')
    ? String(state.sportsTeam).toUpperCase()
    : null;
  state.scoreGame ??= null;
  let comparison = null;
  let tab = 'games',
    gamePage = null,
    wallPage = null,
    group = null,
    standingsPage = 0;
  const day = () => state.sportsDate || todayET();
  const show = (id) => act.showPanel?.(id, true);
  function selection() {
    const key = state.sportsKey,
      team = state.sportsTeam;
    let entry = team ? scorefeed.teams[key + ':' + team] : scorefeed.boards[key];
    if (!team && entry?.date !== day()) entry = null;
    const slate = entry?.data || null,
      games = slate?.games || [];
    const game =
      state.scoreGame != null
        ? games.find((g) => String(g.id) === String(state.scoreGame)) || null
        : preferred(games, key, team);
    return { key, date: team ? dayOf(game?.date) : day(), slate, game, entry, team };
  }
  function refresh(force = false) {
    const key = state.sportsKey,
      team = state.sportsTeam;
    const requests = [team ? loadTeam(key, team, force) : loadBoard(key, day(), force)];
    const game = selection().game;
    if (game && comparison === key + '/' + game.id && !state.sportsToday)
      requests.push(...['away', 'home'].map((side) => loadComparison(key, game, side, force)));
    if (tab === 'standings') requests.push(loadStandings(key, force));
    return Promise.all(requests);
  }
  function activate(key, date, team, id) {
    if (!Object.hasOwn(names, key) || (date && !validDay(date))) return;
    comparison = null;
    Object.assign(state, {
      modelSelection: (state.modelSelection || 0) + 1,
      sportsToday: false,
      sportsKey: key,
      sportsDate: date === todayET() ? null : date,
      sportsTeam: team,
      scoreGame: id,
    });
    gamePage = wallPage = group = null;
    standingsPage = 0;
    tab = 'games';
    const result = refresh();
    act.redrawZone();
    return result;
  }
  const chooseLeague = (key) => activate(key, state.sportsDate, null, null);
  const chooseDate = (date) => activate(state.sportsKey, date, null, null);
  const chooseTeam = (key, team) => activate(key, null, String(team).toUpperCase(), null);
  const chooseTodayGame = (key, game) => activate(key, null, null, game.id);
  function chooseGame(id) {
    const g = selection().slate?.games?.find((g) => String(g.id) === String(id));
    if (!g) return;
    state.sportsToday = false;
    state.modelSelection = (state.modelSelection || 0) + 1;
    comparison = null;
    state.scoreGame = g.id;
    gamePage = wallPage = null;
    act.redrawZone();
    act.showPanel?.('board');
  }
  function setTab(next) {
    tab = next;
    if (tab === 'standings') loadStandings(state.sportsKey);
    act.redrawZone();
  }
  const moveDate = (n) => () => chooseDate(shiftDate(day(), n));
  const retry = () => refresh(true);
  function page(p, id, count, size, requested, update) {
    const pages = Math.max(1, Math.ceil(count / size));
    const n = Math.max(0, Math.min(requested, pages - 1));
    const move = (i) => () => {
      update(i);
      act.redrawZone();
    };
    button(p, id + '-prev', 44, 937, 213, 79, 'Previous', n ? move(n - 1) : null);
    button(p, id + '-next', 743, 937, 213, 79, 'Next', n + 1 < pages ? move(n + 1) : null);
    label(
      p.ctx,
      n * size + 1 + '–' + Math.min(count, (n + 1) * size) + ' of ' + count,
      500,
      989,
      35,
      dim,
      446,
      'center',
    );
    return n * size;
  }
  function leftEmpty(c, p, entry, title) {
    label(c, unavailable(entry, title), 500, 714, 41, C.ink, 905, 'center');
    if (entry?.state !== 'loading') button(p, 'league-refresh', 300, 798, 400, 86, 'Refresh', retry);
  }
  function drawGames(c, p, s) {
    const { team, entry, slate, game } = s;
    if (team) {
      label(c, slate?.name || 'Team schedule', 44, 521, 38, C.ink, 627, 'left', true);
      button(p, 'day-today', 688, 466, 268, 78, 'Daily scores', () => chooseDate(null));
    } else {
      button(p, 'day-prev', 44, 466, 106, 78, '‹', moveDate(-1), false, 53);
      label(c, dateLabel(day()), 386, 518, 35, C.ink, 448, 'center', true);
      button(p, 'day-next', 620, 466, 106, 78, '›', moveDate(1), false, 53);
      button(p, 'day-today', 746, 466, 210, 78, 'Today', () => chooseDate(null));
    }
    if (college(s.key) && entry?.state === 'ok') {
      const omitted = s.slate?.unverified;
      if (omitted) {
        label(c, omitted + ' omitted', 44, 1045, 29, dim, 245);
        label(c, 'Missing ranks', 44, 1078, 29, dim, 245);
      } else label(c, 'Top 25 only', 44, 1067, 29, dim, 245);
      source(c, entry, 956, 1067, 655);
    } else source(c, entry, 956, 1067, 912);
    const games = slate?.games || [];
    if (!games.length) return leftEmpty(c, p, entry, emptyGames(s));
    const start = page(p, 'league', games.length, 4, gamePage ?? Math.floor(games.indexOf(game) / 4), (n) => {
      gamePage = n;
    });
    games.slice(start, start + 4).forEach((g, i) => {
      const id = 'game-' + g.id,
        y = 567 + i * 92,
        active = game === g;
      box(c, 44, y, 912, 83, p.isHovered(id) ? '#364b63' : active ? '#1c4055' : muted);
      if (active) box(c, 44, y + 6, 7, 71, blue);
      for (const [side, x] of [
        ['away', 67],
        ['home', 395],
      ]) {
        const rank = g[side + 'Rank'];
        if (rank) label(c, 'No. ' + rank, x, y + 30, 29, blue, 143, 'left', true);
        label(c, g[side], x, y + (rank ? 69 : 56), rank ? 35 : 40, C.ink, 145, 'left', true);
      }
      if (g.status !== 'Scheduled') label(c, score(g, 'away'), 300, y + 55, 40, C.ink, 82, 'right', true);
      label(c, g.neutral ? 'vs' : 'at', 349, y + 53, 32, dim, 62, 'center');
      if (g.status !== 'Scheduled') label(c, score(g, 'home'), 632, y + 55, 40, C.ink, 82, 'right', true);
      if (team)
        label(
          c,
          format(g.date, { month: 'short', day: 'numeric', year: 'numeric' }),
          927,
          y + 32,
          29,
          dim,
          255,
          'right',
        );
      label(c, matchupTime(g), 927, y + (team ? 68 : 54), 33, g.status === 'Live' ? green : dim, 259, 'right');
      p.region(id, 44, y, 912, 83, () => chooseGame(g.id));
    });
    if (!team && games.length === 1) {
      const g = games[0];
      label(c, college(s.key) ? 'Team schedules   ·   Top 25 games only' : 'Team schedules', 44, 742, 37, dim);
      ['away', 'home'].forEach((side, i) => {
        if (g[side + 'Id'])
          button(p, 'schedule-' + side, 44 + i * 465, 778, 447, 91, g[side + 'Name'] || g[side], () =>
            chooseTeam(s.key, g[side + 'Id']),
          );
      });
    }
  }
  function drawStandings(c, p, s) {
    const entry = scorefeed.standings[s.key],
      rows = entry?.data?.rows || [];
    source(c, entry, 956, 1067, 912);
    if (!rows.length) return leftEmpty(c, p, entry, 'No standings published');
    const groupOf = (r) => r.group || 'All teams',
      groups = [...new Set(rows.map(groupOf))];
    const current = groups.includes(group) ? group : groups[0],
      i = groups.indexOf(current);
    const switchGroup = (d) => () => {
      group = groups[(i + d + groups.length) % groups.length];
      standingsPage = 0;
      act.redrawZone();
    };
    button(p, 'group-prev', 44, 466, 116, 78, '‹', groups.length > 1 ? switchGroup(-1) : null, false, 53);
    label(c, current, 500, 518, 36, C.ink, 655, 'center', true);
    button(p, 'group-next', 840, 466, 116, 78, '›', groups.length > 1 ? switchGroup(1) : null, false, 53);
    const season = entry.data.seasonLabel || entry.data.season || '';
    label(
      c,
      (season ? season + '   ·   ' : '') + (college(s.key) ? 'Top 25 games' : 'Team schedule'),
      48,
      590,
      31,
      dim,
      487,
    );
    label(c, 'Record', 732, 590, 31, dim, 180, 'right');
    label(c, 'Win %', 927, 590, 31, dim, 160, 'right');
    const list = rows.filter((r) => groupOf(r) === current);
    const start = page(p, 'standing', list.length, 4, standingsPage, (n) => {
      standingsPage = n;
    });
    list.slice(start, start + 4).forEach((r, i) => {
      const y = 611 + i * 79,
        id = 'standing-' + r.id;
      box(c, 44, y, 912, 74, p.isHovered(id) ? '#364b63' : muted);
      label(c, r.name || r.team, 65, y + 49, 34, C.ink, 483, 'left', true);
      label(c, r.record || '—', 732, y + 49, 34, C.ink, 172, 'right');
      label(c, Number.isFinite(r.pct) ? (r.pct * 100).toFixed(1) + '%' : '—', 927, y + 49, 34, dim, 171, 'right');
      if (r.id) p.region(id, 44, y, 912, 74, () => chooseTeam(s.key, r.id));
    });
  }
  function league(c, p) {
    const s = selection();
    button(p, 'all-today', 44, 80, 437, 83, 'Today across leagues', act.openToday, state.sportsToday);
    button(p, 'open-archive', 497, 80, 251, 83, 'NFL history', act.openArchive);
    button(p, 'show-board', 764, 80, 192, 83, 'Wall', () => {
      state.sportsToday = false;
      act.redrawZone();
      show('board');
    });
    Object.keys(names).forEach((k, i) =>
      button(p, 'sport-' + k, 44 + i * 185, 181, 172, 80, k.toUpperCase(), () => chooseLeague(k), s.key === k, 38),
    );
    favorites.forEach((f, i) =>
      button(
        p,
        'favorite-' + f.team,
        44 + i * 465,
        279,
        447,
        80,
        '★  ' + f.name,
        () => chooseTeam(f.key, f.team),
        s.key === f.key && s.team === f.team,
        37,
        f.color,
      ),
    );
    button(
      p,
      'tab-games',
      44,
      377,
      447,
      76,
      college(s.key) ? 'Top 25 games' : 'Games',
      () => setTab('games'),
      tab === 'games',
    );
    button(
      p,
      'tab-standings',
      509,
      377,
      447,
      76,
      college(s.key) ? 'All standings' : 'Standings',
      () => setTab('standings'),
      tab === 'standings',
    );
    if (tab === 'games') drawGames(c, p, s);
    else drawStandings(c, p, s);
  }
  function dateStrip(c, p, s) {
    if (s.team) {
      const games = s.slate?.games || [],
        month = s.date?.slice(0, 7);
      const previous = games.findLast((g) => dayOf(g.date)?.slice(0, 7) < month);
      const next = games.find((g) => dayOf(g.date)?.slice(0, 7) > month);
      button(p, 'month-prev', 44, 165, 213, 78, '‹ Month', previous ? () => chooseGame(previous.id) : null);
      label(c, s.date ? dateLabel(s.date) : 'Schedule', 503, 217, 36, C.ink, 463, 'center', true);
      button(p, 'month-next', 750, 165, 213, 78, 'Month ›', next ? () => chooseGame(next.id) : null);
      if (s.date)
        button(
          p,
          'game-day',
          985,
          165,
          353,
          78,
          (college(s.key) ? 'Top 25 · ' : 'All on ') + shortDay(s.date),
          () => chooseDate(s.date),
        );
      button(p, 'day-today', 1354, 165, 202, 78, 'Today', () => chooseDate(null));
      return;
    }
    button(p, 'week-prev', 44, 165, 214, 78, '−7 days', moveDate(-7));
    button(p, 'day-prev', 274, 165, 196, 78, '‹ Day', moveDate(-1));
    label(c, dateLabel(s.date), 712, 217, 37, C.ink, 464, 'center', true);
    button(p, 'day-next', 955, 165, 175, 78, 'Day ›', moveDate(1));
    button(p, 'week-next', 1146, 165, 204, 78, '+7 days', moveDate(7));
    button(p, 'day-today', 1366, 165, 190, 78, 'Today', () => chooseDate(null), s.date === todayET());
  }
  function matchup(c, p, s) {
    const g = s.game;
    side(c, g, 'away', 44);
    side(c, g, 'home', 955);
    const status = matchupTime(g),
      live = g.status === 'Live';
    label(
      c,
      g.week && ['nfl', 'cfb'].includes(s.key) ? 'Week ' + g.week : shortDay(g.date),
      800,
      329,
      36,
      dim,
      275,
      'center',
    );
    label(c, status, 800, 409, status.length > 7 ? 39 : 54, live ? green : blue, 284, 'center', true);
    const detail = g.status === 'Scheduled' ? (g.neutral ? 'Neutral site' : 'Scheduled') : g.detail;
    if (detail && detail !== status) label(c, detail, 800, 479, 33, dim, 287, 'center');
    if (comparisonKey(g, 'away') && comparisonKey(g, 'home'))
      button(
        p,
        'compare-teams',
        661,
        495,
        278,
        73,
        'Compare',
        () => {
          comparison = s.key + '/' + g.id;
          const r = refresh();
          act.redrawZone();
          return r;
        },
        true,
      );
    const info = [
      college(s.key) && (s.team || s.slate?.unverified) ? coverage(s) : '',
      s.team && s.slate?.record
        ? (s.slate?.seasonLabel || s.slate?.season || 'Season') + ' record ' + s.slate.record
        : '',
      g.venue,
      Array.isArray(g.broadcast) ? g.broadcast.join(', ') : g.broadcast,
    ]
      .filter(Boolean)
      .join('   ·   ');
    label(c, info || (s.team ? dateLabel(g.date) : 'All times Eastern'), 800, 598, 35, dim, 1500, 'center');
  }
  // Browse up to three games at a time without leaving the center wall.
  function gameStrip(c, p, s) {
    const games = s.slate?.games || [];
    if (!games.length) return;
    if (games.length === 1 && s.game?.awayId && s.game?.homeId) {
      ['away', 'home'].forEach((side, i) =>
        button(
          p,
          'schedule-' + side,
          44 + i * 773,
          634,
          739,
          97,
          rankedName(s.game, side) + (college(s.key) ? ' · Top 25 games' : ' schedule'),
          () => chooseTeam(s.key, s.game[side + 'Id']),
        ),
      );
      return;
    }
    const count = 3,
      pages = Math.ceil(games.length / count);
    const n = Math.max(0, Math.min(wallPage ?? Math.floor(games.indexOf(s.game) / count), pages - 1));
    const move = (d) => () => {
      wallPage = n + d;
      act.redrawZone();
    };
    button(p, 'board-prev', 44, 624, 95, 127, '‹', n ? move(-1) : null, false, 55);
    button(p, 'board-next', 1461, 624, 95, 127, '›', n + 1 < pages ? move(1) : null, false, 55);
    games.slice(n * count, (n + 1) * count).forEach((g, i) => {
      const id = 'pick-' + g.id,
        x = 154 + i * 436,
        y = 624,
        active = s.game === g;
      box(c, x, y, 420, 127, p.isHovered(id) ? '#385775' : active ? '#1c435c' : muted);
      if (active) box(c, x, y + 6, 7, 115, blue);
      if (college(s.key)) {
        // Give each ranked team its own line so both ranks and scores fit.
        ['away', 'home'].forEach((side, j) => {
          label(c, rankedName(g, side), x + 19, y + 50 + j * 52, 33, C.ink, 175, 'left', true);
          if (g.status !== 'Scheduled')
            label(c, score(g, side), x + 261, y + 50 + j * 52, 33, C.ink, 64, 'right', true);
        });
        if (s.team) label(c, shortDay(g.date), x + 401, y + 45, 30, dim, 145, 'right');
        label(
          c,
          matchupTime(g),
          x + 401,
          y + (s.team ? 99 : 74),
          30,
          g.status === 'Live' ? green : dim,
          g.status === 'Scheduled' ? 198 : 134,
          'right',
        );
      } else {
        const scores = score(g, 'home') !== '—' && score(g, 'away') !== '—';
        const pair = scores
          ? g.away + ' ' + g.awayScore + '   ' + g.home + ' ' + g.homeScore
          : g.away + (g.neutral ? ' vs ' : ' at ') + g.home;
        label(c, pair, x + 210, y + 53, 38, C.ink, 383, 'center', true);
        label(
          c,
          (s.team ? shortDay(g.date) + '   ·   ' : '') + matchupTime(g),
          x + 210,
          y + 100,
          32,
          g.status === 'Live' ? green : dim,
          383,
          'center',
        );
      }
      p.region(id, x, y, 420, 127, () => chooseGame(g.id));
    });
  }
  function compare(c, p, s) {
    const g = s.game;
    const sides = ['away', 'home'];
    const rows = sides.map((side) => {
      const entry = scorefeed.comparison[side];
      const ok = entry?.data?.scope === s.key + '/' + comparisonKey(g, side);
      return { entry, form: ok ? teamForm(s.key, g, side, entry.data.games) : null };
    });
    label(c, 'Before this game', 44, 122, 47, C.ink, 417, 'left', true);
    label(
      c,
      shortDay(g.date) +
        '   ·   ' +
        g.season +
        ' season   ·   Last 5 ' +
        (college(s.key) ? 'Top 25 ' : '') +
        'finals listed',
      473,
      119,
      32,
      dim,
      821,
    );
    button(p, 'score-refresh', 1344, 81, 212, 68, 'Refresh', retry);
    const peak = Math.max(1, ...rows.flatMap((r) => r.form?.last.map((e) => Math.abs(e.margin)) || []));
    const signed = (n) => (n > 0 ? '+' : '') + n;
    rows.forEach(({ entry, form }, i) => {
      const side = sides[i],
        x = 44 + 773 * i;
      box(c, x, 156, 739, 512, '#122436');
      label(c, rankedName(g, side), x + 26, 225, 53, blue, 360, 'left', true);
      const last = form?.last || [];
      if (!last.length) {
        label(
          c,
          form
            ? 'No qualifying prior finals'
            : entry?.state === 'error'
              ? 'Schedule unavailable'
              : 'Checking schedule…',
          x + 370,
          391,
          40,
          dim,
          673,
          'center',
        );
      } else {
        const wins = last.filter((e) => e.margin > 0).length,
          losses = last.filter((e) => e.margin < 0).length,
          ties = last.length - wins - losses;
        label(
          c,
          [wins, losses, ...(ties ? [ties] : [])].join('–') + '   /   ' + last.length + ' played',
          x + 710,
          218,
          33,
          C.ink,
          338,
          'right',
        );
        [
          ['Scored', form.scored.toFixed(1)],
          ['Allowed', form.allowed.toFixed(1)],
          ['Margin', signed(+form.margin.toFixed(1))],
        ].forEach(([title, value], j) => {
          label(c, title + ' / game', x + 26 + 235 * j, 278, 29, dim, 218);
          label(
            c,
            value,
            x + 26 + 235 * j,
            335,
            47,
            j === 2 && form.margin < 0 ? '#ff9689' : C.ink,
            218,
            'left',
            true,
          );
        });
        label(
          c,
          (s.key === 'mlb' ? 'Run margin' : 'Point margin') + '   ·   Oldest first',
          x + 26,
          386,
          30,
          dim,
          672,
        );
        box(c, x + 24, 466, 691, 2, '#7890a9', 1);
        last.forEach((e, j) => {
          const xx = x + 94 + j * 138,
            h = Math.max(2, (55 * Math.abs(e.margin)) / peak),
            color = e.margin > 0 ? green : e.margin < 0 ? '#ff9689' : dim;
          box(c, xx - 34, 467 - (e.margin > 0 ? h : 0), 68, h, color, 4);
          label(c, signed(e.margin), xx, 564, 35, color, 125, 'center', true);
          label(c, e.opponent, xx, 602, 31, C.ink, 127, 'center');
        });
      }
      source(c, entry, x + 711, 647, 680);
    });
    const a = rows[0].form?.meeting,
      b = rows[1].form?.meeting;
    const useAway = a && (!b || a.date >= b.date),
      m = useAway ? a : b;
    label(
      c,
      m
        ? 'Last meeting listed   ·   ' +
            dateLabel(m.date) +
            '   ·   ' +
            g.away +
            ' ' +
            (useAway ? m.scored : m.allowed) +
            '    /    ' +
            g.home +
            ' ' +
            (useAway ? m.allowed : m.scored)
        : 'No earlier meeting found in the available schedules',
      800,
      736,
      37,
      dim,
      1490,
      'center',
    );
    button(
      p,
      'compare-back',
      44,
      783,
      485,
      86,
      '‹ Matchup',
      () => {
        comparison = null;
        act.redrawZone();
      },
      true,
    );
    button(p, 'all-today', 549, 783, 490, 86, 'Today across leagues', act.openToday);
    button(p, 'show-research', 1059, 783, 497, 86, 'Research', () => show('sportsdesk'));
  }
  function board(c, p) {
    const s = selection(),
      count = s.slate?.games?.length || 0;
    if (s.game && comparison === s.key + '/' + s.game.id) return compare(c, p, s);
    const title = college(s.key)
      ? s.key.toUpperCase() + '   /   Top 25 only' + (s.team && s.slate?.team ? '   /   ' + s.slate.team : '')
      : s.team
        ? names[s.key] + '   /   ' + (s.slate?.name || 'Schedule')
        : names[s.key] + ' scores';
    label(c, title, 44, 124, 45, C.ink, 612, 'left', true);
    source(c, s.entry, 1323, 120, 654);
    button(p, 'score-refresh', 1344, 81, 212, 68, 'Refresh', retry);
    dateStrip(c, p, s);
    if (s.game) matchup(c, p, s);
    else {
      const reason = count ? 'Selected game unavailable' : emptyGames(s);
      label(c, unavailable(s.entry, reason), 800, 401, 56, C.ink, 1470, 'center', true);
      const hint = count
        ? 'Select another matchup below.'
        : s.entry?.state === 'error'
          ? 'Try Refresh or open NFL history from Leagues.'
          : college(s.key)
            ? coverage(s)
            : s.team
              ? 'Choose another team or open daily scores.'
              : 'Change the date above or check other leagues.';
      if (s.entry?.state !== 'loading') label(c, hint, 800, 486, 39, dim, 1420, 'center');
      if (!count)
        favorites.forEach((f, i) =>
          button(p, 'favorite-' + f.team, 366 + i * 444, 590, 424, 92, f.name + ' schedule', () =>
            chooseTeam(f.key, f.team),
          ),
        );
    }
    gameStrip(c, p, s);
    button(p, 'show-league', 44, 783, 332, 86, 'Leagues', () => show('league'));
    button(p, 'all-today', 392, 783, 409, 86, 'Today across leagues', act.openToday);
    button(p, 'show-my-leagues', 817, 783, 341, 86, 'My leagues', () => show('game'));
    button(p, 'show-research', 1174, 783, 382, 86, 'Research', () => show('sportsdesk'), true);
  }
  function openStandings() {
    setTab('standings');
    show('league');
  }
  return {
    board,
    league,
    selection,
    refresh,
    chooseLeague,
    chooseDate,
    chooseGame,
    chooseTeam,
    chooseTodayGame,
    chooseTodayLeague: (key) => activate(key, null, null, null),
    openStandings,
  };
}
