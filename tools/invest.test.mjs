// Synthetic data only. Resolve the same local Three module as the browser import map.
import { register } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from '../src/live.js';

const three = new URL('../vendor/three.module.js', import.meta.url).href;
register(
  'data:text/javascript,' +
    encodeURIComponent(`
  export function resolve(id, context, next) {
    return next(id === 'three' ? ${JSON.stringify(three)} : id, context);
  }
`),
  import.meta.url,
);
const { makeInvestViews } = await import('../src/invest.js');

function setup() {
  const asOf = '2020-03-10';
  const plan = {
    ticker: 'AAA',
    spot: 125,
    entryLo: 90,
    entryHi: 110,
    stop: 85,
    target: 150,
    weightPct: 12,
    returns: { asOf, m3: 7, m6: 10, spy3: 5, spy6: 8 },
  };
  live.agentic = { state: 'ok', data: { asOf, names: [plan] } };
  live.paper = { state: 'ok', data: { asOf, history: new Map(), positions: [], qualified: [] } };
  const state = { focus: 'hero' };
  const act = {
    redrawZone() {},
    focusPanel(id) {
      state.focus = id;
    },
    showPanel(id) {
      if (state.focus) state.focus = id;
    },
  };
  const { views } = makeInvestViews({ state, act });
  function draw(id) {
    const labels = [],
      actions = new Map();
    const ctx = new Proxy(
      {
        fillText: (s) => labels.push(s),
        measureText: (s) => ({ width: s.length * 17 }),
        createLinearGradient: () => ({ addColorStop() {} }),
      },
      { get: (o, k) => o[k] ?? (() => {}) },
    );
    const [W, H] = { hero: [2200, 740], desk: [1300, 560] }[id] || [1000, 1100];
    const p = {
      ctx,
      W,
      H,
      isHovered: () => false,
      region(key, x, y, w, h, fn) {
        assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= W && y + h <= H, 'in bounds: ' + key);
        assert.equal(actions.has(key), false, 'unique action ' + key);
        actions.set(key, fn);
      },
    };
    views[id](ctx, p);
    return {
      text: labels.join('\n'),
      has: (key) => actions.has(key),
      tap(key) {
        assert.ok(actions.has(key), 'available action ' + id + '/' + key);
        actions.get(key)();
      },
    };
  }
  return { state, draw };
}

test('focused chart opens inspection and returns to the same wall; room stays open', () => {
  const { state, draw } = setup();
  assert.match(draw('hero').text, /Stale/);
  draw('hero').tap('return-6');
  assert.equal(state.focus, 'desk');
  assert.match(draw('desk').text, /6 months through/);
  draw('desk').tap('back-wall');
  assert.equal(state.focus, 'hero');
  assert.equal(state.read, 'return-6');
  state.focus = null;
  draw('hero').tap('return-3');
  assert.equal(state.focus, null);
  assert.match(draw('desk').text, /3 months through/);
});

test('distance inspection keeps the chart midpoint basis, separate from price-tag distance', () => {
  const { draw } = setup();
  draw('hero').tap('view-plan');
  draw('hero').tap('distance-target');
  assert.match(draw('desk').text, /\+50\.0% from entry midpoint at \$100\.00/);
  draw('desk').tap('back-wall');
  draw('hero').tap('tag-target');
  assert.match(draw('desk').text, /\+20\.0% from \$125\.00/);
});

test('daily inspection survives navigation and asks before substituting a missing close', () => {
  const { draw, state } = setup();
  const bars = [1, 2, 3].map((i) => ({ date: '2020-03-0' + i, close: 100 + i }));
  live.paper.data.history.set('AAA', bars);
  draw('hero').tap('view-daily');
  draw('hero').tap('bar-0');
  draw('desk').tap('day-next');
  assert.equal(state.day, bars[1].date);
  live.paper.data.history.set('AAA', [bars[0], bars[2]]);
  assert.match(draw('desk').text, /no longer in this view/);
  draw('desk').tap('reset-date');
  assert.match(draw('desk').text, /\$103\.00/);
});

test('missing selection stays pinned until an explicit replacement, with recovery from Focus', () => {
  const { draw, state } = setup();
  draw('hero');
  live.agentic.data.names = [{ ticker: 'BBB' }];
  assert.match(draw('hero').text, /Selection missing/);
  assert.equal(state.sel.id, 'AAA');
  state.tab.agentic = 'private';
  draw('hero').tap('choose-agentic');
  assert.equal(state.focus, 'agentic');
  draw('agentic').tap('alloc-BBB');
  assert.equal(state.sel.id, 'BBB');
  live.agentic = { state: 'error' };
  assert.ok(draw('desk').has('retry'));
  draw('desk').tap('choose-apex');
  assert.equal(state.focus, 'apex');
});

test('list pages survive tab changes and clamp when a refreshed list shrinks', () => {
  const { draw } = setup();
  live.paper.data.qualified = Array.from({ length: 11 }, (_, i) => ({ sym: 'S' + i }));
  draw('apex').tap('apex-tab-radar');
  // The compact research panel shows two rows per page, so S10 is alone on the sixth page.
  for (let i = 0; i < 5; i++) draw('apex').tap('apex-next');
  draw('apex').tap('apex-tab-positions');
  draw('apex').tap('apex-tab-radar');
  assert.ok(draw('apex').has('radar-S10'));
  live.paper.data.qualified.splice(2);
  assert.ok(draw('apex').has('radar-S0'));
  assert.equal(draw('apex').has('apex-prev'), false);
});

test('allocation wall drills into a sector and returns to the stock with linked desk', () => {
  const { draw, state } = setup();
  const names = live.agentic.data.names;
  names[0].sector = 'Services';
  names.push({ ...names[0], ticker: 'BBB', weightPct: 8 });
  draw('agentic').tap('open-allocation');
  assert.match(draw('hero').text, /20.0%/);
  draw('hero').tap('sector-0');
  assert.ok(draw('hero').has('member-BBB'));
  assert.match(draw('desk').text, /Services/);
  draw('hero').tap('sector-back');
  draw('hero').tap('sector-0');
  draw('desk').tap('largest-BBB');
  assert.equal(state.sel.id, 'BBB');
  assert.match(draw('hero').text, /BBB/);
  assert.match(draw('desk').text, /BBB/);
  draw('hero').tap('open-allocation');
  draw('hero').tap('back-stock');
  assert.equal(state.sel.id, 'BBB');
});
test('paper wall uses matched five-session grades and opens the precise batch', () => {
  const { draw, state } = setup();
  live.paper.data.positions = [
    { sym: 'AAA', cohort: '2025-04-01', mark: { horizon: 5, ret: 4, spyRet: 2, alpha: 2 } },
    { sym: 'AAA', cohort: '2025-04-08', mark: { horizon: 5, ret: -2, spyRet: 1, alpha: -3 } },
    { sym: 'CCC', cohort: '2025-04-08', mark: null },
  ];
  draw('apex').tap('open-paper-results');
  const view = draw('hero');
  assert.match(view.text, /1 \/ 2/);
  assert.match(view.text, /−0.5 pts/);
  assert.ok(!view.has('grade-2'));
  view.tap('grade-1');
  assert.deepEqual(state.sel, { kind: 'pos', id: 'AAA', cohort: '2025-04-08' });
});
test('no inferred cash, grades or private balances for missing or partial sources', async () => {
  const { allocation, paperGrades } = await import('../src/investsummary.js');
  const a = allocation([
    { ticker: 'A', weightPct: 4 },
    { ticker: 'B', weightPct: 0 },
    { ticker: 'C', weightPct: null },
    { ticker: 'A', weightPct: 5 },
  ]);
  assert.equal(a.total, 4);
  assert.equal(a.invalid, 2);
  assert.equal(a.sectors.length, 1);
  assert.equal(a.sectors[0].sector, 'Unclassified');
  assert.equal(paperGrades([{ mark: { horizon: 5, ret: 2, spyRet: null, alpha: 2 } }]).edge, null);
  const { draw } = setup();
  draw('apex').tap('open-paper-results');
  assert.match(draw('hero').text, /No matched grades/);
  assert.ok(draw('desk').has('account-performance'));
  draw('agentic').tap('agentic-tab-private');
  assert.ok(draw('agentic').has('account-performance'));
});

test('Agentic factor map sorts observed scores, preserves zero, and reopens the selected page', () => {
  const { draw, state } = setup();
  const names = live.agentic.data.names;
  names[0].factors = { quality: { score: 0, asOf: null } };
  for (let i = 1; i <= 5; i++) names.push({
    ticker: 'Z' + i, weightPct: i,
    factors: { quality: { score: i, asOf: '2020-01-01' } },
  });
  names.push({ ticker: 'NO', weightPct: 1 });
  draw('agentic').tap('open-allocation');
  draw('hero').tap('open-factors');
  assert.match(draw('hero').text, /No single date/);
  assert.match(draw('hero').text, /0\.0\nNo single date/);
  draw('hero').tap('sort-quality');
  assert.ok(!draw('hero').has('factor-AAA'));
  draw('hero').tap('factors-next');
  const page = draw('hero');
  assert.ok(page.text.indexOf('AAA ›') < page.text.indexOf('NO ›'));
  page.tap('factor-AAA');
  assert.deepEqual(state.sel, { kind: 'agentic', id: 'AAA' });
  draw('hero').tap('open-allocation');
  assert.equal(state.investWall, 'factors');
  assert.ok(draw('hero').has('factors-prev'));
  names.splice(1);
  assert.ok(!draw('hero').has('factors-prev'));
  assert.ok(draw('hero').has('factor-AAA'));
});
