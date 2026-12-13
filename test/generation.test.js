import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDraft } from '../admin/generate.mjs';

const settings = { format: 'objective', module: 'precision', type: 'check', difficulty: 2, count: 3 };
const choice = prompt => ({ prompt, answer: 'AB', distractors: ['Ab','CD1','E'], explanation: 'AB 是两个大写字母。' });
test('generation batches both forms and assigns validated local metadata', async () => {
  let index = 0;
  const questions = await makeDraft(settings, async messages => {
    const input = JSON.parse(messages[1].content);
    return JSON.stringify({ items: Array.from({ length: input.count }, () => choice('题 ' + ++index)) });
  });
  assert.equal(questions.length, 3);
  assert.equal(new Set(questions.map(q => q.id)).size, 3);
  assert.ok(questions.every(q => q.type === 'check' && q.module === 'precision'));
  const [written] = await makeDraft({ format: 'written', module: 'reasoning', difficulty: 3, count: 1 }, async () =>
    JSON.stringify({ items: [{ domain: '生活', title: '试点', context: '店铺准备试点', prompt: '如何验证效果？',
      reference: '找一个对照时段。', checklist: ['基线', '对照', '指标'] }] }));
  assert.equal(written.difficulty, 3);
  assert.equal(written.module, 'reasoning');
});

test('rejects invalid requests, repeated questions and incomplete batches', async () => {
  await assert.rejects(makeDraft({ ...settings, count: 7 }, () => assert.fail()), /1–6/);
  await assert.rejects(makeDraft(settings, async () => 'broken'), /有效题库/);
  await assert.rejects(makeDraft(settings, async () => JSON.stringify({ items: [choice('同题'), choice('同题')] })), /重复题面/);
  await assert.rejects(makeDraft(settings, async () => '{"items":[]}'), /题量不符/);
});
