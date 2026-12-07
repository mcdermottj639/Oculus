import test from 'node:test';
import assert from 'node:assert/strict';
import { todaysGames, sportsTicker, gameTime, trackedTeam } from '../src/slate.js';
const day = '2026-12-07';
const event = (away, home, status = 'Scheduled') => ({ away, home, status, id: away, date: day + 'T23:00:00Z' });
const feed = (...games) => ({ state: 'ok', date: day, data: { games }, refreshedAt: day + 'T18:01:00Z' });
test('Today keeps off days, outage, stale results and yesterday distinct', () => {
  const d = {
    nba: feed(),
    cfb: { state: 'error' },
    mlb: { ...feed(event('BOS', 'NY')), date: '2026-12-06' },
    nfl: { ...feed(event('A', 'B')), stale: true },
  };
  const s = todaysGames(d, day);
  assert.equal(s.available, 2);
  assert.equal(s.rows.length, 1);
  assert.equal(s.checked, '13:01');
  assert.equal(s.groups.find((g) => g.key === 'nba').status, '0 games');
  assert.equal(s.groups.find((g) => g.key === 'cfb').status, 'Unavailable');
  assert.match(sportsTicker(d, day).text, /Stale/);
  assert.doesNotMatch(sportsTicker(d, day).text, /BOS/);
});
test('live and followed games surface first, including real zero scores and Eastern midnight', () => {
  const g = { ...event('X', 'Y', 'Live'), awayScore: 0, homeScore: 3 };
  const d = { nfl: feed(event('A', 'B'), event('PHI', 'C')), nba: feed(g) };
  assert.deepEqual(
    todaysGames(d, day).rows.map((x) => x.g.away),
    ['X', 'PHI', 'A'],
  );
  assert.match(sportsTicker(d, day).text, /X 0 +Y 3/);
  assert.equal(gameTime({ ...g, status: 'Scheduled', date: '2026-12-08T01:15:00Z' }), '20:15');
  assert.equal(trackedTeam('mlb', event('A', 'BOS')), true);
  assert.equal(trackedTeam('nba', event('A', 'BOS')), false);
});
test('the wall opens with a mix of leagues without losing a game or hiding live scores', () => {
  const at = (away, hour) => ({ ...event(away, 'H'), awayRank: 8, date: day + 'T' + hour + ':00:00Z' });
  const d = { cbb: feed(at('A', 18), at('B', 19), at('C', 20)), nba: feed(at('D', 21)), nfl: feed(at('E', 22)) };
  assert.deepEqual(
    todaysGames(d, day).rows.map((r) => r.g.away),
    ['A', 'D', 'E', 'B', 'C'],
  );
  d.cbb.data.games[1].status = d.cbb.data.games[2].status = 'Live';
  assert.deepEqual(
    todaysGames(d, day)
      .rows.slice(0, 2)
      .map((r) => r.g.away),
    ['B', 'C'],
  );
});
test('both college feeds require a Top 25 participant, including ticker and counts', () => {
  for (const key of ['cfb', 'cbb']) {
    const entries = {
      [key]: feed(
        event('HIDE', 'OUT'),
        { ...event('ALSOHIDE', 'OUT'), awayRank: 26 },
        { ...event('A', 'B'), homeRank: 25 },
        { ...event('C', 'D'), awayRank: 1 },
      ),
      nba: feed(event('NY', 'BOS')),
    };
    const s = todaysGames(entries, day);
    assert.equal(s.groups.find((g) => g.key === key).status, '2 games');
    assert.equal(s.rows.length, 3);
    const ticker = sportsTicker(entries, day).text;
    assert.match(ticker, /#25 B/);
    assert.match(ticker, /#1 C/);
    assert.doesNotMatch(ticker, /HIDE/);
  }
});
