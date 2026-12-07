import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMarks, identity } from '../src/opstracking.js';
import { live, loadLive } from '../src/live.js';

const job = {
  area: 'Example area',
  name: 'Example run',
  last: 'Feb 1',
  status: 'ok',
  group: 'unverified',
  cadence: 'Weekdays',
};
function fake() {
  const data = new Map();
  return { data, getItem: (k) => data.get(k), setItem: (k, x) => data.set(k, x) };
}
test('pins and reviews persist only in their own build without copying task text', () => {
  const s = fake(),
    load = (k = 'shq.') => makeMarks(k, () => s);
  const m = load();
  m.toggle(job, 'pin');
  m.toggle(job, 'review');
  assert.deepEqual(load().status(job), { pin: true, reviewed: true, changed: false });
  assert.deepEqual(load('shq.lab.').status(job), { pin: false, reviewed: false, changed: false });
  assert.doesNotMatch([...s.data.values()].join(' '), /Example|Feb|Weekdays|unverified/);
  assert.notEqual(identity(job), identity({ ...job, area: 'Other' }));
  assert.notEqual(identity(job), identity({ key: job.name }));
  assert.equal(job.group, 'unverified');
});
test('new results and schedule changes invalidate a review while keeping the pin', () => {
  const s = fake(),
    m = makeMarks('shq.', () => s);
  m.toggle(job, 'review');
  m.toggle(job, 'pin');
  for (const delta of [
    { last: 'Feb 2' },
    { group: 'verified' },
    { cadence: 'Weekly' },
    { status: 'fail', group: 'failed' },
  ]) {
    assert.deepEqual(m.status({ ...job, ...delta }), { pin: true, reviewed: false, changed: true });
  }
  const next = { ...job, last: 'Feb 2' };
  m.toggle(next, 'review');
  assert.equal(m.status(next).reviewed, true);
  m.toggle(next, 'review');
  m.toggle(next, 'pin');
  assert.deepEqual(m.status(next), { pin: false, reviewed: false, changed: false });
});
test('stable action key follows a revised action and detects updated evidence', () => {
  const m = makeMarks('shq.', fake),
    row = { key: 'fixture', who: 'jack', title: 'Review', steps: ['Verify'], checkNote: 'Waiting' };
  m.toggle(row, 'pin');
  m.toggle(row, 'review');
  for (const delta of [
    { who: 'other' },
    { title: 'Recheck' },
    { steps: ['Retry'] },
    { checkNote: 'New check' },
    { checkedAt: '2026-03-01' },
  ])
    assert.deepEqual(m.status({ ...row, ...delta }), { pin: true, reviewed: false, changed: true });
  assert.equal(m.status({ ...row, key: 'other' }).pin, false);
});
test('blocked or malformed device storage leaves safe session controls', () => {
  const m = makeMarks('shq.', () => {
    throw new Error('disabled');
  });
  m.toggle(job, 'pin');
  assert.equal(m.status(job).pin, true);
  assert.match(m.local, /session/);
  const s = fake();
  s.setItem('shq.ops.marks.v1', '{bad');
  const fresh = makeMarks('shq.', () => s);
  assert.equal(fresh.status(job).pin, false);
  fresh.toggle(job, 'review');
  assert.equal(makeMarks('shq.', () => s).status(job).reviewed, true);
});
test('project notes keep their own date and only approved text fields, independent of ledger and queue', async (t) => {
  const records = {
    'ledger.js': 'window.HQ_LEDGER = {"asOfISO":"2026-02-01","areas":[]};',
    'checks.js': 'window.HQ_CHECKS = {"items":{"one":{"state":"open","atISO":"2026-01-31"}}};',
    'data.js':
      "window.HQ_DATA = {projectsAsOf:'January',projects:[null,{id:'example',name:'Test',summary:'Notes',next:'Review',doc:'discard',url:'discard',status:4}],needs:[{key:'one',who:'jack',title:'Action'}]};",
  };
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.credentials, 'omit');
    const body = records[url.split('/').at(-1)];
    return body ? new Response(body) : new Response('', { status: 503 });
  });
  await loadLive();
  assert.equal(live.ops.state, 'ok');
  const d = live.ops.data;
  assert.equal(d.asOf, '2026-02-01');
  assert.equal(d.projectsAsOf, 'January');
  assert.deepEqual(d.projects, [
    { id: 'example', name: 'Test', summary: 'Notes', next: 'Review', verified: '', status: '' },
  ]);
  assert.equal(d.needs[0].key, 'one');
  assert.equal(d.needs[0].checkedAt, '2026-01-31');
  delete records['data.js'];
  await loadLive();
  assert.equal(live.ops.state, 'ok');
  assert.equal(live.ops.data.projects, null);
  assert.match(live.ops.data.partial, /unavailable/);
});
