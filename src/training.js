import { moduleTypes } from './content.js';
import { objectiveQuestion } from './objective.js';
import { memoryQuestion } from './questions.js';
export { summarize } from './scoring.js';

export function makeQuestion(settings, history = [], previous, random = Math.random) {
  const module = settings.module ?? 'memory';
  const catalog = Object.hasOwn(moduleTypes, module) ? moduleTypes[module] : {};
  const types = [...new Set(settings.types.filter(type => Object.hasOwn(catalog, type)))];
  if (!types.length) return null;
  const between = (min, max) => min + Math.floor(random() * (max - min + 1));
  const attempts = [];
  if (settings.mode === 'intensive') {
    for (let index = history.length - 1; index >= 0 && attempts.length < 30; index--) {
      const report = history[index];
      if ((report.module ?? 'memory') === module) {
        attempts.push(...report.attempts.slice(-(30 - attempts.length)));
      }
    }
  }
  const difficulty = settings.mode === 'random' ? between(2, 3) : settings.mode === 'intensive' ? 3 : 2;
  const pool = types.flatMap(type => [
    type,
    ...attempts.filter(answer => answer.type === type && !answer.correct).map(() => type),
  ]);
  let question;
  for (let retries = 0; retries < 5; retries++) {
    const type = pool[between(0, pool.length - 1)];
    question = module === 'memory'
      ? memoryQuestion(type, difficulty, types, between)
      : objectiveQuestion(type, difficulty, between, previous);
    if (question.expression !== previous) break;
  }
  return question;
}

export function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
