import { generateQuestion } from './questions.js';

export function makeQuestion(settings, history = [], previous, random = Math.random) {
  const between = (min, max) => min + Math.floor(random() * (max - min + 1));
  const attempts = history.flatMap(report => report.attempts).slice(-30);
  const difficulty = settings.mode === 'random' ? between(2, 3) : settings.mode === 'intensive' ? 3 : 2;
  const pool = settings.types.flatMap(type => [
    type,
    ...attempts.filter(answer => answer.type === type && !answer.correct && settings.mode === 'intensive').map(() => type),
  ]);
  let question;
  for (let retries = 0; retries < 5; retries++) {
    const type = pool[between(0, pool.length - 1)];
    question = generateQuestion(type, difficulty, settings.types, between);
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
