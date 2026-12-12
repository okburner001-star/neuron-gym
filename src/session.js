import { modules } from './content.js';

export const dailyLengths = [6, 12, 18];

// Reports arrive newest first. Only the last ten scored answers per module
// influence the extra slots. Every plan begins with all six modules.
export function dailyPlan(length, reports, day = new Date()) {
  if (!dailyLengths.includes(length)) throw new RangeError('Unsupported daily length');
  const ids = modules.map(([, , id]) => id);
  const localDay = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86400000;
  const offset = localDay % ids.length;
  const rotation = [...ids.slice(offset), ...ids.slice(0, offset)];
  const results = new Map(ids.map(id => [id, []]));
  for (const report of reports) {
    for (let i = report.attempts.length - 1; i >= 0; i--) {
      const answer = report.attempts[i];
      const recent = results.get(answer.module ?? report.module ?? 'memory');
      if (recent && recent.length < 10 && typeof answer.correct === 'boolean') recent.push(answer.correct);
    }
    if ([...results.values()].every(group => group.length === 10)) break;
  }
  const errorRate = id => {
    const group = results.get(id);
    return group.filter(correct => !correct).length / (group.length || 1);
  };
  const priorities = rotation.filter(id => errorRate(id) > 0).sort((a, b) => errorRate(b) - errorRate(a)).slice(0, 2);
  const plan = [...rotation];
  const others = rotation.filter(id => !priorities.includes(id));
  for (let round = 0; plan.length < length; round++) {
    const restCount = 6 - 2 * priorities.length;
    const rest = Array.from({ length: restCount }, (_, i) => others[(round * restCount + i) % others.length]);
    const split = Math.ceil(rest.length / 2);
    plan.push(...priorities, ...rest.slice(0, split), ...priorities, ...rest.slice(split));
  }
  return plan;
}

// All question and feedback timestamps use this active-time coordinate,
// including the preview deadline for reverse-recall questions.
export function activeTime(session, now) {
  return session.elapsedMs + (session.activeSince === null ? 0 : Math.max(0, now - session.activeSince));
}

export function snapshot(session, now, savedAt = Date.now()) {
  return { ...session, version: 1, elapsedMs: activeTime(session, now), activeSince: null, savedAt };
}
