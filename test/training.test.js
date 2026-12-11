import { test } from 'node:test';
import assert from 'node:assert/strict';
import { operations } from '../src/content.js';
import { clock, makeQuestion, summarize } from '../src/training.js';

test('each selected operation generates solvable questions across difficulty levels', () => {
  const formulas = {
    add: (a, b) => a + b,
    subtract: (a, b) => a - b,
    multiply: (a, b) => a * b,
    divide: (a, b) => a / b,
  };
  for (const type of Object.keys(operations)) {
    for (const level of [0.05, 0.5, 0.95]) {
      const question = makeQuestion({ types: [type], mode: 'random' }, [], undefined, () => level);
      const [a, sign, b] = question.expression.split(' ');
      assert.equal(question.type, type);
      assert.equal(sign, operations[type][1]);
      assert.equal(question.value, formulas[type](Number(a), Number(b)));
      assert.ok(Number.isInteger(question.value));
      assert.equal(question.difficulty, Math.floor(level * 3) + 1);
    }
  }
});

test('normal and intensive difficulty account for recent answers', () => {
  const recent = [{ attempts: Array.from({ length: 5 }, () => ({ type: 'add', correct: false })) }];
  assert.equal(makeQuestion({ types: ['add'], mode: 'normal' }, recent).difficulty, 1);
  assert.equal(makeQuestion({ types: ['add'], mode: 'intensive' }, recent).difficulty, 2);
});

test('report calculations handle empty and mixed sessions', () => {
  assert.deepEqual(summarize([]), { total: 0, correct: 0, accuracy: null });
  assert.deepEqual(summarize([{ correct: true }, { correct: false }, { correct: false }]),
    { total: 3, correct: 1, accuracy: 33 });
  assert.equal(clock(65), '1:05');
});
