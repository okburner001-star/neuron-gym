import { defaults } from './content.js';

const prefix = 'neuron-gym:';
export const authChangeKey = prefix + 'auth-change';
const defaultPreferences = { sound: false, motion: true };

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(prefix + key)) ?? fallback; }
  catch { return fallback; }
}
export function guestData() {
  return {
    account: null,
    history: read('history', []),
    settings: read('settings', defaults),
    preferences: read('preferences', defaultPreferences),
  };
}
export function writeGuest(key, value) {
  try { localStorage.setItem(prefix + key, JSON.stringify(value)); return true; }
  catch { return false; }
}
export function notifyAuthChange() {
  try { localStorage.setItem(authChangeKey, crypto.randomUUID()); } catch { /* Storage may be disabled. */ }
}

export async function api(path, { method = 'GET', body, account } = {}) {
  const headers = {};
  if (account) headers['X-Neuron-Account'] = account.id;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api/' + path, { method, headers, body: JSON.stringify(body), cache: 'no-store' });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
  return result;
}
export function accountData(result) {
  return {
    account: result.account,
    history: result.history,
    settings: result.settings ?? defaults,
    preferences: result.preferences ?? defaultPreferences,
  };
}
