import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE, say } from '../src/samplemode.js';
import { answer } from '../src/sample.js';

const espn = 'https://site.api.espn.com/apis/site/v2/sports/';
const boards = ['football/nfl', 'football/college-football', 'basketball/nba', 'basketball/mens-college-basketball', 'baseball/mlb'];
const board = async (path) => (await (await answer(espn + path + '/scoreboard')).json()).events;

test('samples are off unless the address or a packaged copy asks for them', () => {
  assert.equal(SAMPLE, false);
  assert.equal(say('Live', 'Sample'), 'Live');
});
test('sample scores vary, and every state of a game is there', async () => {
  const finals = new Set(),
    states = new Set();
  for (const path of boards) {
    const events = await board(path);
    assert(events.length >= 3, path);
    for (const e of events) {
      const game = e.competitions[0],
        state = (e.status || game.status).type.state;
      states.add(state);
      if (state !== 'pre') finals.add(game.competitors.map((c) => c.score).join('-'));
    }
  }
  assert.deepEqual([...states].sort(), ['in', 'post', 'pre']);
  assert(finals.size >= 8, [...finals].join(' '));
  const points = [...finals].flatMap((s) => s.split('-').map(Number));
  assert(Math.max(...points) - Math.min(...points) > 40, 'football, baseball and basketball do not share one range');
});
test('the same day gives the same games', async () => {
  const twice = await Promise.all([board(boards[0]), board(boards[0])]);
  assert.deepEqual(twice[0], twice[1]);
});
test('sample data never calls itself live', async () => {
  for (const path of boards) assert.doesNotMatch(JSON.stringify(await board(path)), /\blive\b/i, path);
});
