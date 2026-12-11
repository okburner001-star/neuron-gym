import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLocalData, writePreference, writeReport } from '../src/storage.js';

function browserStorage() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test('existing browser history remains readable alongside new independent reports', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  const firstBrowser = browserStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: firstBrowser });

  const previous = { date: 1, elapsed: 3, attempts: [], reason: 'exit' };
  const newer = { id: 'report-a', date: 2, elapsed: 8, attempts: [], reason: 'exit' };
  const latest = { id: 'report-b', date: 3, elapsed: 9, attempts: [], reason: 'exit' };
  firstBrowser.setItem('neuron-gym:history', JSON.stringify([previous]));
  assert.equal(writeReport(newer), true);
  assert.equal(writeReport(latest), true);
  assert.equal(writeReport(latest), true);
  assert.equal(writePreference('settings', { types: ['divide'], mode: 'normal', duration: 0 }), true);
  assert.equal(writePreference('preferences', { sound: true, motion: false }), true);
  assert.deepEqual(readLocalData().history, [latest, newer, previous]);
  assert.deepEqual(readLocalData().settings.types, ['divide']);
  assert.deepEqual(readLocalData().preferences, { sound: true, motion: false });

  globalThis.localStorage = browserStorage();
  assert.deepEqual(readLocalData().history, []);
  assert.equal(readLocalData().preferences.sound, false);
  globalThis.localStorage = firstBrowser;
  assert.deepEqual(readLocalData().history, [latest, newer, previous]);
});

test('blocked storage allows reading defaults and reports failed writes', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new Error('Storage disabled'); },
  });
  assert.deepEqual(readLocalData().history, []);
  assert.equal(readLocalData().preferences.motion, true);
  assert.equal(writeReport({ id: 'test' }), false);
  assert.equal(writePreference('preferences', { sound: true, motion: true }), false);
});
