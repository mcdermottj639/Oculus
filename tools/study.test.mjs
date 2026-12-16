// Drive the same hit regions used by a controller, hand or desktop pointer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from '../src/content.js';
import { makeStudy, restoreStudy, serializeStudy } from '../src/study.js';

function room(saved) {
  const state = restoreStudy(saved),
    actions = new Map(),
    labels = [],
    opened = [];
  const ctx = {
    beginPath() {},
    roundRect() {},
    fill() {},
    arc() {},
    stroke() {},
    measureText: (s) => ({ width: s.length * 30 }),
    fillText: (s) => labels.push(s),
  };
  const panel = {
    ctx,
    isHovered: () => false,
    region(id, x, y, w, h, action) {
      assert.ok(x >= 0 && y >= 72 && x + w <= 1100 && y + h <= 1028);
      assert.ok(h >= 76 && w >= 120, 'Keep large ray targets');
      actions.set(id, action);
    },
  };
  function redrawZone() {
    actions.clear();
    labels.length = 0;
    views.deck(ctx, panel);
    views.session(ctx, panel);
  }
  const views = makeStudy({ state, act: { redrawZone, openApp: (id) => opened.push(id) } });
  redrawZone();
  return {
    ...state,
    labels,
    opened,
    has: (id) => actions.has(id),
    save: () => JSON.parse(JSON.stringify(serializeStudy(state))),
    click(...ids) {
      for (const id of ids) {
        assert.ok(actions.has(id), 'Expected active region ' + id);
        actions.get(id)();
      }
    },
  };
}

test('legacy order, learned prefix, answer and running deadline survive migration', () => {
  const order = CARDS.map((_, i) => i).reverse();
  const { study, timer } = restoreStudy(
    {
      order,
      pos: 3,
      flipped: true,
      timer: { left: 100, running: true, endAt: 91000 },
    },
    1000,
  );
  assert.deepEqual(study.order, order);
  assert.deepEqual([...study.got], order.slice(0, 3));
  assert.equal(study.flipped, true);
  assert.deepEqual(timer, { total: 1500, running: true, left: 90, endAt: 91000 });
});

test('bad or obsolete state cannot create phantom misses or duplicate cards', () => {
  for (const saved of [null, { order: [5, 5], pos: 1 }, { order: [900], pos: -1 }, { order: [], pos: 4 }]) {
    const { study } = restoreStudy(saved);
    assert.equal(study.order.length, CARDS.length);
    assert.equal(study.got.size, 0);
  }
  const { study } = restoreStudy({ order: [1, 0], pos: 1, missed: [1, 0, 0, 'x', -1] });
  assert.deepEqual([...study.missed], [0]);
  assert.equal(new Set(study.order).size, CARDS.length);
  assert.deepEqual([...study.got], [1]);
});

test('missed review, undo across a reload, and return to the full queue', () => {
  const a = room();
  assert.ok(!a.has('got') && !a.has('again'));
  a.click('flip', 'again');
  assert.deepEqual(a.study.order.slice(0, 4), [1, 2, 3, 0]);
  a.click('reveal', 'again', 'missed-only');
  assert.equal(a.study.review, true);
  assert.deepEqual([...a.study.missed], [0, 1]);
  a.click('flip', 'got');
  const b = room(a.save());
  assert.deepEqual([...b.study.got], [0]);
  assert.deepEqual([...b.study.missed], [1]);
  b.click('undo-grade');
  assert.equal(b.study.flipped, true);
  assert.equal(b.study.review, true);
  assert.deepEqual([...b.study.missed], [0, 1]);
  assert.equal(b.has('undo-grade'), false);
  b.click('again', 'flip', 'got');
  assert.deepEqual([...b.study.got], [1]);
  b.click('flip', 'got');
  assert.ok(b.labels.includes('No missed cards'));
  b.click('resume-deck');
  assert.equal(b.study.order[b.study.pos], 2);
  assert.equal(b.study.got.size, 2);
  assert.equal(new Set(b.study.order).size, CARDS.length);
});

test('empty review, full completion, undo final grade, fresh round and app launch', () => {
  const r = room();
  r.click('missed-only');
  assert.ok(!r.has('flip') && !r.has('got'));
  r.click('all-cards');
  for (const _ of CARDS) r.click('flip', 'got');
  assert.ok(r.labels.includes('Deck complete'));
  r.click('undo-grade');
  assert.equal(r.study.got.size, CARDS.length - 1);
  r.click('got', 'restart', 'open-cfp');
  assert.equal(r.study.pos, 0);
  assert.equal(r.study.got.size, 0);
  assert.equal(r.has('undo-grade'), false);
  assert.deepEqual(r.opened, ['cfp']);
});

test('timers use deadlines, pause without drift, survive sleep and restart at the chosen duration', (t) => {
  let now = 100000;
  t.mock.method(Date, 'now', () => now);
  const a = room();
  a.click('timer-10', 'timer');
  assert.equal(a.timer.endAt, 700000);
  assert.equal(a.has('timer-45'), false);
  now += 40500;
  a.click('timer');
  assert.equal(a.timer.left, 559.5);
  now += 300000;
  const b = room(a.save());
  assert.equal(b.timer.left, 559.5);
  b.click('timer-10', 'timer');
  assert.equal(b.timer.endAt, now + 559500);
  now += 900000;
  const c = room(b.save());
  assert.deepEqual(c.timer, { total: 600, left: 0, running: false, endAt: 0 });
  assert.ok(c.labels.includes('Finished'));
  c.click('timer', 'timer-reset');
  assert.deepEqual(c.timer, { total: 600, left: 600, running: false, endAt: 0 });
  c.click('timer-45');
  assert.equal(c.timer.left, 2700);
});

test('timer shortcuts review the quick deck without restarting a running timer', () => {
  const view = room();
  assert.equal(view.has('timer-missed'), false);
  view.click('timer-10', 'timer', 'flip', 'again');
  const deadline = view.timer.endAt;
  view.click('timer-missed');
  assert.equal(view.study.review, true);
  view.click('flip', 'got');
  assert.equal(view.has('timer-missed'), false);
  view.click('timer-all');
  assert.equal(view.study.review, false);
  assert.equal(view.timer.endAt, deadline);
  assert.equal(view.timer.running, true);
});
