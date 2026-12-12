import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abilityProfile, completedBaseline } from '../src/profile.js';
import { baselineVersion, baselineLength, assessmentQuestionSettings } from '../src/assessment.js';
import { dailyRecommendation } from '../src/session.js';
import { moduleTypes } from '../src/content.js';
import { makeQuestion } from '../src/training.js';

const day = new Date(2026, 11, 12, 12);
const ids = Object.keys(moduleTypes);
function baseline(wrong = [], date = +day) {
  const attempts = [];
  for (let i = 0; i < baselineLength; i++) {
    const settings = assessmentQuestionSettings(attempts, baselineVersion);
    const question = makeQuestion(settings);
    attempts.push({ ...question, module: settings.module, correct: !wrong.includes(settings.module), seconds: 2 });
  }
  return { date, assessment: baselineVersion, attempts, reason: 'complete' };
}
function practice(correct, extras = {}) {
  return { date: +day + 1, attempts: correct.map(ok => ({ module: 'precision', correct: ok, seconds: 5, difficulty: 2, type: 'check' })), ...extras };
}

test('baseline ends after two distinct normal topics per module, independently of prior answers', () => {
  const test = baseline(['reasoning', 'memory']);
  assert.ok(completedBaseline(test));
  assert.equal(assessmentQuestionSettings(test.attempts, baselineVersion), null);
  for (const id of ids) {
    const questions = test.attempts.filter(a => a.module === id);
    assert.deepEqual(questions.map(a => a.difficulty), [2, 2]);
    assert.equal(new Set(questions.map(a => a.type)).size, 2);
  }
  assert.equal(completedBaseline({ ...test, attempts: test.attempts.map(a => ({ ...a, module: 'memory' })) }), false);
});
test('latest complete baseline seeds each module once, and incomplete retests leave that reference intact', () => {
  const old = baseline(ids, +day - 2);
  const recent = baseline(['precision'], +day - 1);
  const partial = { ...baseline(), reason: 'exit', attempts: baseline().attempts.slice(0, 2) };
  const profile = abilityProfile([partial, recent, old], day);
  assert.equal(profile.baseline, recent);
  assert.equal(profile.dimensions.reasoning.mode, 'intensive');
  assert.equal(profile.dimensions.precision.mode, 'normal');
  assert.equal(profile.dimensions.precision.total, 2);
  assert.equal(profile.dimensions.precision.sessions, 3);
  assert.equal(abilityProfile([partial], day).dimensions.precision.total, 0);
});
test('window uses newest ten scored answers, skips self-ratings, and counts active calendar days', () => {
  const now = practice([true,true,true,true,true,true,true,true,true,true]);
  now.attempts.push({ module: 'precision', rule: 'written.1', selfAssessment: [2] });
  const weekAgo = new Date(2026,11,5,12).getTime();
  const stats = abilityProfile([now, baseline(ids), practice([false], { date: weekAgo })], day).dimensions.precision;
  assert.equal(stats.total, 10);
  assert.equal(stats.correct, 10);
  assert.equal(stats.fromBaseline, 0);
  assert.equal(stats.weekDays, 1);
  assert.equal(stats.averageSeconds, 5);
  assert.deepEqual(stats.missedTypes, []);
  const legacy = abilityProfile([{ date: 1, attempts: [{ correct: false, type: 'add' }] }],day).dimensions.memory;
  assert.equal(legacy.averageSeconds, null);
  assert.equal(legacy.missedTypes[0].type, 'add');
});
test('sample and accuracy thresholds select the actual tier and priority at each boundary', () => {
  for (const [total, correct, mode, priority] of [
    [0,0,'normal',false], [1,0,'normal',false], [2,1,'normal',true], [3,3,'normal',false],
    [4,4,'intensive',false], [10,6,'normal',true], [10,7,'normal',false], [10,8,'intensive',false],
  ]) {
    const answers = Array.from({length:total}, (_, i) => i < correct);
    const dim = abilityProfile([practice(answers)], day).dimensions.precision;
    assert.equal(dim.mode, mode);
    assert.equal(dim.priority, priority);
  }
});
test('explanations match actual slot counts, manual modes, and the previous comparable plan', () => {
  const history = [baseline(['precision','decision'])];
  const rec = dailyRecommendation(12, history, 'adaptive', day);
  assert.equal(rec.rows.reduce((n,r) => n + r.count, 0), 12);
  for (const row of rec.rows) {
    assert.equal(row.count, rec.plan.filter(id => id === row.id).length);
    assert.ok(row.count >= 1);
    assert.equal(row.mode, row.targeted ? 'normal' : 'intensive');
    if (row.targeted) assert.equal(row.count, 3);
  }
  const last = { daily: rec.plan, settings: { recommendation: rec }, attempts: [], date: +day + 1 };
  assert.ok(dailyRecommendation(12, [last, ...history], 'normal', day).rows.every(row => !row.previous));
  last.attempts = practice([true]).attempts;
  for (const mode of ['normal','intensive','random']) {
    const manual = dailyRecommendation(12, [last, ...history], mode, day);
    assert.ok(manual.rows.every(r => r.mode === mode));
    assert.deepEqual(manual.rows[0].previous, { mode: rec.rows[0].mode, count: rec.rows[0].count });
  }
});
