import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assessmentLength, assessmentQuestionSettings, assessmentResults } from '../src/assessment.js';
import { modules } from '../src/content.js';
import { scoreAnswer } from '../src/scoring.js';
import { makeQuestion } from '../src/training.js';

test('assessment takes two different objective topics per module, then four writing tasks', () => {
  const objective = modules.map(([, , module]) => module);
  const attempts = [];
  const settings = [];
  while (attempts.length < assessmentLength) {
    const current = assessmentQuestionSettings(attempts);
    const question = makeQuestion(current, [], undefined, () => 0.1);
    // Alternate first-round accuracy to exercise both difficulty branches.
    const input = current.format === 'written' ? '先列出判断和依据。'
      : attempts.length < 6 && attempts.length % 2 === 1 ? String(
        question.rule === 'choice.1' ? (question.value + 1) % 4 : question.value + 1)
      : String(question.value);
    const scored = scoreAnswer({ ...question, module: current.module }, input, 6);
    assert.ok(scored);
    settings.push(current);
    attempts.push(scored);
  }
  assert.equal(assessmentLength, 16);
  assert.deepEqual(settings.slice(0, 6).map(item => item.module), objective);
  assert.deepEqual(settings.slice(6, 12).map(item => item.module), objective);
  assert.deepEqual(settings.slice(12).map(item => item.module), ['abstraction', 'reasoning', 'decision', 'articulation']);
  assert.ok(settings.slice(0, 6).every(item => item.mode === 'normal'));
  assert.deepEqual(settings.slice(6, 12).map(item => item.mode),
    ['intensive', 'normal', 'intensive', 'normal', 'intensive', 'normal']);
  assert.deepEqual(settings.slice(12).map(item => item.mode), ['intensive', 'normal', 'intensive', 'normal']);
  for (let index = 0; index < 6; index++) assert.notEqual(attempts[index].type, attempts[index + 6].type);
  assert.equal(assessmentQuestionSettings(attempts), null);
  const result = assessmentResults(attempts);
  assert.equal(result.completed, true);
  assert.equal(result.score, 7.5);
  assert.equal(result.dimensions.filter(item => item.written).length, 4);
  assert.equal(result.strength.name, '工作记忆');
  assert.equal(result.practice.missedTopic, '符号搜索');
});

test('partial assessment reports do not score unattempted modules or text', () => {
  const result = assessmentResults([
    { module: 'memory', type: 'add', difficulty: 2, correct: false },
    { module: 'articulation', rule: 'written.1', input: '我的回答' },
  ]);
  assert.equal(result.completed, false);
  assert.equal(result.score, 0);
  assert.equal(result.strength, undefined);
  assert.equal(result.practice.name, '工作记忆');
  assert.equal(result.dimensions.find(item => item.module === 'articulation').score, null);
  assert.equal(assessmentResults([]).score, null);
});
