import test from 'node:test';
import assert from 'node:assert/strict';
import { todayET, shiftDate, parseBoard, parseTeam, parseStandings } from '../src/scorefeed.js';

const day = '2026-12-07';
const response = (data) => Response.json(data);
function game(id = '1', state = 'pre', date = '2026-12-08T01:15Z') {
  return {
    id,
    date,
    season: { year: 2026 },
    links: [{ href: 'https://www.espn.com/game/' + id, rel: ['summary'] }],
    competitions: [
      {
        neutralSite: true,
        venue: { fullName: 'Arena' },
        status: { type: { state } },
        broadcasts: [{ names: ['ABC', 'ESPN'] }],
        competitors: [
          {
            homeAway: 'home',
            team: { id: '2', abbreviation: 'bos', displayName: 'Boston', color: '0d2b56' },
            score: '0',
            curatedRank: { current: 99 },
            records: [{ type: 'total', summary: '5-2' }],
          },
          {
            homeAway: 'away',
            team: { id: '3', abbreviation: 'ny' },
            score: { value: 7 },
            curatedRank: { current: 3 },
          },
        ],
      },
    ],
  };
}

test('Eastern calendar paging survives UTC midnight, leap year and both DST changes', () => {
  assert.equal(todayET('2026-12-08T04:59Z'), day);
  assert.equal(todayET('2026-12-08T05:00Z'), '2026-12-08');
  assert.equal(todayET('2026-06-08T04:00Z'), '2026-06-08');
  assert.equal(shiftDate('2024-03-01', -1), '2024-02-29');
  assert.equal(shiftDate('2026-03-08', 1), '2026-03-09');
  assert.equal(shiftDate('2026-11-01', 1), '2026-11-02');
  assert.throws(() => shiftDate('2026-02-29', 1));
});

test('daily slate accepts overnight UTC, sorts, deduplicates, preserves metadata and hides pregame zeroes', () => {
  const event = game();
  const { games } = parseBoard(
    {
      events: [event, game('next', 'pre', '2026-12-08T05:00Z'), event, game('early', 'in', day + 'T20:00Z')],
    },
    day,
  );
  assert.deepEqual(
    games.map((g) => g.id),
    ['early', '1'],
  );
  const [live, scheduled] = games;
  assert.equal(scheduled.status, 'Scheduled');
  assert.equal(scheduled.detail, '20:15');
  assert.equal(scheduled.homeScore, null);
  assert.equal(scheduled.awayScore, null);
  assert.equal(scheduled.home, 'BOS');
  assert.equal(scheduled.homeRank, null);
  assert.equal(scheduled.awayRank, 3);
  assert.equal(scheduled.homeColor, '#0d2b56');
  assert.equal(scheduled.homeRecord, '5-2');
  assert.equal(scheduled.neutral, true);
  assert.equal(scheduled.broadcast, 'ABC / ESPN');
  assert.equal(scheduled.venue, 'Arena');
  assert.match(scheduled.link, /espn\.com\/game/);
  assert.equal(live.status, 'Live');
  assert.equal(live.homeScore, 0);
  assert.equal(live.awayScore, 7);
});

test('TBD times, cancellations and empty days are distinct from malformed feeds', () => {
  const tbd = game(),
    cancelled = game('2', 'post');
  tbd.timeValid = false;
  tbd.links = [{ href: 'https://www.espn.com.example.org/' }];
  cancelled.competitions[0].status.type.name = 'STATUS_CANCELED';
  const { games } = parseBoard({ events: [tbd, cancelled] }, day);
  assert.equal(games[0].detail, 'Time TBD');
  assert.equal(games[0].link, '');
  assert.equal(games[1].status, 'Canceled');
  assert.equal(games[1].homeScore, null);
  assert.deepEqual(parseBoard({ events: [] }, day).games, []);
  assert.throws(() => parseBoard({}, day));
  assert.throws(() => parseBoard({ events: [{}] }, day));
  assert.throws(() => parseTeam({ events: [] }));
  assert.throws(() => parseStandings({ children: [{}] }));
});

test('team summary keeps completed-season record separate from next schedule, including object scores', () => {
  const event = game('1', 'post');
  event.season.year = 2027;
  event.competitions[0].broadcasts = [{ media: { shortName: 'ESPN' } }];
  const t = parseTeam({
    team: { abbreviation: 'bos', recordSummary: '87-75', seasonSummary: '2026' },
    events: [event],
  });
  assert.equal(t.team, 'BOS');
  assert.equal(t.record, '87-75');
  assert.equal(t.seasonLabel, '2026');
  assert.equal(t.games[0].season, 2027);
  assert.equal(t.games[0].status, 'Final');
  assert.equal(t.games[0].homeScore, 0);
  assert.equal(t.games[0].awayScore, 7);
  assert.equal(t.games[0].broadcast, 'ESPN');
});

test('standings use group season, seed order and overall stats ahead of repeated home splits', () => {
  const row = (id, seed, record, extras = []) => ({
    team: { id, abbreviation: 'T' + id },
    stats: [{ name: 'playoffSeed', value: seed }, { name: 'overall', displayValue: record }, ...extras],
  });
  const s = parseStandings({
    season: { year: 2026 },
    children: [
      {
        name: 'Conference',
        standings: {
          season: 2027,
          seasonDisplayName: '2026-27',
          entries: [
            row('1', 2, '3-1', [
              { name: 'winPercent', value: 0.75 },
              { name: 'winPercent', value: 1 },
            ]),
            row('2', 1, '7-1-2'),
          ],
        },
      },
    ],
  });
  assert.equal(s.seasonLabel, '2026-27');
  assert.equal(s.season, 2027);
  assert.deepEqual(
    s.rows.map((r) => r.id),
    ['2', '1'],
  );
  assert.equal(s.rows[0].group, 'Conference');
  assert.equal(s.rows[0].pct, 0.8);
  assert.equal(s.rows[0].losses, 1);
  assert.equal(s.rows[1].pct, 0.75);
});

test('Today shares active requests, covers full college groups and can force all five fresh', async (t) => {
  const s = await import('../src/scorefeed.js?today');
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    requests.push({ url: new URL(url), init });
    return response({ events: [] });
  });
  let changes = 0;
  const unsubscribe = s.onScores(() => changes++);
  await Promise.all([s.loadToday(), s.loadBoard('nfl')]);
  assert.equal(requests.length, 5);
  assert.equal(s.scorefeed.boards.nfl, s.scorefeed.today.nfl);
  assert.equal(s.scorefeed.today.mlb.state, 'ok');
  assert.equal(s.scorefeed.today.mlb.sourceDated, false);
  assert.equal(s.scorefeed.today.mlb.asOf, s.scorefeed.today.mlb.refreshedAt);
  assert.ok(changes >= 5);
  unsubscribe();
  const count = changes;
  for (const { url, init } of requests) {
    assert.equal(url.origin, 'https://site.api.espn.com');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.referrerPolicy, 'no-referrer');
    assert.equal(url.searchParams.get('dates'), todayET().replaceAll('-', ''));
    assert.equal(url.searchParams.get('limit'), '1000');
    if (url.pathname.includes('college-football')) assert.equal(url.searchParams.get('groups'), '80');
    if (url.pathname.includes('mens-college-basketball')) assert.equal(url.searchParams.get('groups'), '50');
  }
  await s.loadToday();
  assert.equal(requests.length, 5);
  await s.loadToday(true);
  assert.equal(requests.length, 10);
  assert.equal(changes, count);
});

test('out-of-order responses never replace another date or the independent Today entry', async (t) => {
  const s = await import('../src/scorefeed.js?race');
  let finish;
  const slow = new Promise((resolve) => {
    finish = resolve;
  });
  const prior = shiftDate(todayET(), -1),
    next = shiftDate(todayET(), 1);
  t.mock.method(globalThis, 'fetch', (url) =>
    url.includes(prior.replaceAll('-', '')) ? slow : response({ events: [] }),
  );
  await s.loadToday();
  const pending = s.loadBoard('nfl', prior);
  assert.equal(s.scorefeed.boards.nfl.state, 'loading');
  await s.loadBoard('nfl', next);
  finish(response({ events: [] }));
  await pending;
  assert.equal(s.scorefeed.boards.nfl.date, next);
  assert.equal(s.scorefeed.today.nfl.date, todayET());
  assert.equal((await s.loadBoard('nfl', prior)).date, prior);
});

test('failures retain only the same dated result, preserve source age and recover on retry', async (t) => {
  const s = await import('../src/scorefeed.js?failure');
  let payload = () => response({ timestamp: '2000-01-01T00:00Z', events: [game()] });
  t.mock.method(globalThis, 'fetch', () => payload());
  const good = await s.loadBoard('nfl', day);
  assert.equal(good.sourceDated, true);
  assert.equal(good.stale, true);
  const age = good.asOf;
  payload = () => new Response('', { status: 503 });
  const old = await s.loadBoard('nfl', day, true);
  assert.equal(old.asOf, age);
  assert.equal(old.state, 'ok');
  assert.match(old.error, /503/);
  assert.equal(old.data.games.length, 1);
  const other = await s.loadBoard('nfl', shiftDate(day, 1));
  assert.equal(other.state, 'error');
  assert.equal(other.data, null);
  payload = () => response({ events: [] });
  const fresh = await s.loadBoard('nfl', day, true);
  assert.equal(fresh.error, '');
  assert.equal(fresh.stale, false);
  assert.equal(fresh.data.games.length, 0);
});

test('team and standings endpoints use separate paths and reject invalid input', async (t) => {
  const s = await import('../src/scorefeed.js?teams');
  const paths = [];
  t.mock.method(globalThis, 'fetch', (url) => {
    paths.push(new URL(url).pathname);
    return response(url.endsWith('/standings') ? { children: [] } : { team: { abbreviation: 'PHI' }, events: [] });
  });
  await s.loadTeam('nfl', 'phi');
  await s.loadTeam('nfl', 21);
  await s.loadStandings('nfl');
  assert.equal(s.scorefeed.teams['nfl:PHI'].data.team, 'PHI');
  assert.deepEqual(paths, [
    '/apis/site/v2/sports/football/nfl/teams/phi/schedule',
    '/apis/site/v2/sports/football/nfl/teams/21/schedule',
    '/apis/v2/sports/football/nfl/standings',
  ]);
  assert.throws(() => s.loadTeam('nfl', '../'));
  assert.throws(() => s.loadBoard('other'));
});

test('timed-out requests exit loading and report a retryable error', async (t) => {
  const s = await import('../src/scorefeed.js?timeout');
  t.mock.method(globalThis, 'setTimeout', (fn) => {
    queueMicrotask(fn);
    return 0;
  });
  t.mock.method(
    globalThis,
    'fetch',
    (_, init) => new Promise((resolve, reject) => init.signal.addEventListener('abort', reject)),
  );
  const e = await s.loadBoard('nba');
  assert.equal(e.state, 'error');
  assert.equal(e.refreshing, false);
  assert.match(e.error, /timed out/);
});

test('college Today, daily boards and team schedules require an event-specific Top 25 opponent', async (t) => {
  const s = await import('../src/scorefeed.js?top25');
  const date = s.todayET();
  const ranked = (id, home, away) => {
    const e = game(id, 'pre', date + 'T19:00Z');
    const [h, a] = e.competitions[0].competitors;
    h.curatedRank = { current: home };
    a.curatedRank = { current: away };
    // Neither a tournament seed nor an unrelated team rank qualifies the game.
    h.seed = 1;
    a.team.rank = 3;
    a.team.shortDisplayName = 'New York';
    return e;
  };
  const events = [
    ranked('home', 1, 99),
    ranked('away', undefined, '25'),
    ranked('both', 18, 9),
    ranked('unranked', 99, 99),
    ranked('missing', null, undefined),
    ranked('bad', 26, 0),
    ranked('fraction', 1.5, false),
    ranked('invalid', '1e1', '0x12'),
  ];
  t.mock.method(globalThis, 'fetch', () => response({ team: { abbreviation: 'BOS' }, events }));
  await s.loadToday();
  for (const key of ['cfb', 'cbb']) {
    for (const e of [s.scorefeed.today[key], await s.loadBoard(key, date), await s.loadTeam(key, 2)]) {
      assert.equal(e.state, 'ok');
      assert.equal(e.data.top25Only, true);
      assert.equal(e.data.unverified, 4);
      assert.deepEqual(
        e.data.games.map((g) => g.id),
        ['home', 'away', 'both'],
      );
      assert.equal(e.data.games[1].awayRank, 25);
      assert.equal(e.data.games[1].awayShort, 'New York');
      assert.ok(e.data.games.every((g) => s.includeGame(key, g)));
    }
    for (const value of [undefined, null, '1', 0, -1, 26, 99, 1.5, true])
      assert.equal(s.includeGame(key, { homeRank: value }), false);
  }
  for (const key of ['nfl', 'mlb', 'nba']) {
    assert.equal(s.scorefeed.today[key].data.games.length, events.length);
    assert.equal((await s.loadTeam(key, 2)).data.games.length, events.length);
  }
});

test('unknown college ranks remain hidden and full standings stay available', async (t) => {
  const s = await import('../src/scorefeed.js?unknown');
  const event = game();
  for (const side of event.competitions[0].competitors) delete side.curatedRank;
  t.mock.method(globalThis, 'fetch', (url) =>
    url.endsWith('standings')
      ? response({
          standings: {
            entries: [{ team: { id: '2', abbreviation: 'BOS' }, stats: [{ name: 'playoffSeed', value: 1 }] }],
          },
        })
      : response({ team: { abbreviation: 'BOS' }, events: [event] }),
  );
  const standings = await s.loadStandings('cfb');
  assert.equal(standings.data.rows.length, 1);
  assert.equal(standings.data.rows[0].rank, 1);
  for (const e of [await s.loadTeam('cfb', 2), await s.loadBoard('cfb', day)]) {
    assert.deepEqual(e.data.games, []);
    assert.equal(e.data.unverified, 1);
  }
});

import { teamForm, comparisonKey } from '../src/scorefeed.js';
test('comparison uses only same-season qualifying finals before the selected game, from either side', () => {
  const g = { id: '9', season: 2026, awayId: '1', homeId: '2', date: '2026-12-10', awayRank: 5 };
  const a = { ...g, id: '1', date: '2026-12-01', status: 'Final', awayScore: 0, homeScore: 4, home: 'B' };
  const b = { ...a, id: '2', date: '2026-12-02', homeId: '1', awayId: '3', homeScore: 12, awayScore: 2 };
  const s = teamForm('cfb', g, 'away', [
    b,
    a,
    ...[
      { season: 2025 },
      { awayRank: null },
      { status: 'Live' },
      { homeScore: null },
      { date: g.date },
      { id: g.id },
    ].map((v) => ({ ...a, ...v })),
  ]);
  assert.deepEqual(
    s.last.map((r) => r.margin),
    [-4, 10],
  );
  assert.equal(s.margin, 3);
  assert.equal(s.meeting.opponent, 'B');
  assert.equal(s.scored, 6);
  assert.equal(comparisonKey(g, 'away'), '1?season=2026');
});
