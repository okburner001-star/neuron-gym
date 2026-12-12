import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bank, bankVersion } from '../src/bank.js';
import { moduleTypes, settingsFor } from '../src/content.js';
import { answerInput, answerLabel, moduleScores, scoreAnswer, selfAssessmentScore } from '../src/scoring.js';
import { homeProjects, homeQuestionSettings, makeQuestion } from '../src/training.js';

test('every configured topic generates a reproducible question in both difficulty tiers', () => {
  for (const [module, topics] of Object.entries(moduleTypes)) {
    assert.deepEqual(settingsFor(module).types, Object.keys(topics));
    for (const type of Object.keys(topics)) {
      for (const mode of ['normal', 'intensive']) {
        for (const draw of [0, 0.26, 0.97]) {
          const settings = { module, mode, types: [type] };
          const question = makeQuestion(settings, [], undefined, () => draw);
          assert.deepEqual(question, makeQuestion(settings, [], undefined, () => draw));
          assert.equal(question.type, type);
          assert.equal(question.difficulty, mode === 'normal' ? 2 : 3);
          assert.ok(question.expression && question.id && question.contentVersion && question.rule);
          assert.equal(scoreAnswer(question, String(question.value), 1.5).correct, true);
          if (module === 'memory') continue;
          assert.equal(new Set(question.options).size, 4);
          const wrong = String((question.value + 1) % 4);
          assert.equal(scoreAnswer(question, wrong, 1.5).correct, false);
          assert.ok(answerLabel(question, Number(wrong)));
          assert.equal(answerInput(question, '4'), null);
        }
      }
    }
  }
  assert.equal(makeQuestion({ module: 'decision', mode: 'normal', types: ['add'] }), null);
});

test('fixed banks have unique IDs, valid alternatives and a distinct next question at each tier', () => {
  const ids = new Set();
  for (const [module, topics] of Object.entries(moduleTypes)) {
    for (const type of Object.keys(topics)) {
      if (!bank[type]) continue;
      for (const [id, , , answer, distractors] of bank[type]) {
        assert.ok(!ids.has(id));
        ids.add(id);
        assert.equal(new Set([answer, ...distractors]).size, 4);
      }
      for (const mode of ['normal', 'intensive']) {
        const settings = { module, mode, types: [type] };
        const first = makeQuestion(settings, [], undefined, () => 0);
        const next = makeQuestion(settings, [], first.expression, () => 0);
        assert.notEqual(first.id, next.id);
        assert.equal(next.contentVersion, bankVersion);
        const entry = bank[type].find(row => row[0] === next.id);
        assert.equal(answerLabel(next, next.value), entry[3]);
      }
    }
  }
  assert.equal(ids.size, 20);
});

test('generated symbol counts and reverse recall preserve their exact answer', () => {
  const symbol = makeQuestion({ module: 'precision', types: ['symbol'], mode: 'intensive' }, [], undefined, () => 0.4);
  const target = symbol.expression.match(/「(.+)」/)[1];
  const actualCount = symbol.expression.split('\n')[1].split(target).length - 1;
  assert.equal(answerLabel(symbol, symbol.value), String(actualCount));

  const recall = makeQuestion({ types: ['reverse'], mode: 'normal' }, [], undefined, () => 0);
  assert.equal(recall.previewMs, 4000);
  assert.equal(recall.value, '0000');
  assert.equal(scoreAnswer(recall, '0000', 2.5).input, '0000');
  assert.equal(scoreAnswer(recall, '0', 2.5), null);
  assert.equal(scoreAnswer(recall, '1000', 2.5).correct, false);
});

test('scoring snapshots keep version, displayed answer, and timing for later review', () => {
  const question = makeQuestion({ types: ['subtract'], mode: 'normal' }, [], undefined, () => 0);
  assert.equal(question.value, -20);
  assert.equal(scoreAnswer(question, '-020', 0.75).correct, true);
  assert.equal(scoreAnswer(question, '- 20', 0.75), null);
  assert.deepEqual(scoreAnswer(question, '9', 0.75), {
    ...question, input: 9, correct: false, seconds: 0.75,
  });
  assert.equal(scoreAnswer({ ...question, rule: 'integer.99' }, '-20', 0.75), null);
});

test('personal scores combine legacy and recent objective answers without scoring writing', () => {
  const scores = moduleScores([
    { attempts: [{ type: 'add', correct: true }, { type: 'add', correct: false }] },
    { module: 'precision', attempts: [{ type: 'check', correct: true }] },
    { module: 'reasoning', format: 'written', attempts: [
      { module: 'reasoning', rule: 'written.1' },
      { module: 'decision', rule: 'written.1' },
    ] },
  ]);
  assert.equal(scores.memory.accuracy, 50);
  assert.deepEqual(scores.memory.topics, [['add', { total: 2, correct: 1, accuracy: 50 }]]);
  assert.equal(scores.precision.accuracy, 100);
  assert.equal(scores.reasoning.accuracy, null);
  assert.equal(scores.reasoning.written, 1);
  assert.equal(scores.decision.written, 1);
  assert.equal(scores.articulation.accuracy, null);
});

test('the ten-point assessment counts only complete self-ratings and retains both score sources', () => {
  const written = { rule: 'written.1', module: 'decision', checklist: ['优先级', '预算', '止损'] };
  assert.equal(selfAssessmentScore(written, [2, 1, 0]), 5);
  assert.equal(selfAssessmentScore(written, [0, 0, 0]), 0);
  assert.equal(selfAssessmentScore(written, [2, 1]), null);
  assert.equal(selfAssessmentScore(written, [2, null, 1]), null);
  assert.equal(selfAssessmentScore(written, [2, 3, 1]), null);

  const scores = moduleScores([
    { module: 'decision', attempts: [{ type: 'budget', correct: true }, { type: 'budget', correct: false }] },
    { module: 'decision', attempts: [
      { ...written, selfAssessment: [2, 2, 1] }, { ...written, selfAssessment: [2] },
    ] },
  ]);
  assert.equal(scores.decision.objectiveScore, 5);
  assert.equal(scores.decision.selfScore, 8.3);
  assert.equal(scores.decision.selfCount, 1);
  assert.equal(scores.decision.score, 6.1);
  assert.equal(scores.memory.score, null);
});

test('home training rotates only the selected objective and written entries', () => {
  assert.equal(new Set(homeProjects.map(project => project.id)).size, 10);
  assert.equal(homeQuestionSettings([], 0), null);
  const chosen = ['precision', 'reasoning', 'text-reasoning'];
  const settings = [0, 1, 2, 3].map(index => homeQuestionSettings(chosen, index));
  assert.deepEqual(settings.map(item => [item.module, item.format]), [
    ['precision', 'objective'], ['reasoning', 'objective'], ['reasoning', 'written'], ['precision', 'objective'],
  ]);
  assert.equal(makeQuestion(settings[2], [], undefined, () => 0).rule, 'written.1');
  assert.equal(makeQuestion(settings[1], [], undefined, () => 0).rule, 'choice.1');
});
