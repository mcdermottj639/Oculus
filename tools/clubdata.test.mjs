import { test } from 'node:test';
import assert from 'node:assert/strict';
import { standings, archive, savedMatchup, savedPicks } from '../src/clubdata.js';

const sample = {
  y: 2026,
  d: '2026-10-02',
  t: [
    { n: 'First', w: 2, l: 1, pf: 222, pa: 250, s: [0, 110, 112, 999], m: 'ignored' },
    { n: 'Second', w: 2, l: 1, pf: 260, s: [130, null, 130] },
    { n: 'Third', w: 1, l: 0, ti: 2, pf: 250 },
  ],
};

test('public standings count ties at half a win, order on points, preserve zero and skip future weeks', () => {
  const s = standings(sample);
  assert.equal(s.played, 3);
  assert.deepEqual(
    s.teams.map((t) => t.name),
    ['Second', 'Third', 'First'],
  );
  assert.equal(s.teams[0].pa, null);
  assert.deepEqual(s.teams[0].scores, [130, null, 130]);
  assert.deepEqual(s.teams[2].scores, [0, 110, 112]);
  assert(!JSON.stringify(s).includes('ignored'));
});
test('a broken or undated season cannot produce a table', () => {
  for (const invalid of [
    { ...sample, d: '2026-02-30' },
    { ...sample, t: [] },
    { ...sample, t: [{ ...sample.t[0], w: -1 }] },
    { ...sample, t: [{ ...sample.t[0], pf: null }] },
  ])
    assert.throws(() => standings(invalid));
});
test('extract only regular season values from the history source without running it', () => {
  const text = `const LEAGUE_HISTORY = [
  { yr: 2024, games: 2, rows: [
    { t: "One", w: 1, l: 1, pf: 80.5, pa: 77, tx: 12, seed: 2 },
  ] },
  { yr: 2025, games: 3, rows: [
    { t: "Two", w: 3, l: 0, pf: 120, pa: 101.9 },
  ] }
];
throw Error("Never execute this file");`;
  const rows = archive(text);
  assert.deepEqual(
    rows.map((r) => r.year),
    [2025, 2024],
  );
  assert.equal(rows[1].teams[0].pf, 80.5);
  assert.throws(() => archive(text.replace('w: 3', 'w: 4')));
  assert.throws(() => archive(text.replace('pf: 120', 'pf: getScore()')));
  assert.throws(() => archive('<html></html>'));
});
test('a device matchup exposes just the two scores and snapshot time and rejects stale or mismatched data', () => {
  const now = Date.parse('2026-10-01T15:00Z');
  const snapshot = {
    coreSyncedAt: now,
    team: 'Blue',
    opponent: { opponent: 'Gold' },
    roster: ['ignored'],
    matchup: {
      me: { team: 'Blue', score: '0' },
      opponent: { team: 'Gold', score: 23.8 },
    },
  };
  assert.deepEqual(savedMatchup(snapshot, now), { at: now, mine: 0, other: 23.8 });
  for (const invalid of [
    null,
    { ...snapshot, team: 'Other' },
    { ...snapshot, opponent: { opponent: 'Other' } },
    { ...snapshot, coreSyncedAt: now + 86400000 },
    { ...snapshot, coreSyncedAt: now - 31 * 86400000 },
    { ...snapshot, matchup: { ...snapshot.matchup, me: { team: 'Blue', score: '' } } },
  ]) {
    assert.equal(savedMatchup(invalid, now), null);
  }
});
test('picks show the chosen side and its line, no grade, and newest week first', () => {
  const picks = {
    1: { m: 'PHI @ NYG', side: 'away', sp: 4.5, note: 'ignored' },
    2: { m: 'GB @ KC', side: 'home', sp: '0' },
    3: { m: 'bad', side: 'away' },
    4: { side: 'none' },
  };
  const weeks = savedPicks({
    2025: { weeks: { 17: { picks } } },
    2026: { weeks: { 1: { picks }, 12: { picks, keys: [1] }, 19: { picks } } },
  });
  assert.deepEqual(
    weeks.map((w) => [w.season, w.week]),
    [
      [2026, 12],
      [2026, 1],
      [2025, 17],
    ],
  );
  assert.deepEqual(
    weeks[0].matchups.map((m) => [m.side, m.spread, m.key]),
    [
      ['PHI', -4.5, true],
      ['KC', 0, false],
      ['Team unavailable', null, false],
    ],
  );
  assert(!JSON.stringify(weeks).includes('ignored'));
  assert.deepEqual(savedPicks(null), []);
});

import { savedLeague, fantasyWeek } from '../src/clubdata.js';
test('consented fantasy copy separates opposing score and players, drops bench and identifiers, dates carried standings', () => {
  const now = Date.parse('2026-12-07T19:00:00Z');
  const d = {
    coreSyncedAt: now,
    team: 'Blue',
    opponent: {
      opponent: 'Gold',
      roster: [{ name: 'Example', status: 'active', pos: 'QB', points: 0, id: 'ignored' }],
    },
    rosterFull: [{ name: 'ignored', slot: 'BE' }],
    matchup: { me: { team: 'Blue', score: 12 }, opponent: { team: 'Gold', score: 8 } },
    carried: { season: now - 86400000 },
    season: {
      teams: [
        { team: 'Blue', wins: 1, losses: 2, pointsFor: 310 },
        { team: 'Gold', wins: 2, losses: 1, pointsFor: 300 },
      ],
    },
  };
  const s = savedLeague(d, now);
  assert.equal(s.other, 8);
  assert.equal(s.own.length, 0);
  assert.equal(s.opponentStarters[0].points, 0);
  assert.equal(s.opponentStarters[0].name, 'Example');
  assert.equal(s.opponentStarters[0].projection, null);
  assert.equal(s.league.rows[0].name, 'Gold');
  assert.equal(s.league.at, d.carried.season);
  assert.ok(s.league.carried);
  assert.ok(!JSON.stringify(s).includes('ignored'));
  d.matchup.__stale = true;
  assert.equal(savedLeague(d, now), null);
});
test('fantasy week changes Tuesday at four Eastern in winter and summer', () => {
  for (const cutoff of ['2026-12-08T09:00:00Z', '2026-09-08T08:00:00Z']) {
    const t = Date.parse(cutoff);
    assert.notEqual(fantasyWeek(t - 1), fantasyWeek(t));
    assert.equal(fantasyWeek(t), cutoff.slice(0, 10));
  }
});
