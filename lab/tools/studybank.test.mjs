import assert from 'node:assert/strict';
import test from 'node:test';
import { parseBank, restorePractice, roundFor, source } from '../src/studybank.js';
import { restoreStudy, serializeStudy, makeStudy } from '../src/study.js';

const card = { m: 'FP513', lo: 'LO 2.1', t: 'Example', f: 'Prompt', b: '<b>Answer</b>' };
const q = {
  m: 'FP513',
  lo: 'LO 2.1',
  t: 'Example',
  q: 'Choose the second letter',
  o: ['A', 'B', 'C', 'D'],
  a: 1,
  e: 'B follows A.',
};
const page = (cards = [card], quiz = [q]) => `const MODMETA={
 FP513:{2:"Sample module"}
};
const CARDS=${JSON.stringify(cards)};
const MCQ=${JSON.stringify(quiz)};
globalThis.badStudyScript=true;`;
test('public data stays inert, keyed by content, with module labels, explanations and complete case context', () => {
  const raw =
    page([card], [q, { ...q, m: 'FP512', t: 'Insurance in the Plan', q: 'case example' }, { ...q, a: 8 }]) +
    `
const MC_HEAD = 'Background ';
const MADISON_FACTS = [
 ['case example','First ' + 'fact.']
];`;
  const b = parseBank(raw),
    [a, c, d] = b.byId.values();
  assert.equal(globalThis.badStudyScript, undefined);
  assert.equal(b.omitted, 1);
  assert.equal(a.answer, 'Answer');
  assert.equal(c.answer, q.e);
  assert.equal(b.groups.FP513.names.get(c.module), 'Sample module');
  assert.match(d.prompt, /Background First fact/);
  assert.equal(parseBank(page()).byId.get(c.id).correct, 1);
  assert.throws(() => parseBank(raw.replace('const MCQ=', 'const OTHER=')));
  assert.equal(parseBank(page([], [q, { ...q, t: 'Insurance in the Plan' }])).omitted, 1);
});
test('rounds prioritize new items, filter misses, and reject mixed or invalid saved rounds', () => {
  const rows = Array.from({ length: 15 }, (_, i) => ({ id: 'FP513-quiz-' + i }));
  const p = restorePractice();
  p.grades[rows[0].id] = 0;
  p.grades[rows[1].id] = 1;
  assert.equal(roundFor(rows, p).ids.length, 10);
  assert.ok(roundFor(rows, p).ids.every((id) => !(id in p.grades)));
  assert.deepEqual(roundFor(rows, p, true).ids, [rows[0].id]);
  for (const ids of [[rows[0].id, 'FP513-cards-a'], [rows[0].id, rows[0].id], ['bad']])
    assert.equal(restorePractice({ round: { ids, picks: [] } }).round, null);
});
function room(saved) {
  const state = restoreStudy(saved),
    regions = new Map(),
    text = [];
  const ctx = {
    beginPath() {},
    roundRect() {},
    fill() {},
    stroke() {},
    fillText(s) {
      text.push(s);
    },
    measureText(s) {
      return { width: s.length * 19 };
    },
  };
  const panel = {
    ctx,
    isHovered: () => false,
    region(id, x, y, w, h, f) {
      assert.ok(x >= 0 && y >= 72 && w >= 120 && h >= 76 && x + w <= 1100 && y + h <= 1028);
      regions.set(id, f);
    },
  };
  const draw = () => {
    regions.clear();
    text.length = 0;
    view.deck(ctx, panel);
  };
  const view = makeStudy({ state, act: { redrawZone: draw } });
  draw();
  return {
    text,
    regions,
    save: () => JSON.parse(JSON.stringify(serializeStudy(state))),
    tap(id) {
      assert.ok(regions.has(id), id);
      return regions.get(id)();
    },
  };
}
test('course quiz, scored retry, resume, and cards preserve separate quick progress and local-only grades', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, source);
    assert.equal(opts.credentials, 'omit');
    return new Response(page());
  });
  const a = room();
  a.tap('flip');
  a.tap('got');
  await a.tap('study-courses');
  a.tap('course-FP513');
  a.tap('choose-module');
  a.tap('module-2');
  a.tap('practice-quiz');
  a.tap('choice-0');
  assert.ok(a.text.includes(q.e));
  const saved = a.save();
  assert.ok(!JSON.stringify(saved).includes(q.q));
  const b = room(saved);
  await b.tap('study-courses');
  b.tap('resume-practice');
  b.tap('quiz-next');
  assert.ok(b.text.includes('0 / 1 correct'));
  b.tap('retry-round');
  b.tap('choice-1');
  b.tap('quiz-next');
  assert.ok(b.text.includes('1 / 1 correct'));
  b.tap('finish-round');
  b.tap('practice-cards');
  b.tap('course-reveal');
  b.tap('course-again');
  b.tap('finish-round');
  b.tap('retry-cards');
  b.tap('course-reveal');
  b.tap('course-got');
  b.tap('quick-cards');
  assert.equal(b.save().pos, 1);
  assert.deepEqual(Object.values(b.save().practice.grades), [1, 1]);
});
test('offline and missing questions preserve quick cards, allow retry and avoid grading a changed question', async (t) => {
  let online = false;
  t.mock.method(globalThis, 'fetch', async () =>
    online ? new Response(page()) : new Response('', { status: 503 }),
  );
  const a = room({ practice: { round: { ids: ['FP513-quiz-old'], picks: [] } } });
  await a.tap('study-courses');
  assert.ok(a.text.includes('Courses unavailable'));
  online = true;
  await a.tap('course-retry');
  assert.equal(a.save().practice.round, null);
  a.tap('quick-cards');
  a.tap('flip');
  assert.ok(a.regions.has('got'));
});
test('long case prompts can be paged in both directions and explained after answering', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(page([], [{ ...q, stem: 'case '.repeat(145) }])));
  const a = room();
  await a.tap('study-courses');
  a.tap('course-FP513');
  a.tap('practice-quiz');
  a.tap('read-next');
  a.tap('read-prev');
  while (a.regions.has('read-next')) a.tap('read-next');
  a.tap('choice-1');
  assert.ok(a.text.includes(q.e));
});
