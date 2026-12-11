const rules = {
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
  return { ...question, input, correct: input === question.value, seconds };
}

export function answerLabel(question, value) {
  return question.rule === 'choice.1' ? question.options[value] : String(value);
}

export function summarize(attempts) {
  const total = attempts.length;
  const correct = attempts.filter(answer => answer.correct).length;
  return { total, correct, accuracy: total ? Math.round(correct * 100 / total) : null };
}
