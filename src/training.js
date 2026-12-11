import { operations } from './content.js';

export function makeQuestion(settings, history = [], previous, random = Math.random) {
  const between = (min, max) => min + Math.floor(random() * (max - min + 1));
  const attempts = history.flatMap(report => report.attempts).slice(-30);
  const recent = attempts.slice(-10);
  const accuracy = recent.filter(answer => answer.correct).length / recent.length;
  const level = recent.length < 5 ? 2 : accuracy >= 0.85 ? 3 : accuracy < 0.6 ? 1 : 2;
  const difficulty = settings.mode === 'random' ? between(1, 3)
    : settings.mode === 'intensive' ? Math.min(3, level + 1) : level;
  const pool = settings.types.flatMap(type => [
    type,
    ...attempts.filter(answer => answer.type === type && !answer.correct && settings.mode === 'intensive').map(() => type),
  ]);
  let question;
  for (let retries = 0; retries < 5; retries++) {
    const type = pool[between(0, pool.length - 1)];
    const limit = [0, 9, 25, 99][difficulty];
    const factor = [0, 5, 9, 15][difficulty];
    let a = between(2, limit);
    let b = between(2, limit);
    let value;
    switch (type) {
      case 'add': value = a + b; break;
      case 'subtract': value = a - b; break;
      case 'multiply':
        a = between(2, factor);
        b = between(2, factor);
        value = a * b;
        break;
      case 'divide':
        b = between(2, factor);
        value = between(2, factor);
        a = b * value;
        break;
    }
    question = { type, difficulty, value, expression: [a, operations[type][1], b].join(' ') };
    if (question.expression !== previous) break;
  }
  return question;
}

export function summarize(attempts) {
  const total = attempts.length;
  const correct = attempts.filter(answer => answer.correct).length;
  return { total, correct, accuracy: total ? Math.round(correct * 100 / total) : null };
}

export function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
