import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applications, operations } from '../src/content.js';
import { clock, makeQuestion, summarize } from '../src/training.js';

test('arithmetic questions contain three supported operations and the intended operand sizes', () => {
  for (const mode of ['normal', 'intensive']) {
    for (const [type, [, sign]] of Object.entries(operations)) {
      for (const random of [() => 0, () => 0.51, () => 0.999]) {
        const { expression, value } = makeQuestion({ types: [type], mode }, [], undefined, random);
        assert.equal(expression.split(sign).length - 1, 3);
        assert.match(expression, /^[\d ()+−×÷]+$/);
        // Only evaluate the checked, generated arithmetic string in this test.
        const js = expression.replaceAll('−', '-').replaceAll('×', '*').replaceAll('÷', '/');
        assert.equal(value, Function('return ' + js)());
        assert.ok(Number.isInteger(value) && Math.abs(value) <= 99999999);
        const operands = expression.match(/\d+/g);
        assert.equal(operands[0].length, mode === 'normal' ? 2 : 3);
        if (type === 'multiply') assert.equal(operands[1].length, 2);
        else assert.ok(operands.every(digits => digits.length === operands[0].length));
      }
    }
  }
});

test('both difficulty tiers generate integer application questions with explanations', () => {
  for (const type of Object.keys(applications)) {
    for (const mode of ['normal', 'intensive']) {
      const samples = [0, 0.25, 0.5, 0.75, 0.999].map(sample =>
        makeQuestion({ types: [type], mode }, [], undefined, () => sample));
      for (const question of samples) {
        assert.equal(question.type, type);
        assert.equal(question.difficulty, mode === 'normal' ? 2 : 3);
        assert.ok(Number.isInteger(question.value));
        assert.ok(question.explanation);
        if (type === 'equation') assert.match(question.expression, /x.*=/);
        else assert.ok(question.unit);
      }
    }
  }
});

test('random draws from both tiers, and intensive prioritizes missed selected topics', () => {
  const settings = { types: ['angle', 'area'], mode: 'random' };
  assert.equal(makeQuestion(settings, [], undefined, () => 0).difficulty, 2);
  assert.equal(makeQuestion(settings, [], undefined, () => 0.999).difficulty, 3);
  const history = [{ attempts: [
    { type: 'angle', correct: false }, { type: 'angle', correct: false }, { type: 'physics', correct: false },
  ] }];
  assert.equal(makeQuestion({ ...settings, mode: 'intensive' }, history, undefined, () => 0.55).type, 'angle');
});

test('report calculations handle empty and mixed sessions', () => {
  assert.deepEqual(summarize([]), { total: 0, correct: 0, accuracy: null });
  assert.deepEqual(summarize([{ correct: true }, { correct: false }, { correct: false }]),
    { total: 3, correct: 1, accuracy: 33 });
  assert.equal(clock(65), '1:05');
});
