import { durationOptions, modes, moduleTypes, settingsFor, settingsKey } from './content.js';

import { homeProjects } from './training.js';

const prefix = 'neuron-gym:';
const reportPrefix = prefix + 'report:';
const legacyHistory = prefix + 'history';

export function isHistoryKey(key) {
  return key === legacyHistory || Boolean(key?.startsWith(reportPrefix));
}

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

export function readHistory() {
  const legacy = read(legacyHistory, []);
  const reports = Array.isArray(legacy) ? legacy.slice() : [];
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(reportPrefix)) continue;
      const report = read(key, null);
      if (report) reports.push(report);
    }
  } catch { /* Storage can be unavailable in the current browser context. */ }
  return reports.filter(report => Number.isFinite(report?.date) && Array.isArray(report.attempts))
    .sort((a, b) => b.date - a.date);
}

export function readModuleSettings(module) {
  const defaults = settingsFor(module);
  const saved = read(prefix + settingsKey(module), defaults);
  return {
    types: Array.isArray(saved.types) ? [...new Set(saved.types.filter(type => Object.hasOwn(moduleTypes[module], type)))] : defaults.types,
    mode: Object.hasOwn(modes, saved.mode) ? saved.mode : defaults.mode,
    duration: durationOptions.includes(saved.duration) ? saved.duration : defaults.duration,
  };
}

export function readHomeProjects() {
  const saved = read(prefix + 'home-projects', null);
  const legacy = read(prefix + 'written-projects', null);
  return homeProjects.filter(({ id, module, format }) => Array.isArray(saved) ? saved.includes(id)
    : !Array.isArray(legacy) || format === 'objective' || legacy.includes(module))
    .map(project => project.id);
}

export function readLocalData() {
  return {
    history: readHistory(),
    settings: readModuleSettings('memory'),
    preferences: read(prefix + 'preferences', { sound: false, motion: true }),
  };
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}

export function writePreference(key, value) {
  return write(prefix + key, value);
}

export function writeReport(report) {
  return write(reportPrefix + report.id, report);
}

export function clearHistory() {
  try {
    const keys = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (isHistoryKey(key)) keys.push(key);
    }
    for (const key of keys) localStorage.removeItem(key);
    return true;
  } catch { return false; }
}
