import test from 'node:test';
import assert from 'node:assert/strict';
import { FOCUS_DISTANCE, focusTransition, pairs, previewFrame, readingPose, sidePairs } from '../src/framing.js';
test('each room pairs exactly two distinct reading surfaces in front of the wearer', () => {
  assert.deepEqual(Object.keys(pairs).sort(), ['invest', 'ops', 'sports', 'study']);
  for (const pair of Object.values(pairs)) {
    assert.equal(Object.keys(pair).length, 2);
    for (const pose of Object.values(pair)) {
      assert.ok(pose.every(Number.isFinite));
      assert.ok(pose[2] < -1 && pose[3] > 0);
    }
  }
});
test('stacked walls leave a physical gap and the investment desk clears the marble top', () => {
  for (const [room, a, b, ra, rb] of [
    ['invest', 'hero', 'desk', 740 / 2200, 560 / 1300],
    ['sports', 'board', 'sportsdesk', 907 / 1600, 560 / 1300],
  ]) {
    const [, y, , w] = pairs[room][a],
      [, lower, , width] = pairs[room][b];
    assert.ok(y - (w * ra) / 2 > lower + (width * rb) / 2);
    if (room === 'invest') assert.ok(1.2 + lower - (width * rb) / 2 > 0.77);
  }
});
test('phone preview widens to fit, focus and pair return to the reading position', () => {
  for (const room of Object.keys(pairs)) {
    const wide = previewFrame(room, 1.8),
      phone = previewFrame(room, 0.48);
    assert.ok(phone.fov > wide.fov && phone.fov < 150);
    for (const frame of [previewFrame(room, 1.8, true), previewFrame(room, 0.48, false, 'panel', 1.25)])
      assert.deepEqual(frame.position, [0, 1.2, 0]);
  }
});
test('even the largest focused screen clears the worktop without shifting passthrough', () => {
  for (const [id, aspect] of [
    ['agentic', 1.1],
    ['health', 907 / 1600],
    ['deck', 1028 / 1100],
  ]) {
    const { width, rise } = readingPose(id, aspect, 1.25);
    assert.ok(1.2 + rise - (width * aspect) / 2 > 0.8);
    assert.equal(readingPose(id, aspect, 1.25, true).rise, 0.04);
  }
});
test('reading views keep a comfortable distance and their earlier angular size', () => {
  assert.equal(FOCUS_DISTANCE, 1.8);
  // Width over distance matches the 1.82 m and 1.14 m screens at the earlier 1.22 m.
  assert.ok(Math.abs(readingPose('hero', 0.34, 1).width / FOCUS_DISTANCE - 1.82 / 1.22) < 1e-9);
  assert.ok(Math.abs(readingPose('apex', 1.1, 1).width / FOCUS_DISTANCE - 1.14 / 1.22) < 1e-9);
  const before = {
    invest: { hero: [1.45, 1.84], desk: [1.45, 1.58] },
    sports: { board: [1.51, 1.61], sportsdesk: [1.51, 1.57] },
    ops: { needs: [Math.hypot(0.84, 1.36), 0.96], health: [Math.hypot(0.515, 1.52), 1.61] },
    study: { deck: [Math.hypot(0.535, 1.32), 1.12], session: [Math.hypot(0.595, 1.32), 0.98] },
  };
  for (const [room, pair] of Object.entries(pairs))
    for (const [id, [x, , z, width]] of Object.entries(pair)) {
      const distance = Math.hypot(x, z),
        [was, wide] = before[room][id];
      assert.ok(distance >= 1.8 && distance <= 1.9, `${id} sits ${distance.toFixed(2)} m away`);
      // Never smaller on the eye than before, and at most 2% larger.
      const ratio = width / distance / (wide / was);
      assert.ok(ratio >= 1 && ratio < 1.02, `${id} angular size ratio ${ratio.toFixed(3)}`);
    }
});

test('side monitors are a separate reading preset and stay clear of the worktop', () => {
  const names = { invest: ['apex', 'agentic'], ops: ['needs', 'today'], sports: ['league', 'game'] };
  assert.deepEqual(Object.keys(sidePairs).sort(), Object.keys(names).sort());
  for (const [room, pair] of Object.entries(sidePairs)) {
    assert.deepEqual(Object.keys(pair), names[room]);
    const [left, right] = Object.values(pair);
    assert.ok(left[0] < 0 && right[0] > 0);
    for (const [x, y, z, w, yaw] of [left, right]) {
      const d = Math.hypot(x, z);
      assert.ok(d >= 1.8 && d <= 1.9);
      assert.ok(Math.abs(x) - Math.cos(yaw) * w / 2 >= 0.05, 'screen stays on its own side');
      assert.ok(x * yaw < 0, 'tilted toward the eye');
      assert.ok(1.2 + y - (room === 'ops' ? 850 / 900 : 1.1) * w / 2 >= 0.8);
    }
  }
});

test('temporary focus returns to the exact reading preset even after another panel or zoom', () => {
  for (const [room, pair] of [...Object.entries(pairs), ...Object.entries(sidePairs)]) {
    const initial = { dock: room, paired: true, sideView: pair === sidePairs[room], focus: null, focusOrigin: null };
    const [first, second] = Object.keys(pair);
    const open = { ...initial, ...focusTransition(initial, first) };
    assert.equal(open.paired, false);
    assert.equal(open.focus, first);
    assert.deepEqual(focusTransition(open, first), focusTransition(initial, first), 'refocus is idempotent');
    const next = { ...open, ...focusTransition(open, second) };
    assert.deepEqual({ ...next, ...focusTransition(next, second, true) }, initial);
    assert.deepEqual({ ...open, ...focusTransition(open, first, true) }, initial);
  }
});

test('Room overrides the saved pair and an old room cannot leak its focus origin', () => {
  const room = { focus: null, paired: false, sideView: false, focusOrigin: null };
  const compare = { dock: 'invest', ...room, paired: true, sideView: true };
  const open = { ...compare, ...focusTransition(compare, 'hero') };
  assert.deepEqual(focusTransition(open, null), room);
  assert.deepEqual(focusTransition({ ...open, dock: 'study' }, 'hero', true), room);
  const plain = { ...room, dock: 'invest', focus: 'hero' };
  assert.deepEqual(focusTransition(plain, 'hero', true), room);
});

test('temporary reading stops preserve each saved step and one labeled return', async () => {
  const { readingSizes } = await import('../src/framing.js');
  for (const home of [80, 85, 90, 95, 100, 105, 110, 115, 120, 125]) {
    const choices = readingSizes(home / 100);
    assert.deepEqual(choices.filter(c=>c.label.includes('saved')).map(c=>c.percent),[home]);
    assert.deepEqual(choices.map(c=>c.percent),[...new Set([80,100,110,125,home])].sort((a,b)=>a-b));
  }
});
