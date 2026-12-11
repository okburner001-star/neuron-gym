import { durationOptions, modes, operations } from '../src/content.js';

export const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const formulas = {
  add: (a, b) => a + b,
  subtract: (a, b) => a - b,
  multiply: (a, b) => a * b,
  divide: (a, b) => a / b,
};
const numberBetween = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

export function parseSettings(value) {
  const { types, mode, duration } = value ?? {};
  if (!Array.isArray(types) || types.length > 4 || new Set(types).size !== types.length ||
    !types.every(type => typeof type === 'string' && Object.hasOwn(operations, type)) ||
    typeof mode !== 'string' || !Object.hasOwn(modes, mode) || !durationOptions.includes(duration)) return null;
  return { types, mode, duration };
}
export function parsePreferences(value) {
  const { sound, motion } = value ?? {};
  return typeof sound === 'boolean' && typeof motion === 'boolean' ? { sound, motion } : null;
}
export function parseReport(value) {
  const { id, attempts, date, elapsed, reason } = value ?? {};
  if (typeof id !== 'string' || !uuid.test(id) || !Number.isSafeInteger(date) ||
    !numberBetween(date, 1, 8.64e15) || !Number.isSafeInteger(elapsed) || elapsed < 0 ||
    !['exit', 'time'].includes(reason) || !Array.isArray(attempts) || attempts.length > 10000) return null;
  const parsed = [];
  for (const attempt of attempts) {
    const { type, difficulty, input, seconds, expression } = attempt ?? {};
    if (typeof type !== 'string' || !Object.hasOwn(operations, type) ||
      ![1, 2, 3].includes(difficulty) || !Number.isSafeInteger(input) || Math.abs(input) > 999999 ||
      !numberBetween(seconds, 0, Number.MAX_SAFE_INTEGER) || typeof expression !== 'string') return null;
    const match = /^(\d{1,3}) ([+−×÷]) (\d{1,3})$/.exec(expression);
    if (!match || match[2] !== operations[type][1]) return null;
    const answer = formulas[type](Number(match[1]), Number(match[3]));
    if (!Number.isInteger(answer)) return null;
    parsed.push({ type, difficulty, expression, value: answer, input, correct: input === answer, seconds });
  }
  return { id, attempts: parsed, date, elapsed, reason };
}
