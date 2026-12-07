import test from 'node:test';
import assert from 'node:assert/strict';
import { pairs, previewFrame, readingPose } from '../src/framing.js';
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
