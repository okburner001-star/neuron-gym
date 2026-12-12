import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyPlan, dailyLengths, activeTime, snapshot } from '../src/session.js';
import { modules } from '../src/content.js';

const ids = modules.map(([, , id]) => id);
const day = new Date(2026, 11, 12);
test('daily plans rotate by local day and cover all six modules before extra questions', () => {
  for (const size of dailyLengths) {
    const plan = dailyPlan(size, [], day);
    assert.equal(plan.length, size);
    for (let i = 0; i < size; i += 6) assert.deepEqual(new Set(plan.slice(i, i + 6)), new Set(ids));
    assert.deepEqual(plan, dailyPlan(size, [], day));
  }
  assert.notDeepEqual(dailyPlan(6, [], day), dailyPlan(6, [], new Date(2026, 11, 13)));
});

test('extra daily slots use the recent ten objective answers per module across modes', () => {
  const attempts = ids.flatMap(module => Array.from({ length: 10 }, () => ({
    module, correct: !['precision', 'decision'].includes(module),
  })));
  const reports = [{ format: 'mixed', attempts: [...attempts, { module: 'memory', rule: 'written.1' }] },
    { attempts: Array(50).fill({ correct: false }) }];
  const plan = dailyPlan(18, reports, day);
  assert.deepEqual(new Set(plan.slice(0, 6)), new Set(ids));
  for (const weak of ['precision', 'decision']) assert.equal(plan.filter(id => id === weak).length, 5);
  for (const other of ids.filter(id => !['precision', 'decision'].includes(id))) assert.equal(plan.filter(id => id === other).length, 2);
});

test('pausing and restoring preserves partial answers, feedback, and preview deadlines in active time', () => {
  const live = { id: 'a', activeSince: 100, elapsedMs: 300, shown: 1300,
    input: '04', previewing: true, attempts: [], evaluated: null, advanceAfter: 0 };
  const draft = snapshot(live, 500, 987654);
  assert.equal(draft.elapsedMs, 700);
  assert.equal(draft.shown - activeTime(draft, 90000), 600);
  assert.equal(draft.input, '04');
  const resumed = { ...draft, activeSince: 90000 };
  assert.equal(activeTime(resumed, 90600), resumed.shown);
  const answer = { correct: true };
  const feedback = snapshot({ ...resumed, evaluated: answer, attempts: [answer], advanceAfter: 1700 }, 90700);
  assert.equal(feedback.advanceAfter - activeTime(feedback, 200000), 300);
  assert.deepEqual(feedback.attempts, [feedback.evaluated]);
});
