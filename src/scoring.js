import { moduleTypes } from './content.js';

export const writtenLimit = 2000;
const rules = {
  'written.1': (_, text) => text.trim() && text.length <= writtenLimit ? text.trim() : null,
  'integer.1': (question, text) => /^-?\d{1,8}$/.test(text) ? Number(text) : null,
  'digits.1': (question, text) => /^\d+$/.test(text) && text.length === question.value.length ? text : null,
  'choice.1': (question, text) => /^[0-3]$/.test(text) && Number(text) < question.options.length
    ? Number(text) : null,
};

export function answerInput(question, text) {
  return Object.hasOwn(rules, question.rule) ? rules[question.rule](question, text) : null;
}

export function scoreAnswer(question, text, seconds) {
  const input = answerInput(question, text);
  if (input === null) return null;
  if (question.rule === 'written.1') return { ...question, input, seconds };
  return { ...question, input, correct: input === question.value, seconds };
}

export function answerLabel(question, value) {
  return question.rule === 'choice.1' ? question.options[value] : String(value);
}

export function summarize(attempts) {
  const scored = attempts.filter(answer => answer.rule !== 'written.1');
  const total = scored.length;
  const correct = scored.filter(answer => answer.correct).length;
  return { total, correct, accuracy: total ? Math.round(correct * 100 / total) : null };
}

function roundScore(value) {
  return Math.round(value * 10) / 10;
}

export function selfAssessmentScore(answer, marks = answer.selfAssessment) {
  if (answer.rule !== 'written.1' || !Array.isArray(answer.checklist) || !answer.checklist.length ||
    !Array.isArray(marks) || marks.length !== answer.checklist.length ||
    !marks.every(mark => [0, 1, 2].includes(mark))) return null;
  return marks.reduce((total, mark) => total + mark, 0) * 5 / marks.length;
}

export function moduleScores(reports) {
  const groups = Object.fromEntries(Object.keys(moduleTypes).map(module => [module, []]));
  for (const report of reports) {
    for (const answer of report.attempts) {
      const module = answer.module ?? report.module ?? 'memory';
      if (Object.hasOwn(groups, module)) groups[module].push(answer);
    }
  }
  return Object.fromEntries(Object.entries(groups).map(([module, attempts]) => {
    const score = summarize(attempts);
    const topics = Object.keys(moduleTypes[module]).map(type => [
      type, summarize(attempts.filter(answer => answer.type === type)),
    ]).filter(([, result]) => result.total);
    const selfScores = attempts.map(answer => selfAssessmentScore(answer)).filter(value => value !== null);
    const selfTotal = selfScores.reduce((total, value) => total + value, 0);
    const evaluated = score.total + selfScores.length;
    return [module, {
      ...score,
      score: evaluated ? roundScore((10 * score.correct + selfTotal) / evaluated) : null,
      objectiveScore: score.total ? roundScore(10 * score.correct / score.total) : null,
      selfScore: selfScores.length ? roundScore(selfTotal / selfScores.length) : null,
      selfCount: selfScores.length,
      written: attempts.length - score.total,
      topics,
    }];
  }));
}
