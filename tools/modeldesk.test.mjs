import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import {
  normalizeForecasts,
  normalizeTest,
  summarize,
  modelFor,
  loadForecast,
  loadResults,
  hubLink,
} from '../src/modeldata.js';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register(
  'data:text/javascript,' +
    encodeURIComponent(
      `export function resolve(id,c,next){return next(id==='three'?${JSON.stringify(three)}:id,c)}`,
    ),
  import.meta.url,
);
const { makeModelDesk } = await import('../src/modeldesk.js');
const project = 'https://oqrfdhoyyogjmiqmjhnp.supabase.co';
const fake = 'sb_publishable_' + 'x'.repeat(30);
const config = `globalThis.SPORTS_HUB_SUPABASE = Object.freeze({url: '${project}', key: '${fake}',});throw Error('Never execute this script')`;
const row = (extra = {}) => ({
  sport: 'nfl',
  event_id: '100',
  model_version: 'nfl-football-v1',
  market: 'moneyline',
  starts_at: '2020-04-08T12:00Z',
  captured_at: '2020-04-07T07:00Z',
  selection: 'Away team',
  selection_home: false,
  model_probability: 0.75,
  result: 'pending',
  ...extra,
});
function network(t, reply, script = config) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input, opt) => {
    const u = new URL(input);
    assert.equal(opt.credentials, 'omit');
    assert.equal(opt.method, 'GET');
    assert.equal(opt.redirect, 'error');
    assert.ok(!u.href.includes(fake));
    if (u.pathname.endsWith('/supabase-config.js')) {
      assert.equal(u.origin, 'https://mcdermottj639.github.io');
      return new Response(script);
    }
    assert.equal(u.origin, project);
    assert.equal(u.pathname, '/rest/v1/ai_predictions');
    assert.deepEqual(opt.headers, { apikey: fake });
    assert.ok(!u.searchParams.get('select').includes('*'));
    calls.push(u.searchParams);
    return new Response(JSON.stringify(await reply(u.searchParams)));
  });
  return calls;
}
test('restrict to the exact game, approved model, pregame timestamp and valid grade', () => {
  for (const bad of [
    { event_id: '101' },
    { sport: 'nba' },
    { model_version: 'v239' },
    { captured_at: row().starts_at },
    { result: 'void' },
  ])
    assert.throws(() => normalizeForecasts([row(bad)], 'nfl', { event: '100' }));
  assert.throws(() => normalizeForecasts([row(), row()], 'nfl', { event: '100' }));
  assert.equal(normalizeForecasts([row({ model_probability: null })], 'nfl')[0].prob, null);
  for (const sport of ['nfl', 'nba', 'mlb', 'cfb', 'cbb']) {
    const item = normalizeForecasts(
      [row({ sport, model_version: modelFor(sport), market: 'total' })],
      sport,
    )[0];
    assert.equal(item.research, ['cbb', 'cfb'].includes(sport));
    assert.ok(hubLink(sport, 'results').endsWith('#/models/' + sport + '/results'));
  }
});
test('public GETs only, pinned host, event and model, never execute the shared config', async (t) => {
  const calls = network(t, () => [row()]);
  const answer = await loadForecast('nfl', '100');
  assert.equal(answer[0].prob, 0.75);
  assert.equal(calls[0].get('event_id'), 'eq.100');
  assert.equal(calls[0].get('model_version'), 'eq.nfl-football-v1');
  assert.equal(calls[0].get('sport'), 'eq.nfl');
  await assert.rejects(loadForecast('nfl', '100&limit=999'));
  assert.equal(calls.length, 1);
});
test('reject unrecognized host or non-publishable keys before any database request', async (t) => {
  for (const script of [config.replace(project, 'https://example.org'), config.replace(fake, 'unknown')]) {
    const calls = network(t, () => [], script);
    await assert.rejects(loadForecast('nfl', '100'));
    assert.equal(calls.length, 0);
    t.mock.restoreAll();
  }
});
test('keep market failures separate, bound result samples, never grade pending games', async (t) => {
  const calls = network(t, (p) => {
    const m = p.get('market').slice(3);
    if (m === 'total') throw Error('offline');
    return [row({ market: m, result: m === 'moneyline' ? 'win' : 'push' })];
  });
  const r = await loadResults('nfl');
  assert.equal(calls.length, 3);
  for (const p of calls) {
    assert.equal(p.get('limit'), '30');
    assert.equal(p.get('result'), 'in.(win,loss,push)');
  }
  assert.equal(r.total, null);
  assert.equal(summarize(r.spread).rate, null);
  assert.equal(summarize(r.moneyline).rate, 1);
  const s = summarize([
    ...r.moneyline,
    ...r.spread,
    { result: 'loss', prob: null },
    { result: 'pending', prob: 0.9 },
  ]);
  assert.equal(s.rate, 0.5);
  assert.equal(s.n, 1);
  assert.equal(s.brier, 0.0625);
  assert.equal(s.observed, 1);
});
test('historical tests preserve the correct winner sample, season and comparison', () => {
  const test = normalizeTest('nfl', {
    split: { holdout: '2020' },
    holdout: {
      moneyline: { candidate: { n: 4, accuracy: 0.5 }, baseline: { accuracy: 0.75 } },
      margin: { candidate: { mae: 10 } },
      total: { candidate: { mae: 8 } },
    },
  });
  assert.equal(test.sample, 4);
  assert.equal(test.baseline, 0.75);
  assert.throws(() => normalizeTest('mlb', {}));
});
function harness() {
  const state = { dock: 'sports', sportsToday: true };
  let selected = { key: 'nfl', game: { id: '100', away: 'AWY', home: 'HOM' } };
  let redraws = 0;
  const desk = makeModelDesk({
    state,
    selection: () => selected,
    act: { redrawZone: () => redraws++, showPanel() {}, openLink() {} },
  });
  function draw() {
    const labels = [],
      actions = {};
    const ctx = new Proxy(
      { fillText: (s) => labels.push(s), measureText: (s) => ({ width: s.length * 14 }) },
      { get: (o, k) => o[k] ?? (() => {}) },
    );
    const region = (id, x, y, w, h, act) => {
      assert.ok(x >= 0 && y >= 72 && x + w <= 1300 && y + h <= 560);
      actions[id] = act;
    };
    desk.desk(ctx, {
      ctx,
      isHovered: () => false,
      region,
      button: (id, x, y, w, h, title, act) => region(id, x, y, w, h, act),
    });
    return { labels: labels.join(' '), actions };
  }
  return {
    state,
    desk,
    draw,
    game: selected.game,
    get redraws() {
      return redraws;
    },
    select: (g, key = 'nfl') => {
      selected = { key, game: g };
    },
  };
}
test('visible Today preview deduplicates reads, shares the desk cache and never loads outside Sports', async (t) => {
  const calls = network(t, () => [row()]);
  const h = harness();
  h.state.dock = 'ops';
  assert.equal(h.desk.preview('nfl', h.game), null);
  h.state.dock = 'sports';
  for (let n = 0; n < 5; n++) assert.equal(h.desk.preview('nfl', h.game), null);
  h.state.sportsToday = false;
  await h.desk.refresh();
  assert.equal(calls.length, 1);
  assert.equal(h.redraws, 1);
  let view = h.draw();
  assert.match(view.labels, /Ungraded/);
  view.actions['model-market-moneyline']();
  assert.match(h.draw().labels, /Win chance/);
  h.state.sportsToday = true;
  assert.equal(h.desk.preview('nfl', h.game).prob, 0.75);
});
test('a late response never replaces another event, and empty coverage remains explicit', async (t) => {
  let finish;
  const delayed = new Promise((r) => (finish = r));
  network(t, (p) => (p.get('event_id') === 'eq.100' ? delayed : []));
  const h = harness();
  h.state.sportsToday = false;
  const pending = h.desk.refresh();
  h.select({ ...h.game, id: '101' });
  await h.desk.refresh();
  finish([row()]);
  await pending;
  assert.match(h.draw().labels, /No saved forecast/);
  assert.equal(h.state.modelStatus, 'empty');
});
test('results and calibration work with no selected game, including saved grade navigation', async (t) => {
  network(t, (p) => [row({ market: p.get('market').slice(3), result: 'win' })]);
  const h = harness();
  h.state.sportsToday = false;
  h.select(null);
  h.desk.open('results');
  await h.desk.refresh();
  assert.equal(h.draw().labels.includes('100.0%'), true);
  h.draw().actions['model-record-moneyline']();
  assert.match(h.draw().labels, /Won/);
  h.desk.open('research');
  await h.desk.refresh();
  assert.match(h.draw().labels, /Brier score/);
});
test('only explicit game choices reopen Forecast, including a second tap of the same game', async (t) => {
  network(t, (p) => (p.has('event_id') ? [row({ quality: ['Provisional forecast'] })] : []));
  const h = harness();
  h.state.sportsToday = false;
  h.desk.open('results');
  await h.desk.refresh();
  h.select({ ...h.game, id: '101' });
  assert.match(h.draw().labels, /Graded forecasts/);
  h.select(h.game);
  h.state.scoreGame = '100';
  h.state.modelSelection = 1;
  await h.desk.refresh();
  assert.match(h.draw().labels, /Provisional forecast/);
  h.desk.open('results');
  h.state.modelSelection++;
  assert.match(h.draw().labels, /Provisional forecast/);
});
test('college previews and selected forecasts require at least one verified Top 25 team', async (t) => {
  const calls = network(t, (p) => [
    row({ sport: p.get('sport').slice(3), model_version: p.get('model_version').slice(3) }),
  ]);
  for (const key of ['cfb', 'cbb']) {
    const h = harness(),
      g = { ...h.game, away: 'UNRANKED', homeRank: 26 };
    const before = calls.length;
    assert.equal(h.desk.preview(key, g), null);
    h.state.sportsToday = false;
    h.select(g, key);
    await h.desk.refresh();
    assert.doesNotMatch(h.draw().labels, /UNRANKED/);
    assert.equal(calls.length, before);
    h.select({ ...g, awayRank: 25 }, key);
    await h.desk.refresh();
    assert.ok(h.draw().actions['model-market-moneyline']);
    h.select(g, key);
    assert.doesNotMatch(h.draw().labels, /UNRANKED/);
  }
});
test('college results and recent research show only full-model aggregates without game identities', async (t) => {
  const calls = network(t, (p) => [
    row({
      sport: p.get('sport').slice(3),
      model_version: p.get('model_version').slice(3),
      market: p.get('market').slice(3),
      selection: 'Never display',
      matchup: 'Never display',
      result: 'win',
    }),
  ]);
  for (const key of ['cfb', 'cbb']) {
    const h = harness();
    h.state.sportsToday = false;
    h.select(null, key);
    h.desk.open('results');
    await h.desk.refresh();
    const view = h.draw();
    assert.match(view.labels, /Full model/);
    assert.match(view.labels, /100.0%/);
    assert.doesNotMatch(view.labels, /Never display/);
    assert.ok(!Object.keys(view.actions).some((id) => id.startsWith('model-record-')));
    h.desk.open('research');
    assert.match(h.draw().labels, /Full model/);
    assert.doesNotMatch(h.draw().labels, /Never display/);
  }
  assert.equal(calls.length, 6);
  for (const p of calls) assert.doesNotMatch(p.get('select'), /selection|matchup|event_id|score/);
});
test('college basketball historical research uses the published ranked subset and fails closed if missing', () => {
  const data = {
    holdoutSeason: 2026,
    holdout: { games: 100, winnerAccuracy: 0.5 },
    top25: { games: 10, winnerAccuracy: 0.7 },
  };
  assert.equal(normalizeTest('cbb', data).sample, 10);
  assert.equal(normalizeTest('cbb', data).accuracy, 0.7);
  assert.throws(() => normalizeTest('cbb', { ...data, top25: null }));
});
