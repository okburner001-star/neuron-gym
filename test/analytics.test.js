import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTraining } from '../src/analytics.js';

test('daily trends use local dates, independent module scores, and saved report indices', () => {
  const today = new Date(2026, 11, 12, 12);
  const record = (date, attempts) => ({ date: +date, attempts });
  const history = [
    record(today, [{ type: 'add', correct: false }, { module: 'precision', correct: true }]),
    record(new Date(2026, 11, 6), [{ type: 'add', correct: true }, { rule: 'written.1' }]),
    record(new Date(2026, 11, 5, 23, 59), [{ type: 'add', correct: false }]),
  ];
  const week = analyzeTraining(history, 'memory', 7, today);
  assert.deepEqual([week.activeDays, week.sessions, week.answers], [2, 2, 3]);
  assert.deepEqual([week.buckets[0].answers, week.buckets[0].scored, week.buckets[0].correct], [2, 1, 1]);
  assert.equal(week.buckets[1].scored, 0);
  assert.deepEqual(week.mistakes, [{ type: 'add', total: 2, wrong: 1, reportIndex: 0 }]);
  assert.equal(analyzeTraining(history, 'memory', 30, today).mistakes[0].wrong, 2);
  assert.equal(analyzeTraining(history, 'precision', 7, today).answers, 1);
});
