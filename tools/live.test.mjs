// node --test tools/live.test.mjs. All fixtures are synthetic and stay off the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { live, loadLive, isStale, stamp, historyFor, parseAssignment, researchFor } from '../src/live.js';

test('read the hand-maintained object literally and reject executable feed text', () => {
  const fixture = String.raw`/* intro */ window.HQ_DATA = {
    // keep the double slash in URLs
    needs: [{title:'A "name" and Sue\'s link', url:'https://example.test/a', arr:[1,2,null,true,],},],
  };`;
  assert.deepEqual(parseAssignment(fixture, 'HQ_DATA').needs[0], {
    title: 'A "name" and Sue\'s link',
    url: 'https://example.test/a',
    arr: [1, 2, null, true],
  });
  for (const body of ['{};globalThis.x=1', '{key: alert(1)}', '{x: 1+2}', '{}; window.foo={}']) {
    assert.throws(() => parseAssignment('window.HQ_DATA = ' + body, 'HQ_DATA'));
  }
  assert.throws(() => parseAssignment('window.HQ_DATA = {}', 'HQ_LEDGER'));
  assert.throws(() => parseAssignment("window.HQ_LEDGER = {a:'x'}", 'HQ_LEDGER'));
});

test('published values, cohort boundaries, verification counts, status and failure recovery', async (t) => {
  const original = global.fetch;
  t.after(() => {
    global.fetch = original;
  });
  const cohort = '2026-12-01',
    asOf = '2026-12-04T07:56:00-05:00';
  const files = {
    'apex-paper-v29.json': {
      asOf,
      status: 'ok',
      ranked: { qualified: [{ sym: 'AAA', last: 21 }] },
      cohorts: [{ asOf: cohort, picks: [{ status: 'entered', sym: 'AAA' }] }],
      marks: [20, 5].map((horizon) => ({
        asOf: cohort,
        sym: 'AAA',
        horizon,
        ret: horizon,
        spyRet: 0,
        alpha: horizon,
      })),
      paths: {
        [cohort]: {
          AAA: [[cohort, 11, 10, 12]],
          SPY: [
            [cohort, 15, 14, 15],
            ['2026-02-31', 1, 1, 1],
          ],
        },
        '2026-12-02': {
          SPY: [
            [cohort, 15, 14, 16],
            ['2026-12-02', 16, 15, 17],
            ['2026-12-03', 1, 1, null],
          ],
        },
      },
    },
    'agentic-target.json': {
      asOf,
      unused: 'discard',
      names: [
        { ticker: 'ABC', entry: '$15–$18 (spot 20)', weightPct: 3, unused: 'discard' },
        { ticker: 'DEF', entry: 'prior plan 12-16', weightPct: 2, spot: 41 },
      ],
    },
    'ledger.js':
      'window.HQ_LEDGER = ' +
      JSON.stringify({
        asOfISO: asOf,
        partial: true,
        paused: ['Paused test'],
        blockers: [{ text: 'Old note' }, { text: 'Old note revised' }],
        areas: [
          {
            name: 'Tests',
            tasks: [
              { s: 'ok', v: 'yes', c: 'Weekdays' },
              { s: 'ok', v: 'no' },
              { s: 'norec', v: 'yes' },
              { s: 'fail', v: 'no' },
            ],
          },
        ],
      }),
    'checks.js': 'window.HQ_CHECKS = {"items":{"old":{"state":"closed"}}};',
    'data.js': "window.HQ_DATA = {resolvedBlockers:['Old note'], howto:[{match:'note revised',steps:['Check the update']}], needs:[{key:'old',who:'jack'},{who:'jack'}]};",
    'nfl-football-live.json': {
      generatedAt: asOf,
      currentSeason: 2026,
      games: [
        { season: 2026, week: 10, homeScore: 0, awayScore: 7 },
        { season: 2026, week: 10, homeScore: 14, awayScore: 0, status: 'final' },
        { season: 2026, week: 11, homeScore: 0, awayScore: null },
      ],
    },
  };
  global.fetch = async (url, opts) => {
    assert.equal(opts.credentials, 'omit');
    const data = files[url.split('/').at(-1)];
    return data
      ? new Response(typeof data === 'string' ? data : JSON.stringify(data))
      : new Response('', { status: 503 });
  };
  const pending = loadLive();
  assert.equal(loadLive(), pending, 'manual refresh shares in-flight work');
  await pending;
  assert.equal(live.ops.data.partialLedger, true);
  assert.equal(live.ops.data.partial, 'Partial ledger');
  assert.deepEqual(live.ops.data.blocked.map((x) => x.title), ['Old note revised']);
  assert.deepEqual(live.ops.data.blocked[0].steps, ['Check the update']);
  assert.equal(live.paper.data.positions[0].mark.ret, 5);
  assert.equal(live.paper.data.positions[0].last, 21);
  assert.equal(historyFor('AAA')[0].close, 12);
  assert.deepEqual(
    historyFor('SPY').map((b) => b.close),
    [16, 17],
  );
  assert.deepEqual(historyFor('ABC'), []);
  const [a, b] = live.agentic.data.names;
  assert.deepEqual([a.entryLo, a.entryHi, a.spot, b.entryLo, b.spot], [15, 18, 20, null, 41]);
  assert.ok(!JSON.stringify(live.agentic).includes('discard'));
  const counts = live.ops.data.areas[0];
  assert.deepEqual([counts.ok, counts.verified, counts.norec, counts.fail], [2, 1, 1, 1]);
  assert.equal(live.ops.data.needs.length, 1);
  assert.deepEqual(live.ops.data.pausedNames, ['Paused test']);
  assert.equal(counts.tasks[0].cadence, 'Weekdays');
  assert.deepEqual(
    live.nfl.data.games.map((g) => g.status),
    ['Score', 'Final'],
  );
  assert.equal(isStale('paper', Date.parse('2026-12-07T09:30:00-05:00')), false);
  assert.equal(isStale('paper', Date.parse('2026-12-07T10:00:00-05:00')), true);
  assert.equal(stamp(null), 'Undated');
  delete files['apex-paper-v29.json'];
  files['data.js'] = 'window.HQ_DATA = alert(1)';
  files['nfl-football-live.json'].games = [];
  await loadLive();
  assert.equal(live.paper.state, 'error');
  assert.deepEqual(historyFor('SPY'), []);
  assert.match(live.ops.data.partial, /unavailable/);
  assert.equal(live.nfl.data.week, null);
  assert.deepEqual(live.nfl.data.games, []);
});

test('dated 3m and 6m claims are literal observations with same-day benchmark matching', () => {
  const asOf = '2026-11-30';
  const factor = (ticker, claim) => ({
    ticker,
    score: 7,
    status: 'observed',
    note: 'Measured',
    evidence: [{ asOf, claim }],
  });
  const evidence = {
    ABC: {
      momentum: factor('ABC', '3m −4.2%, 6m +8.1%'),
      quality: factor('ABC', 'Example'),
      growth: { ...factor('ABC', 'Example'), status: 'missing' },
    },
    SPY: { momentum: factor('SPY', '3m -2%, 6m +1.8%') },
  };
  const read = () => researchFor(evidence, 'ABC');
  const row = evidence.ABC.momentum.evidence[0];
  assert.deepEqual(read().returns, { asOf, m3: -4.2, m6: 8.1, spy3: -2, spy6: 1.8 });
  assert.deepEqual(read().factors.quality, { score: 7, note: 'Measured', asOf });
  assert.equal(read().factors.growth, null);
  assert.equal(researchFor(evidence, 'SPY').returns.spy3, null);
  evidence.SPY.momentum.evidence[0].asOf = '2026-11-29';
  assert.equal(read().returns.spy3, null);
  row.claim = '3m -4.2%, 6m +8.1% vs SPY -3.1%/+1.2%';
  assert.equal(read().returns.spy3, -3.1);
  evidence.SPY.momentum.evidence[0].asOf = asOf;
  assert.equal(read().returns.spy3, null); // conflicting same-day benchmark
  evidence.ABC.momentum.evidence.push({ asOf, claim: '3m -1%, 6m +2%' });
  assert.equal(read().returns, null);
  evidence.ABC.momentum.evidence.pop();
  for (const claim of ['3m -2%', 'expected 3m -2%, 6m 3%', '3m -108%, 6m +1%', '3m 2%, 6m 3% vs SPY +1%']) {
    row.claim = claim;
    assert.equal(read().returns, null);
  }
  row.claim = '3m 1%, 6m 2%';
  row.asOf = 'invalid';
  assert.equal(read().returns, null);
  row.asOf = asOf;
  evidence.ABC.momentum.status = 'missing';
  assert.equal(read().returns, null);
});
