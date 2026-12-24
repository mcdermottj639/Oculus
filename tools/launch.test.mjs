import test from 'node:test';
import assert from 'node:assert/strict';
import { findHeadset, launcherStatus } from '../src/launch.js';

const later = (ms, value) => new Promise((done) => setTimeout(done, ms, value));
async function heard(xr, wait = 20) {
  const told = [];
  const asked = findHeadset(xr, (answer) => told.push(answer), wait);
  return { told, asked };
}

test('a browser without WebXR is answered at once', async () => {
  for (const xr of [undefined, {}]) {
    const { told } = await heard(xr);
    assert.deepEqual(told, [{ ar: false, vr: false }]);
    assert.equal(launcherStatus(told[0]).title, 'No headset found');
  }
});
test('a refusal counts as no headset', async () => {
  const { told, asked } = await heard({ isSessionSupported: async () => Promise.reject(Error('blocked')) });
  await asked;
  assert.deepEqual(told, [{ ar: false, vr: false }]);
});
test('a browser that never answers is not waited for', async () => {
  const { told } = await heard({ isSessionSupported: () => new Promise(() => {}) });
  await later(40);
  assert.deepEqual(told, [{ slow: true }]);
  const says = launcherStatus(told[0]);
  assert.equal(says.found, false);
  assert.match(says.title + says.note, /No headset found.*preview/);
});
test('a late yes still opens the headset view', async () => {
  const { told, asked } = await heard({ isSessionSupported: (mode) => later(40, mode === 'immersive-vr') });
  await asked;
  assert.deepEqual(told[0], { slow: true });
  assert.equal(launcherStatus(told.at(-1)).title, 'Headset ready.');
});
test('one yes is enough, and the other mode keeps its own answer', async () => {
  const { told, asked } = await heard({ isSessionSupported: async (mode) => mode === 'immersive-vr' });
  await asked;
  assert.deepEqual(told.at(-1), { ar: false, vr: true });
  assert.equal(launcherStatus(told.at(-1)).found, true);
});
test('a headset that cannot draw 3D is told so, and is not called ready', () => {
  const says = launcherStatus({ ar: false, vr: true }, false);
  assert.equal(says.found, false);
  assert.match(says.title, /3D did not start/);
});
