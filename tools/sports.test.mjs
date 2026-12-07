import { test } from 'node:test';
import assert from 'node:assert/strict';
import { footballArchive, formBefore, scoreStatus } from '../src/football.js';

function game(id, week, awayScore, homeScore, patch = {}) {
  return {
    id,
    season: 2026,
    week,
    date: '2026-10-' + String(week).padStart(2, '0'),
    away: 'A',
    home: 'B',
    awayScore,
    homeScore,
    ...patch,
  };
}
test('all weeks stay browsable while the headline uses only reported scores', () => {
  const a = footballArchive({
    currentSeason: 2026,
    games: [
      game('future', 3, null, null),
      game('tie', 2, 0, 0),
      game('past', 1, 10, 17),
      game('older', 4, 7, 10, { season: 2025 }),
    ],
  });
  assert.deepEqual(
    a.weeks.map((w) => w.week),
    [4, 1, 2, 3],
  );
  assert.equal(a.week, 2);
  assert.deepEqual(
    a.games.map((g) => g.id),
    ['tie'],
  );
  assert.equal(a.games[0].status, 'Score');
  assert.equal(a.weeks.at(-1).games[0].status, 'Scheduled');
  assert.equal(a.weeks.at(-1).games[0].homeScore, null);
  assert.deepEqual(footballArchive({ currentSeason: 2026, games: [] }).weeks, []);
});
test('game status requires explicit evidence, missing offense metrics stay absent', () => {
  assert.equal(scoreStatus(game('a', 1, 24, 20, { status: { type: { completed: true } } })), 'Final');
  assert.equal(scoreStatus(game('a', 1, 24, 20, { status: 'in_progress' })), 'Live');
  assert.equal(scoreStatus(game('a', 1, 24, 20, { status: 'postponed' })), 'Postponed');
  const a = footballArchive({
    currentSeason: 2026,
    games: [game('one', 1, 13, 10, { sides: { A: { passEPA: 0, rushEPA: -2.3, passN: 12 } } })],
  });
  assert.equal(a.games[0].sides.A.passEPA, 0);
  assert.equal(a.games[0].sides.A.rushEPA, -2.3);
  assert.equal(a.games[0].sides.B.passEPA, null);
});
test('prior form includes ties, respects home direction, and excludes future or ongoing games', () => {
  const a = footballArchive({
    currentSeason: 2026,
    games: [
      game('old', 1, 40, 0, { season: 2025 }),
      game('a', 1, 13, 10),
      game('b', 2, 0, 0),
      game('c', 3, 31, 20, { home: 'A', away: 'C' }),
      game('live', 4, 14, 7, { status: 'Live' }),
      game('selected', 5, 20, 19),
      game('future', 6, 28, 17),
    ],
  });
  const f = formBefore(a.weeks, a.weeks.at(-2).games[0], 'A');
  assert.equal(f.record, '1–1–1');
  assert.deepEqual(
    f.recent.map((r) => r.margin),
    [3, 0, -11],
  );
  assert.equal(f.recent.at(-1).opponent, 'C');
});
test('chart shows the last five while record covers the whole prior season to date', () => {
  const games = Array.from({ length: 9 }, (_, i) => game(String(i), i + 1, 21, 7));
  const a = footballArchive({ currentSeason: 2026, games });
  const f = formBefore(a.weeks, a.games[0], 'B');
  assert.equal(f.record, '0–8');
  assert.deepEqual(
    f.recent.map((r) => r.week),
    [4, 5, 6, 7, 8],
  );
});
