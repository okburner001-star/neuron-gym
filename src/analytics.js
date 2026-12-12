import { moduleTypes } from './content.js';

export function analyzeTraining(history, module, days, today = new Date()) {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const buckets = Array.from({ length: days }, (_, i) => ({
    date: new Date(end.getFullYear(), end.getMonth(), end.getDate() - days + i + 1),
    sessions: 0, answers: 0, scored: 0, correct: 0,
  }));
  const topics = new Map();
  for (const [index, report] of history.entries()) {
    const date = new Date(report.date);
    const bucket = buckets.find(item => item.date.toDateString() === date.toDateString());
    if (!bucket) continue;
    const attempts = report.attempts.filter(a => (a.module ?? report.module ?? 'memory') === module);
    if (!attempts.length) continue;
    bucket.sessions++;
    bucket.answers += attempts.length;
    for (const answer of attempts) {
      if (answer.rule === 'written.1' || typeof answer.correct !== 'boolean') continue;
      bucket.scored++;
      bucket.correct += Number(answer.correct);
      if (!Object.hasOwn(moduleTypes[module], answer.type)) continue;
      const topic = topics.get(answer.type) ?? { type: answer.type, total: 0, wrong: 0, reportIndex: null };
      topic.total++;
      if (!answer.correct) {
        topic.wrong++;
        topic.reportIndex ??= index;
      }
      topics.set(answer.type, topic);
    }
  }
  return {
    buckets,
    activeDays: buckets.filter(day => day.sessions).length,
    sessions: buckets.reduce((sum, day) => sum + day.sessions, 0),
    answers: buckets.reduce((sum, day) => sum + day.answers, 0),
    mistakes: [...topics.values()].filter(topic => topic.wrong)
      .sort((a, b) => b.wrong - a.wrong || b.wrong / b.total - a.wrong / a.total),
  };
}
