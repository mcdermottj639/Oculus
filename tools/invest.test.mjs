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
  draw('apex').tap('apex-next');
  draw('apex').tap('apex-next');
  draw('apex').tap('apex-tab-positions');
  draw('apex').tap('apex-tab-radar');
  assert.ok(draw('apex').has('radar-S10'));
  live.paper.data.qualified.splice(3);
  assert.ok(draw('apex').has('radar-S0'));
  assert.equal(draw('apex').has('apex-prev'), false);
});
