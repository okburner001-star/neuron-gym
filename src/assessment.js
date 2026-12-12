import { modules, moduleTypes, settingsFor } from './content.js';
import { summarize } from './scoring.js';
import { writtenProjects } from './written.js';

export const assessmentVersion = 'assessment.1';
const objectiveModules = modules.map(([, , module]) => module);
const plan = [
  ...objectiveModules.map(module => ({ module, format: 'objective', round: 1 })),
  ...objectiveModules.map(module => ({ module, format: 'objective', round: 2 })),
  ...writtenProjects.map(module => ({ module, format: 'written', round: 3 })),
];
export const assessmentLength = plan.length;

export function assessmentQuestionSettings(attempts) {
  const next = plan[attempts.length];
  if (!next) return null;
  const { module, format, round } = next;
  const earlier = attempts.filter(answer => answer.module === module && typeof answer.correct === 'boolean');
  const mode = earlier.length && earlier.every(answer => answer.correct) ? 'intensive' : 'normal';
  const types = settingsFor(module).types;
  // Sample both objective topics where available. In working memory, pair
  // an arithmetic/application question with a separate recall task.
  const selected = module === 'memory'
    ? round === 1 ? types.filter(type => type !== 'reverse') : ['reverse']
    : round === 2 ? types.filter(type => type !== earlier[0]?.type) : types;
  return { module, format, mode, types: selected };
}

export function assessmentResults(attempts) {
  const dimensions = modules.map(([name, , module]) => {
    const answers = attempts.filter(answer => answer.module === module);
    const objective = answers.filter(answer => typeof answer.correct === 'boolean');
    const { total, correct } = summarize(objective);
    const advanced = objective.filter(answer => answer.difficulty === 3);
    const missed = objective.find(answer => !answer.correct);
    return {
      module, name, total, correct, score: total ? Math.round(correct * 100 / total) / 10 : null,
      written: answers.filter(answer => answer.rule === 'written.1').length,
      advanced: advanced.length,
      advancedCorrect: advanced.filter(answer => answer.correct).length,
      missedTopic: missed ? moduleTypes[module][missed.type]?.[0] : null,
    };
  });
  const total = dimensions.reduce((sum, item) => sum + item.total, 0);
  const correct = dimensions.reduce((sum, item) => sum + item.correct, 0);
  return {
    dimensions,
    score: total ? Math.round(correct * 100 / total) / 10 : null,
    completed: attempts.length === assessmentLength,
    strength: dimensions.filter(item => item.correct > 0)
      .sort((a, b) => b.score - a.score || b.advancedCorrect - a.advancedCorrect || b.total - a.total)[0],
    practice: dimensions.filter(item => item.missedTopic).sort((a, b) => a.score - b.score)[0],
  };
}
