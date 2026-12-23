// One Sports room. The NFL archive has its own dates, selection and statistics.
import { C, text, roundRect } from './panel.js';
import { makeArchive } from './archive.js';
import { makeScoreboard } from './scoreboard.js';
import { makeClubhouse } from './clubhouse.js';
import { makeModelDesk } from './modeldesk.js';
import { scorefeed, loadToday, todayET } from './scorefeed.js';
import { sports, todaysGames, sportsTicker, shortDate, gameTime, trackedTeam, teamCode } from './slate.js';
import { ESPN } from './samplemode.js';

const mint = '#80e3c3',
  blue = '#8dd6ff',
  muted = '#bed0df',
  amber = '#ffc582';
const accents = { nfl: mint, nba: '#ffb281', mlb: blue, cfb: '#c7b1ff', cbb: '#ffcb72' };
function label(c, s, x, y, size, color = C.ink, max, align = 'left', bold = false) {
  text(c, String(s), x, y, { size, color, max, align, weight: bold ? 600 : 500, display: size >= 46 });
}
function box(c, x, y, w, h, fill, r = 16) {
  roundRect(c, x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}
function team(g, side) {
  return g[side + 'Short'] || g[side + 'Name'] || g[side] || 'TBD';
}

export function makeSports({ state, act }) {
  let page = 0,
    priorDay = null;
  function mode(archive, today) {
    if (archive) clubhouse.clearPrivate();
    state.sportsArchive = archive;
    state.sportsToday = today;
    page = 0;
    act.redrawZone();
    act.showPanel('board');
  }
  const openToday = () => mode(false, true);
  const controls = { ...act, openToday, openArchive: () => mode(true, false) };
  const archive = makeArchive({ state, act: controls });
  const scores = makeScoreboard({ state, act: controls });
  const ctx = { state, act: controls, selection: scores.selection };
  const clubhouse = makeClubhouse(ctx);
  const models = makeModelDesk(ctx);
  const inArchive = () => !!state.sportsArchive;
  function choose(key, g) {
    state.sportsToday = false;
    state.sportsArchive = false;
    if (g) scores.chooseTodayGame(key, g);
    else {
      scores.chooseTodayLeague(key);
    }
    act.redrawZone();
    act.showPanel('board');
  }
  function model(tab) {
    state.sportsToday = false;
    state.sportsArchive = false;
    models.open(tab);
  }
  function today(c, p) {
    const day = todayET();
    if (day !== priorDay) {
      page = 0;
      priorDay = day;
    }
    const { groups, rows, available, checked } = todaysGames(scorefeed.today, day);
    label(c, 'Today', 48, 130, 64, C.ink, 280, 'left', true);
    label(c, shortDate(day) + '   /   Eastern', 280, 124, 38, muted, 550);
    const coverage = available === 5 ? ESPN : ESPN + '   ·   ' + available + '/5 feeds';
    label(c, coverage + (checked ? '   ·   Checked ' + checked : ''), 1550, 125, 34, muted, 685, 'right');
    groups.forEach(({ key, name, status, stale, usable, unverified, games }, i) => {
      const x = 48 + i * 304,
        id = 'today-' + key;
      box(c, x, 164, 288, 132, p.isHovered(id) ? '#334d62' : '#172a3a');
      box(c, x, 164, 288, 6, accents[key], 3);
      label(c, name, x + 21, 222, name.length > 5 ? 38 : 43, accents[key], 248, 'left', true);
      label(
        c,
        unverified && !stale ? games.length + ' verified' : status,
        x + 21,
        274,
        34,
        stale || !usable || unverified ? amber : C.ink,
        248,
      );
      p.region(id, x, 164, 288, 132, () => choose(key));
    });
    const count = 4,
      pages = Math.max(1, Math.ceil(rows.length / count));
    page = Math.max(0, Math.min(page, pages - 1));
    label(c, 'Choose a game', 48, 350, 35, muted, 375);
    label(c, 'Away', 460, 350, 32, muted, 235);
    label(c, 'Home', 910, 350, 32, muted, 238);
    label(c, 'Saved winner forecast', 1484, 350, 32, muted, 353, 'right');
    if (!rows.length) {
      const pending = groups.some((x) => x.status === 'Checking…');
      label(
        c,
        pending
          ? 'Checking schedules…'
          : available
            ? 'No matching games on the available feeds'
            : 'Scores unavailable',
        800,
        523,
        54,
        C.ink,
        1460,
        'center',
        true,
      );
      label(
        c,
        'College games require a verified Top 25 team. Choose a league for more dates.',
        800,
        601,
        38,
        muted,
        1450,
        'center',
      );
      p.button('today-retry', 588, 659, 424, 86, 'Refresh scores', () => refresh(true), { size: 35 });
    }
    rows.slice(page * count, (page + 1) * count).forEach(({ key, g, stale }, i) => {
      const y = 377 + i * 104,
        id = 'today-game-' + i,
        follow = trackedTeam(key, g);
      box(c, 48, y, 1504, 94, p.isHovered(id) ? '#294658' : follow ? '#14383b' : '#142535');
      box(c, 48, y + 11, 6, 72, accents[key], 3);
      p.breakAt?.(460); // on a phone the teams and forecast go under the league and time
      label(c, key.toUpperCase(), 73, y + 60, 33, accents[key], 153, 'left', true);
      const status = gameTime(g);
      label(
        c,
        stale ? 'Stale · ' + status : status,
        239,
        y + 60,
        34,
        stale ? amber : g.status === 'Live' ? mint : muted,
        203,
      );
      const scored = Number.isFinite(g.awayScore) && Number.isFinite(g.homeScore);
      for (const [side, x] of [
        ['away', 460],
        ['home', 910],
      ]) {
        label(c, teamCode(g, side), x, y + 42, 41, C.ink, 237, 'left', true);
        label(c, team(g, side), x, y + 78, 28, muted, 235);
      }
      label(
        c,
        scored ? g.awayScore + ' – ' + g.homeScore : g.neutral ? 'vs' : 'at',
        804,
        y + 60,
        scored ? 41 : 33,
        scored ? C.ink : muted,
        190,
        'center',
        true,
      );
      const pick = models.preview(key, g);
      const side = pick?.home === true ? g.home : pick?.home === false ? g.away : pick?.selection;
      const prob = Number.isFinite(pick?.prob) ? '   ' + Math.round(100 * pick.prob) + '%' : '';
      label(
        c,
        pick ? side + prob : '—',
        1484,
        y + (pick ? 43 : 60),
        37,
        !pick ? muted : pick.research ? amber : mint,
        297,
        'right',
        true,
      );
      if (pick)
        label(
          c,
          pick.research ? 'Research only' : pick.warning ? 'See model caveat' : 'Pregame model',
          1484,
          y + 78,
          28,
          muted,
          297,
          'right',
        );
      label(c, '›', 1512, y + 62, 54, accents[key], 40, 'center');
      p.region(id, 48, y, 1504, 94, () => choose(key, g));
    });
    if (page > 0)
      p.button(
        'today-prev',
        48,
        802,
        238,
        83,
        '‹ Previous',
        () => {
          page--;
          act.redrawZone();
        },
        { size: 34 },
      );
    if (page + 1 < pages)
      p.button(
        'today-next',
        1314,
        802,
        238,
        83,
        'More ›',
        () => {
          page++;
          act.redrawZone();
        },
        { size: 34 },
      );
    label(
      c,
      rows.length
        ? page * count + 1 + '–' + Math.min(rows.length, page * count + count) + ' of ' + rows.length
        : 'Today',
      421,
      858,
      33,
      muted,
      228,
      'center',
    );
    p.button('today-clubs', 558, 802, 350, 83, 'My leagues', () => act.showPanel('game', true), { size: 36 });
    p.button('today-history', 928, 802, 350, 83, 'NFL archive', controls.openArchive, { size: 36 });
  }
  function shortcuts(c, p) {
    const key = state.sportsKey;
    label(c, 'Sports desk', 46, 143, 59, C.ink, 600, 'left', true);
    label(c, 'Skyline   /   ' + shortDate(todayET()), 1254, 132, 36, mint, 565, 'right');
    label(c, 'Pick a game on the wall to see its forecast and research here.', 48, 218, 36, muted, 1200);
    p.button(
      'today-results',
      46,
      269,
      591,
      100,
      (sports[key] || 'NFL') + ' model results',
      () => model('results'),
      { size: 40, main: true },
    );
    p.button('today-leagues', 661, 269, 593, 100, 'Fantasy and pools', () => act.showPanel('game', true), {
      size: 40,
    });
    p.button('today-standings', 46, 393, 591, 100, 'Teams and standings', scores.openStandings, { size: 40 });
    p.button('today-hub', 661, 393, 593, 100, 'Open Sports Hub ↗', () => act.openApp('sports'), { size: 40 });
  }
  function archiveDesk(c, p) {
    const s = archive.selection();
    label(c, 'NFL archive', 48, 144, 59, mint, 615, 'left', true);
    if (s) label(c, s.week.season + '   /   Week ' + s.week.week, 1254, 135, 38, muted, 540, 'right');
    label(c, s ? s.g.away + '   vs   ' + s.g.home : 'Historical matchups', 48, 239, 60, C.ink, 1200, 'left', true);
    label(
      c,
      'Use the week list to change games. Select a margin on the wall to revisit that game.',
      48,
      308,
      32,
      muted,
      1200,
    );
    p.button('archive-live', 48, 385, 375, 104, '‹ All sports', openToday, { main: true, size: 39 });
    p.button('archive-weeks', 461, 385, 375, 104, 'Weeks', () => act.showPanel('league', true), { size: 39 });
    p.button('archive-offense', 874, 385, 375, 104, 'Offense', () => act.showPanel('game', true), { size: 39 });
  }
  async function refresh(force = false) {
    if (state.dock !== 'sports') return;
    const tasks = [loadToday(force)];
    if (!inArchive()) {
      tasks.push(scores.refresh(force));
      if (!state.sportsToday) tasks.push(models.refresh(force));
      if (force) tasks.push(clubhouse.refresh());
    }
    await Promise.allSettled(tasks);
  }
  return {
    board: (c, p) => (inArchive() ? archive.board : state.sportsToday ? today : scores.board)(c, p),
    league: (c, p) => (inArchive() ? archive.league : scores.league)(c, p),
    game: (c, p) => (inArchive() ? archive.game : clubhouse.game)(c, p),
    sportsdesk: (c, p) => (inArchive() ? archiveDesk : state.sportsToday ? shortcuts : models.desk)(c, p),
    sports: {
      refresh,
      openToday,
      clearPrivate: clubhouse.clearPrivate,
      selection: scores.selection,
      ticker: () => sportsTicker(scorefeed.today, todayET()),
    },
  };
}
