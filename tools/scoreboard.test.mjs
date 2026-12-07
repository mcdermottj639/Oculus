// Synthetic ESPN fixtures. No requests leave the test process.
import { register } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scorefeed, todayET, shiftDate } from '../src/scorefeed.js';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register(
  'data:text/javascript,' +
    encodeURIComponent(`export function resolve(id,context,next) {
  return next(id==='three'?${JSON.stringify(three)}:id,context);
}`),
  import.meta.url,
);
const { makeScoreboard } = await import('../src/scoreboard.js');

function panel(draw, W, H) {
  const actions = new Map(),
    labels = [];
  const ctx = new Proxy(
    {
      fillText: (s) => labels.push(s),
      measureText: (s) => ({ width: s.length * 12 }),
      createLinearGradient: () => ({ addColorStop() {} }),
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  );
  draw(ctx, {
    ctx,
    W,
    H,
    isHovered: () => false,
    region(id, x, y, w, h, fn) {
      assert.ok(x >= 0 && y >= 72 && x + w <= W && y + h <= H, id + ' fits the panel');
      assert.ok(!actions.has(id) && typeof fn === 'function', id + ' is a unique action');
      actions.set(id, fn);
    },
  });
  return {
    labels: labels.join(' '),
    has: (id) => actions.has(id),
    tap(id) {
      assert.ok(actions.has(id), 'Expected ' + id);
      return actions.get(id)();
    },
  };
}
function game(id, date, live = false) {
  return {
    id,
    date,
    competitions: [
      {
        status: { type: { state: live ? 'in' : 'pre', shortDetail: live ? 'Q3' : 'Scheduled' } },
        competitors: ['home', 'away'].map((homeAway, i) => ({
          homeAway,
          team: { id: i + 1, abbreviation: i ? 'AAA' : 'BBB', displayName: i ? 'Away' : 'Home' },
          score: i ? 0 : 14,
        })),
      },
    ],
  };
}
function setup(t) {
  const state = { sportsToday: true },
    calls = [];
  const scores = makeScoreboard({
    state,
    act: {
      redrawZone() {},
      showPanel(...args) {
        calls.push(args);
      },
      openArchive() {
        calls.push('archive');
      },
      openToday() {
        calls.push('today');
      },
    },
  });
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('/standings'))
      return Response.json({
        children: ['East', 'West'].map((name, i) => ({
          name,
          standings: {
            season: 2026,
            entries: [
              { team: { id: 50 + i, displayName: name + ' Stars' }, stats: [{ name: 'winPercent', value: 0.6 }] },
            ],
          },
        })),
      });
    if (url.includes('/schedule'))
      return Response.json({
        team: { abbreviation: 'BBB', displayName: 'Test team' },
        events: [game('jan', '2026-01-02T01:00:00Z'), game('feb', '2026-02-02T01:00:00Z')],
      });
    const d = new URL(url).searchParams.get('dates');
    const date = d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6);
    const events = Array.from({ length: 7 }, (_, i) => game('g' + i, date + 'T20:00:00Z', i === 0));
    if (url.includes('college-')) {
      events[0].competitions[0].competitors[0].curatedRank = { current: 25 };
      events[3].competitions[0].competitors[1].curatedRank = { current: 1 };
      for (const c of events[1].competitions[0].competitors) c.curatedRank = { current: 99 };
    }
    return Response.json({ events });
  });
  return {
    state,
    calls,
    scores,
    board: () => panel(scores.board, 1600, 907),
    league: () => panel(scores.league, 1000, 1100),
  };
}

test('daily matchup, all games, dates, Today, shortcuts and absent selections', async (t) => {
  const { state, calls, scores, board, league } = setup(t);
  await league().tap('sport-nba');
  assert.equal(state.sportsToday, false);
  assert.equal(scores.selection().game.id, 'g0');
  assert.match(board().labels, /Live/);
  league().tap('league-next');
  league().tap('game-g6');
  assert.deepEqual(calls.pop(), ['board']);
  assert.equal(scores.selection().game.homeScore, null, 'scheduled placeholders stay hidden');
  board().tap('show-research');
  assert.deepEqual(calls.pop(), ['sportsdesk', true]);
  await board().tap('week-prev');
  assert.equal(scores.selection().date, shiftDate(todayET(), -7));
  await league().tap('day-today');
  assert.equal(scores.selection().date, todayET());
  await scores.chooseTodayGame('cfb', { id: 'g3' });
  assert.equal(scores.selection().game.id, 'g3');
  scorefeed.boards.cfb.data.games = scorefeed.boards.cfb.data.games.filter((g) => g.id !== 'g3');
  assert.equal(scores.selection().game, null);
  assert.match(board().labels, /Selected game unavailable/);
  board().tap('all-today');
  league().tap('open-archive');
  assert.deepEqual(calls.slice(-2), ['today', 'archive']);
});

test('favorite schedules, month jumps, Eastern dates and standings drilldown', async (t) => {
  const { state, scores, board, league } = setup(t);
  await league().tap('favorite-BOS');
  assert.equal(state.sportsKey, 'mlb');
  assert.equal(scores.selection().date, '2026-01-01');
  board().tap('month-next');
  assert.equal(scores.selection().game.id, 'feb');
  await board().tap('game-day');
  assert.equal(state.sportsTeam, null);
  assert.equal(scores.selection().date, '2026-02-01');
  await league().tap('favorite-PHI');
  assert.equal(state.sportsKey, 'nfl');
  league().tap('tab-standings');
  await scores.refresh();
  assert.match(league().labels, /60.0%/);
  league().tap('group-next');
  await league().tap('standing-51');
  assert.equal(state.sportsTeam, '51');
});

test('refresh failure labels retained data stale and another date never shows that slate', async (t) => {
  const { scores, board } = setup(t);
  await scores.chooseLeague('cbb');
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));
  await scores.refresh(true);
  assert.match(board().labels, /Stale/);
  assert.equal(scores.selection().game.id, 'g0');
  await scores.chooseDate(shiftDate(todayET(), 1));
  assert.equal(scores.selection().game, null);
  assert.match(board().labels, /unavailable/);
});

test('single-game boards expose both schedules and the direct standings shortcut', async (t) => {
  const { scores, board, league, calls } = setup(t);
  await scores.chooseLeague('mlb');
  scorefeed.boards.mlb.data.games = scorefeed.boards.mlb.data.games.slice(0, 1);
  assert.ok(board().has('schedule-home') && league().has('schedule-away'));
  await board().tap('schedule-away');
  assert.equal(scores.selection().team, '2');
  scores.openStandings();
  await scores.refresh();
  assert.deepEqual(calls.pop(), ['league', true]);
  assert.ok(league().has('standing-50'));
});

test('college lists show both rank positions, explain missing ranks and retain full standings', async (t) => {
  const { scores, board, league, state } = setup(t);
  await scores.chooseTodayLeague('cfb');
  await scores.refresh(true);
  assert.deepEqual(
    scores.selection().slate.games.map((g) => g.id),
    ['g0', 'g3'],
  );
  assert.match(board().labels, /Top 25 only/);
  assert.match(board().labels, /#25 BBB/);
  assert.match(board().labels, /#1 AAA/);
  assert.match(league().labels, /No. 25/);
  assert.match(league().labels, /No. 1/);
  assert.ok(!league().has('game-g1'));
  assert.match(board().labels, /4 games omitted/);
  const before = state.modelSelection;
  league().tap('game-g3');
  assert.equal(state.modelSelection, before + 1);
  scores.openStandings();
  await scores.refresh();
  assert.match(league().labels, /All standings/);
  await league().tap('standing-50');
  assert.equal(scores.selection().game, null);
  assert.match(board().labels, /No verified Top 25 games/);
  assert.match(board().labels, /2 games omitted/);
  assert.match(league().labels, /No verified Top 25 games/);
});
