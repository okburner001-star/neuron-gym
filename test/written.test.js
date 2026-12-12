import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreAnswer, summarize, writtenLimit } from '../src/scoring.js';
import { makeQuestion } from '../src/training.js';
import { writtenBank, writtenContext, writtenModuleAt, writtenReference, writtenVersion } from '../src/written.js';

test('written bank spans four skill modules, six required subjects, and 48 unique cases', () => {
  const cases = Object.values(writtenBank).flat();
  assert.equal(cases.length, 48);
  assert.equal(new Set(cases.map(item => item[0])).size, 48);
  const domains = new Set(cases.map(item => item[2]));
  for (const domain of ['商业', '音乐', '科技公司', '医疗', '公共政策', '保险']) {
    assert.ok(domains.has(domain));
  }
  for (const entries of Object.values(writtenBank)) {
    assert.deepEqual([2, 3].map(difficulty => entries.filter(item => item[1] === difficulty).length), [6, 6]);
  }
  for (const [, , domain, title, prompt, reference, checklist] of cases) {
    assert.ok(domain && title && prompt && reference.length > 10);
    assert.ok(checklist.length >= 3 && checklist.every(Boolean));
  }
});

test('each written tier rotates through all its cases before reusing one', () => {
  for (const module of Object.keys(writtenBank)) {
    for (const mode of ['normal', 'intensive']) {
      const settings = { module, mode, format: 'written' };
      const session = { module, format: 'written', attempts: [] };
      const history = [session];
      const seen = new Set();
      for (let index = 0; index < 7; index++) {
        const previous = session.attempts.at(-1)?.expression;
        const question = makeQuestion(settings, history, previous, () => 0);
        assert.equal(question.rule, 'written.1');
        assert.equal(question.contentVersion, writtenVersion);
        assert.notEqual(question.expression, previous);
        if (index < 6) assert.ok(!seen.has(question.id));
        seen.add(question.id);
        session.attempts.push(scoreAnswer(question, '测试回答', 1));
      }
      assert.equal(seen.size, 6);
    }
  }
});

test('written answers preserve original paragraphs and reference without affecting objective accuracy', () => {
  const question = makeQuestion({ module: 'decision', mode: 'normal', format: 'written' }, [], undefined, () => 0);
  assert.equal(scoreAnswer(question, ' \n　', 3), null);
  assert.equal(scoreAnswer(question, '字'.repeat(writtenLimit + 1), 3), null);
  const saved = scoreAnswer(question, ' 第一点\n第二点 ', 7);
  assert.equal(saved.input, '第一点\n第二点');
  assert.equal(saved.seconds, 7);
  assert.equal(saved.reference, question.reference);
  assert.equal('correct' in saved, false);
  assert.deepEqual(summarize([saved]), { total: 0, correct: 0, accuracy: null });
  assert.deepEqual(summarize([saved, { correct: false }, { correct: true }]),
    { total: 2, correct: 1, accuracy: 50 });
});

test('reports use the expanded example only when the original prompt still matches', () => {
  const [id, , , , expression] = writtenBank.decision[0];
  const archived = { id: 'written-' + id, expression, reference: '旧参考思路' };
  const sample = writtenReference(archived, 'decision');
  assert.match(sample, /首要问题[\s\S]+预算[\s\S]+两周检查/);
  assert.match(sample, /€10,000[\s\S]+€8,750/);
  assert.equal(writtenReference({ ...archived, expression: '修改过的题目' }, 'decision'), archived.reference);
  assert.equal(writtenReference(archived, 'memory'), archived.reference);
});

test('mixed writing rotates selected modules and keeps prompt context on the case', () => {
  const selected = ['decision', 'abstraction'];
  assert.deepEqual([0, 1, 2, 3].map(index => writtenModuleAt(selected, index)),
    ['decision', 'abstraction', 'decision', 'abstraction']);
  const question = makeQuestion({ module: 'decision', mode: 'intensive', format: 'written' },
    [], undefined, () => 0.51);
  assert.equal(question.id, 'written-pilot');
  assert.match(question.context, /商户开户流程/);
  assert.equal(writtenContext({ id: question.id }), question.context);
});

test('cases submitted in a mixed session count toward rotation for each individual module', () => {
  const settings = { module: 'abstraction', mode: 'normal', format: 'written' };
  const first = makeQuestion(settings, [], undefined, () => 0);
  const history = [{ module: 'decision', format: 'written', projects: ['decision', 'abstraction'],
    attempts: [scoreAnswer(first, '测试', 1)] }];
  const next = makeQuestion(settings, history, undefined, () => 0);
  assert.notEqual(next.id, first.id);
});

test('random writing uses all twelve cases before reuse, ignoring objective answers', () => {
  const settings = { module: 'abstraction', mode: 'random', format: 'written' };
  const history = [{ attempts: [{ module: 'abstraction', correct: true, difficulty: 2 }] }];
  const ids = [];
  for (let i = 0; i < 13; i++) {
    const question = makeQuestion(settings, history, undefined, () => 0);
    ids.push(question.id);
    history[0].attempts.push(scoreAnswer(question, '测试', 1));
  }
  assert.equal(new Set(ids.slice(0, 12)).size, 12);
  assert.equal(ids[12], ids[0]);
});
