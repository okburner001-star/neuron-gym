import { modules } from './content.js';
import { abilityProfile } from './profile.js';

export const dailyLengths = [6, 12, 18];

// Reports arrive newest first. Only the last ten scored answers per module
// influence the extra slots. Every plan begins with all six modules.
export function dailyRecommendation(length, reports, mode, day = new Date()) {
  if (!dailyLengths.includes(length)) throw new RangeError('Unsupported daily length');
  const ids = modules.map(([, , id]) => id);
  const localDay = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86400000;
  const offset = localDay % ids.length;
  const rotation = [...ids.slice(offset), ...ids.slice(0, offset)];
  const { dimensions } = abilityProfile(reports, day);
  const accuracy = id => dimensions[id].correct / dimensions[id].total;
  const priorities = rotation.filter(id => dimensions[id].priority).sort((a, b) => accuracy(a) - accuracy(b)).slice(0, 2);
  const plan = [...rotation];
  const others = rotation.filter(id => !priorities.includes(id));
  for (let round = 0; plan.length < length; round++) {
    const restCount = 6 - 2 * priorities.length;
    const rest = Array.from({ length: restCount }, (_, i) => others[(round * restCount + i) % others.length]);
    const split = Math.ceil(rest.length / 2);
    plan.push(...priorities, ...rest.slice(0, split), ...priorities, ...rest.slice(split));
  }
  const previous = reports.find(report => report.daily?.length === length &&
    report.attempts.length > 0 && report.settings?.recommendation?.version === 'daily.2')?.settings.recommendation;
  const rows = ids.map(id => {
    const prior = previous?.rows.find(row => row.id === id);
    const { total, correct, fromBaseline, ready, mode: recommended, priority } = dimensions[id];
    return { id, previous: prior ? { count: prior.count, mode: prior.mode } : null,
      count: plan.filter(slot => slot === id).length, total, correct, fromBaseline, ready,
      priority, targeted: priorities.includes(id), mode: mode === 'adaptive' ? recommended : mode };
  });
  return { version: 'daily.2', plan, rows, mode };
}

export function dailyPlan(length, reports, day = new Date()) {
  return dailyRecommendation(length, reports, 'adaptive', day).plan;
}

// All question and feedback timestamps use this active-time coordinate,
// including the preview deadline for reverse-recall questions.
export function activeTime(session, now) {
  return session.elapsedMs + (session.activeSince === null ? 0 : Math.max(0, now - session.activeSince));
}

export function snapshot(session, now, savedAt = Date.now()) {
  return { ...session, version: 1, elapsedMs: activeTime(session, now), activeSince: null, savedAt };
}
