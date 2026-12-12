import { modules, moduleTypes, settingsFor } from './content.js';
import { objectiveQuestion } from './objective.js';
import { writtenBank, writtenProjects, writtenQuestion } from './written.js';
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
    const seen = recentAnswers(history, module, answer => answer.rule === 'written.1');
    return writtenQuestion(module, settings.mode === 'random' ? null : difficulty, between, seen, previous);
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
  const recent = recentAnswers(history, module, answer => answer.rule !== 'written.1');
  const expressions = new Set(recent.slice(-12).map(answer => answer.expression));
  let fallback;
  for (let retries = 0; retries < 12; retries++) {
    const type = pool[between(0, pool.length - 1)];
    const question = module === 'memory'
      ? memoryQuestion(type, difficulty, types, between)
      : objectiveQuestion(type, difficulty, between, previous, recent);
    if (!expressions.has(question.expression) && question.expression !== previous) return question;
    if (!fallback || fallback.expression === previous) fallback = question;
  }
  return fallback;
}

function recentAnswers(history, module, matches) {
  return history.flatMap(report => report.attempts.filter(answer =>
    (answer.module ?? report.module ?? 'memory') === module && matches(answer)));
}

export function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
