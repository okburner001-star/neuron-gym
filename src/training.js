import { modules, moduleTypes, settingsFor } from './content.js';
import { objectiveQuestion } from './objective.js';
import { writtenBank, writtenProjects, writtenQuestion, writtenWindow } from './written.js';
import { memoryQuestion } from './questions.js';
export { summarize } from './scoring.js';

export const homeProjects = [
  ...modules.map(([, , module]) => ({ id: module, module, format: 'objective' })),
  ...writtenProjects.map(module => ({ id: 'text-' + module, module, format: 'written' })),
];

export function homeQuestionSettings(selection, position, mode = 'random') {
  const available = homeProjects.filter(project => selection.includes(project.id));
  if (!available.length) return null;
  const { module, format } = available[position % available.length];
  return { ...settingsFor(module), mode, module, format };
}

export function makeQuestion(settings, history = [], previous, random = Math.random) {
  const module = settings.module ?? 'memory';
  const between = (min, max) => min + Math.floor(random() * (max - min + 1));
  const difficulty = settings.mode === 'random' ? between(2, 3) : settings.mode === 'intensive' ? 3 : 2;
  if (settings.format === 'written') {
    if (!Object.hasOwn(writtenBank, module)) return null;
    const seen = [];
    const windowSize = writtenWindow(module, difficulty);
    for (let index = history.length - 1; index >= 0 && seen.length < windowSize; index--) {
      const report = history[index];
      if (report.format === 'written' || report.format === 'mixed') {
        const matching = report.attempts.filter(answer =>
          (answer.module ?? report.module) === module && answer.difficulty === difficulty);
        seen.unshift(...matching.slice(-(windowSize - seen.length)));
      }
    }
    return writtenQuestion(module, difficulty, between, seen, previous);
  }
  const catalog = Object.hasOwn(moduleTypes, module) ? moduleTypes[module] : {};
  const types = [...new Set(settings.types.filter(type => Object.hasOwn(catalog, type)))];
  if (!types.length) return null;
  const attempts = [];
  if (settings.mode === 'intensive') {
    for (let index = history.length - 1; index >= 0 && attempts.length < 30; index--) {
      const report = history[index];
      const matching = report.attempts.filter(answer =>
        (answer.module ?? report.module ?? 'memory') === module && answer.rule !== 'written.1');
      attempts.push(...matching.slice(-(30 - attempts.length)));
    }
  }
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
