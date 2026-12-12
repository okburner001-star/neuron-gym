import { modules, moduleTypes } from './content.js';
import { baselineVersion, baselineLength } from './assessment.js';

const sampleLimit = 10;
const ids = modules.map(([, , id]) => id);

export function completedBaseline(report) {
  return report.assessment === baselineVersion && report.reason === 'complete' &&
    report.attempts.length === baselineLength && ids.every(id =>
      report.attempts.filter(a => a.module === id && typeof a.correct === 'boolean').length === 2);
}

function localDay(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

// History is newest first. The latest finished baseline participates once,
// at its actual date. Older tests stay available as individual reports.
export function abilityProfile(reports, day = new Date()) {
  const baseline = reports.find(completedBaseline);
  const recent = Object.fromEntries(ids.map(id => [id, []]));
  const activity = Object.fromEntries(ids.map(id => [id, { sessions: 0, days: new Set(), lastDate: null }]));
  const today = localDay(day);
  for (const report of reports) {
    const eligible = report.assessment !== baselineVersion || report === baseline;
    const practiced = new Set();
    for (let i = report.attempts.length - 1; i >= 0; i--) {
      const answer = report.attempts[i];
      const id = answer.module ?? report.module ?? 'memory';
      if (!Object.hasOwn(recent, id)) continue;
      practiced.add(id);
      if (eligible && recent[id].length < sampleLimit && typeof answer.correct === 'boolean' && answer.rule !== 'written.1') {
        recent[id].push({ answer, baseline: report === baseline });
      }
    }
    for (const id of practiced) {
      const item = activity[id];
      item.sessions++;
      if (Number.isFinite(report.date)) {
        item.lastDate ??= report.date;
        const date = localDay(new Date(report.date));
        if (date <= today && date > today - 7) item.days.add(date);
      }
    }
  }
  const dimensions = {};
  for (const id of ids) {
    const sample = recent[id];
    const total = sample.length;
    const correct = sample.filter(({ answer }) => answer.correct).length;
    const fromBaseline = sample.filter(item => item.baseline).length;
    const fraction = total ? correct / total : 0;
    const ready = total >= 4 || fromBaseline === 2;
    const seconds = sample.map(({ answer }) => answer.seconds).filter(s => Number.isFinite(s) && s >= 0);
    const missedTypes = Object.keys(moduleTypes[id]).map(type => ({
      type, count: sample.filter(({ answer }) => answer.type === type && !answer.correct).length,
    })).filter(item => item.count).sort((a, b) => b.count - a.count);
    dimensions[id] = {
      total, correct, fromBaseline, ready, mode: ready && fraction >= 0.8 ? 'intensive' : 'normal',
      priority: total >= 2 && fraction < 0.7,
      averageSeconds: seconds.length ? seconds.reduce((sum, s) => sum + s, 0) / seconds.length : null,
      normal: sample.filter(({ answer }) => answer.difficulty === 2).length,
      intensive: sample.filter(({ answer }) => answer.difficulty === 3).length,
      missedTypes, sessions: activity[id].sessions, weekDays: activity[id].days.size, lastDate: activity[id].lastDate,
    };
  }
  return { baseline, dimensions };
}
