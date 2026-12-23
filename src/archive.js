// Three linked views over the dated Sports Hub NFL archive.
import { C, text, roundRect } from './panel.js';
import { live, stamp, isStale, loadLive } from './live.js';
import { formBefore } from './football.js';

const clubs = {
  ARI: ['Cardinals', '#ff7892'],
  ATL: ['Falcons', '#ff747f'],
  BAL: ['Ravens', '#b79aff'],
  BUF: ['Bills', '#619fff'],
  CAR: ['Panthers', '#42bdf5'],
  CHI: ['Bears', '#ff9757'],
  CIN: ['Bengals', '#ff8954'],
  CLE: ['Browns', '#ff9855'],
  DAL: ['Cowboys', '#8eb7ea'],
  DEN: ['Broncos', '#ff8952'],
  DET: ['Lions', '#47bdf5'],
  GB: ['Packers', '#ffcd48'],
  HOU: ['Texans', '#ff7c80'],
  IND: ['Colts', '#65adff'],
  JAX: ['Jaguars', '#4accc4'],
  KC: ['Chiefs', '#ff6878'],
  LA: ['Rams', '#ffcf42'],
  LAC: ['Chargers', '#65d0ff'],
  LV: ['Raiders', '#c6d1db'],
  MIA: ['Dolphins', '#38d8c5'],
  MIN: ['Vikings', '#bb92ff'],
  NE: ['Patriots', '#90baf2'],
  NO: ['Saints', '#ebca8f'],
  NYG: ['Giants', '#78adff'],
  NYJ: ['Jets', '#54c99d'],
  PHI: ['Eagles', '#67ccc6'],
  PIT: ['Steelers', '#ffd245'],
  SEA: ['Seahawks', '#9ee36e'],
  SF: ['49ers', '#fba281'],
  TB: ['Buccaneers', '#ff726a'],
  TEN: ['Titans', '#76c3fb'],
  WAS: ['Commanders', '#ffcc68'],
};
clubs.LAR = clubs.LA;
const ice = '#82d8fd',
  gain = '#64dfc0',
  loss = '#ffa476';
const club = (team) => clubs[team] ?? [team, ice];
const score = (n) => (Number.isFinite(n) ? String(n) : '—');
const sign = (n, d = 0) => (Number.isFinite(n) ? (n > 0 ? '+' : '') + n.toFixed(d).replace('-', '−') : '—');
const day = (iso) =>
  Number.isFinite(Date.parse(iso))
    ? new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: /^\d{4}-\d\d-\d\d$/.test(iso) ? 'UTC' : 'America/New_York',
      })
    : 'Undated';
function label(c, s, x, y, size, color = C.ink, align = 'left', max, display = false) {
  text(c, String(s), x, y, { size, color, align, max, display, weight: 600 });
}
function box(c, x, y, w, h, color, r = 15) {
  if (w <= 0 || h <= 0) return;
  roundRect(c, x, y, w, h, Math.min(r, w / 2, h / 2));
  c.fillStyle = color;
  c.fill();
}
function header(c, p, openToday, title) {
  p.button('archive-live', 46, 77, 258, 66, '‹ All sports', openToday, { size: 32 });
  label(c, title, 334, 123, 42, C.ink, 'left', p.W - 665, true);
  const s = live.nfl,
    stale = isStale('nfl');
  if (s.state === 'ok')
    label(
      c,
      (stale ? 'Stale · ' : 'Updated ') + stamp(s.data.asOf),
      p.W - 48,
      118,
      31,
      stale ? C.blocked : C.soft,
      'right',
      330,
    );
  box(c, 48, 145, p.W - 96, 2, C.line);
}
function empty(c, p) {
  const pending = live.nfl.state === 'loading';
  const title = pending
    ? 'Loading NFL games…'
    : live.nfl.state === 'error'
      ? 'NFL feed unavailable'
      : 'No matchups published';
  label(c, title, p.W / 2, 386, 48, C.ink, 'center', p.W - 96, true);
  if (!pending) p.button('retry', p.W / 2 - 178, 448, 356, 90, 'Refresh games', loadLive, { size: 36 });
}
function move(p, id, x, y, w, title, fn) {
  if (fn) p.button(id, x, y, w, 84, title, fn, { size: 35 });
  else label(p.ctx, title, x + w / 2, y + 54, 35, '#75859a', 'center', w);
}

export function makeArchive({ state, act }) {
  const redraw = act.redrawZone;
  let listPage = null,
    perPlay = false;
  function latest(games) {
    return (
      games.find((g) => g.status === 'Live') ??
      games.findLast((g) => Number.isFinite(g.homeScore) && Number.isFinite(g.awayScore)) ??
      games[0]
    );
  }
  function selection() {
    const data = live.nfl.data;
    if (live.nfl.state !== 'ok' || !data) return null;
    const weeks = data.weeks ?? (data.games?.length ? [data] : []);
    const current =
      weeks.find((w) => w.season === data.season && w.week === data.week) ??
      weeks.find((w) => w.season === data.season) ??
      weeks.at(-1);
    const week = weeks.find((w) => w.week === state.sportsWeek && w.season === state.sportsSeason) ?? current;
    const games = week?.games ?? [];
    if (!games.length) return null;
    const selected = games.find((g) => g.id === state.game) ?? latest(games);
    const index = games.indexOf(selected);
    return { weeks, current, week, games, index, g: games[index] };
  }
  function choose(w, g, show) {
    if (!w || !g) return;
    state.sportsSeason = w.season;
    state.sportsWeek = w.week;
    state.game = g.id;
    listPage = null;
    redraw();
    if (show) act.showPanel?.('board');
  }

  function league(c, p) {
    const s = selection();
    header(c, p, act.openToday, 'NFL weeks');
    if (!s) return empty(c, p);
    const { weeks, current, week, games, index } = s,
      wi = weeks.indexOf(week);
    const jump = (w) => (w ? () => choose(w, latest(w.games), false) : null);
    move(p, 'prev-week', 48, 170, 224, '‹ Earlier', jump(weeks[wi - 1]));
    move(p, 'next-week', 728, 170, 224, 'Later ›', jump(weeks[wi + 1]));
    label(c, week.season + '   /   Week ' + week.week, 500, 227, 42, C.ink, 'center', 420, true);
    const count = 6,
      pages = Math.ceil(games.length / count);
    const page = Math.min(pages - 1, listPage ?? Math.floor(index / count));
    games.slice(page * count, (page + 1) * count).forEach((g, i) => {
      const y = 280 + i * 100,
        id = 'game-' + g.id,
        on = g.id === s.g.id;
      box(c, 48, y, 904, 88, on ? '#1d4157' : p.isHovered(id) ? C.face2 : C.white);
      if (on) box(c, 48, y, 8, 88, ice);
      label(c, g.away, 76, y + 57, 42, C.ink, 'left', 148, true);
      label(c, score(g.awayScore), 287, y + 59, 46, C.ink, 'right', 90, true);
      label(c, g.neutral ? 'vs' : 'at', 335, y + 55, 32, C.soft, 'center');
      label(c, g.home, 388, y + 57, 42, C.ink, 'left', 148, true);
      label(c, score(g.homeScore), 603, y + 59, 46, C.ink, 'right', 90, true);
      label(c, g.status === 'Score' ? day(g.date) : g.status, 908, y + 55, 34, on ? ice : C.soft, 'right', 257);
      p.region(id, 48, y, 904, 88, () => choose(week, g, true));
    });
    move(
      p,
      'league-prev',
      48,
      898,
      208,
      '‹ Back',
      page
        ? () => {
            listPage = page - 1;
            redraw();
          }
        : null,
    );
    move(
      p,
      'league-next',
      744,
      898,
      208,
      'More ›',
      page + 1 < pages
        ? () => {
            listPage = page + 1;
            redraw();
          }
        : null,
    );
    label(
      c,
      page * count + 1 + '–' + Math.min((page + 1) * count, games.length) + ' of ' + games.length + ' games',
      500,
      954,
      34,
      C.soft,
      'center',
      470,
    );
    const seasons = [...new Set(weeks.map((w) => w.season))];
    const year = seasons.indexOf(week.season);
    const earlier = seasons[year - 1],
      later = seasons[year + 1];
    const inSeason = (season) => weeks.filter((w) => w.season === season).at(-1);
    if (earlier) move(p, 'earlier-season', 48, 996, 204, '‹ ' + earlier, jump(inSeason(earlier)));
    move(p, 'latest-week', 266, 996, 468, 'Latest   ·   Week ' + current.week, jump(current));
    if (later) move(p, 'later-season', 748, 996, 204, later + ' ›', jump(inSeason(later)));
  }

  function board(c, p) {
    const s = selection();
    header(c, p, act.openToday, s ? 'NFL    /    ' + s.week.season + '    /    Week ' + s.week.week : 'NFL');
    if (!s) return empty(c, p);
    const { weeks, week, games, index, g } = s;
    const status = g.status === 'Score' ? 'Reported score' : g.status;
    label(c, day(g.date) + '   ·   ' + status, 800, 204, 39, ice, 'center', 1200);
    const sides = [g.away, g.home].map((team) => ({ team, ...formBefore(weeks, g, team) }));
    const limit = Math.max(10, ...sides.flatMap((t) => t.recent.map((r) => Math.abs(r.margin))));
    sides.forEach(({ team, record, recent }, i) => {
      const x = i ? 818 : 48,
        [name, color] = club(team);
      const shade = c.createLinearGradient(x, 0, x + 734, 0);
      shade.addColorStop(i ? 1 : 0, color + '42');
      shade.addColorStop(i ? 0 : 1, '#182638');
      box(c, x, 234, 734, 211, shade, 22);
      box(c, i ? x + 724 : x, 249, 10, 181, color);
      const tx = i ? x + 687 : x + 47,
        align = i ? 'right' : 'left';
      label(
        c,
        team + '   /   ' + (g.neutral ? 'NEUTRAL' : i ? 'HOME' : 'AWAY'),
        tx,
        306,
        36,
        color,
        align,
        370,
        true,
      );
      label(c, name, tx, 391, 64, C.ink, align, 428, true);
      label(
        c,
        score(i ? g.homeScore : g.awayScore),
        i ? x + 40 : x + 694,
        394,
        151,
        C.ink,
        i ? 'left' : 'right',
        225,
        true,
      );
      p.keep?.('column', x, 458, 734, 340, name); // on a phone each team's last games stay one chart
      p.keep?.('figure', x, 524, 734, 270);
      label(c, 'Prior record   ' + record, x + 12, 507, 38, C.ink, 'left', 420, true);
      if (recent.length)
        label(c, 'Last ' + recent.length + ' · tap a margin', x + 722, 505, 30, C.soft, 'right', 354);
      if (!recent.length) {
        label(c, 'No earlier scores this season', x + 367, 662, 35, C.soft, 'center', 695);
        return;
      }
      const baseline = 650;
      box(c, x + 14, baseline, 706, 2, C.line);
      recent.forEach((r, k) => {
        const cx = x + 88 + k * 140,
          id = 'prior-' + i + '-' + r.id,
          height = (Math.abs(r.margin) / limit) * 68,
          up = r.margin >= 0;
        if (p.isHovered(id)) box(c, cx - 65, 529, 130, 256, C.white);
        box(c, cx - 36, up ? baseline - height : baseline, 72, Math.max(3, height), up ? gain : loss, 7);
        label(
          c,
          sign(r.margin),
          cx,
          up ? baseline - height - 13 : baseline + height + 37,
          34,
          up ? gain : loss,
          'center',
          124,
        );
        label(c, r.opponent, cx, 785, 35, C.ink, 'center', 130, true);
        const w = weeks.find((w) => w.season === week.season && w.week === r.week);
        p.region(id, cx - 65, 529, 130, 265, () =>
          choose(
            w,
            w?.games.find((v) => v.id === r.id),
            true,
          ),
        );
      });
    });
    const advance = (delta) =>
      games.length > 1 ? () => choose(week, games[(index + delta + games.length) % games.length], true) : null;
    move(p, 'prev-game', 48, 805, 310, '‹ Previous game', advance(-1));
    move(p, 'next-game', 1242, 805, 310, 'Next game ›', advance(1));
    move(p, 'show-league', 388, 805, 342, 'All matchups', () => act.showPanel?.('league', true));
    move(p, 'show-game', 870, 805, 342, 'Game stats', () => act.showPanel?.('game', true));
    label(c, index + 1 + '/' + games.length, 800, 858, 33, C.soft, 'center', 124);
  }

  function game(c, p) {
    const s = selection();
    header(c, p, act.openToday, 'Offense');
    [
      ['sports', 'Sports Hub'],
      ['survivor', 'Family Survivor'],
      ['caddie', 'Caddie HQ'],
    ].forEach(([id, title], i) => {
      p.button('open-' + id, 48 + i * 342, 904, 320, 88, title, () => act.openApp(id), {
        size: 34,
        main: !i,
      });
    });
    if (!s) return empty(c, p);
    const { g } = s;
    p.button(
      'back-board',
      48,
      165,
      574,
      79,
      '‹   ' + day(g.date) + '   /   ' + g.away + (g.neutral ? ' vs ' : ' at ') + g.home,
      () => act.showPanel?.('board', true),
      { size: 36 },
    );
    p.button(
      'toggle-rates',
      655,
      165,
      397,
      79,
      perPlay ? 'Show totals' : 'Show per play',
      () => {
        perPlay = !perPlay;
        redraw();
      },
      { size: 34 },
    );
    const teams = [g.away, g.home],
      sides = teams.map((t) => g.sides?.[t] || {});
    teams.forEach((team, i) => {
      const x = i ? 1050 : 50,
        align = i ? 'right' : 'left';
      label(c, team, x, 318, 55, club(team)[1], align, 430, true);
      label(c, sides[i].qb || 'QB unavailable', x, 370, 35, C.soft, align, 430);
    });
    const divide = (v, n) => (Number.isFinite(v) && n > 0 ? v / n : null);
    const values = ['pass', 'rush'].map((k) =>
      sides.map((d) => (perPlay ? divide(d[k + 'EPA'], d[k + 'N']) : d[k + 'EPA'])),
    );
    const max = Math.max(0.01, ...values.flat().filter(Number.isFinite).map(Math.abs));
    values.forEach((pair, j) => {
      const y = 434 + j * 105;
      label(c, (j ? 'Rush' : 'Pass') + (perPlay ? ' EPA/play' : ' EPA'), 550, y, 36, C.ink, 'center', 330);
      pair.forEach((v, i) => {
        const col = !Number.isFinite(v) ? C.soft : v < 0 ? loss : gain;
        label(c, sign(v, perPlay ? 2 : 1), i ? 1050 : 50, y, 44, col, i ? 'right' : 'left', 320, true);
        box(c, i ? 575 : 50, y + 22, 475, 17, C.white);
        if (Number.isFinite(v)) {
          const w = (475 * Math.abs(v)) / max;
          box(c, i ? 575 : 525 - w, y + 22, w, 17, col);
        }
      });
    });
    const success = (d) => {
      const r = divide(d.success, d.plays);
      return r == null ? '—' : Math.round(100 * r) + '%';
    };
    [
      ['Success rate', success],
      ['Explosive plays', (d) => score(d.explosive)],
      ['Plays', (d) => score(d.plays)],
    ].forEach(([title, fmt], j) => {
      const y = 647 + j * 67;
      label(c, title, 550, y, 34, C.soft, 'center');
      label(c, fmt(sides[0]), 50, y, 41, C.ink, 'left', 270, true);
      label(c, fmt(sides[1]), 1050, y, 41, C.ink, 'right', 270, true);
    });
    label(c, 'EPA = expected points added. Negative hurts the offense.', 550, 854, 29, C.soft, 'center', 1004);
  }
  return { board, league, game, selection };
}
