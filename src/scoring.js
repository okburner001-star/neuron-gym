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
    return [module, { ...score, written: attempts.length - score.total, topics }];
  }));
}
