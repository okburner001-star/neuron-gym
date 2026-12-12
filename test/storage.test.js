import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearHistory, readDraft, readDrafts, readLocalData, readPracticeOptions, writeDraft, readModuleSettings, writePreference, writeReport } from '../src/storage.js';

function browserStorage() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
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
  assert.deepEqual(readModuleSettings('precision').types, ['symbol', 'check']);
  assert.equal(writePreference('settings:precision', { types: ['symbol'], mode: 'intensive', duration: 60 }), true);
  assert.equal(writePreference('settings', { types: ['divide'], mode: 'normal', duration: 0 }), true);
  assert.equal(writePreference('preferences', { sound: true, motion: false }), true);
  assert.deepEqual(readLocalData().history, [latest, newer, previous]);
  assert.deepEqual(readLocalData().settings.types, ['divide']);
  assert.deepEqual(readLocalData().preferences, { sound: true, motion: false });

  const draft = { id: 'draft-1', version: 1, elapsedMs: 543, savedAt: 8, settings: {},
    attempts: [], question: { module: 'abstraction' } };
  assert.ok(writeDraft(draft));
  assert.deepEqual(readDrafts(), [draft]);
  assert.ok(writeDraft({ ...draft, id: latest.id }));
  assert.equal(readDraft(latest.id), null);
  assert.ok(writePreference('written:abstraction', { mode: 'intensive', duration: 60 }));
  assert.deepEqual(readPracticeOptions('written:abstraction'), { mode: 'intensive', duration: 60 });

  globalThis.localStorage = browserStorage();
  assert.deepEqual(readLocalData().history, []);
  assert.equal(readLocalData().preferences.sound, false);
  globalThis.localStorage = firstBrowser;
  assert.deepEqual(readLocalData().history, [latest, newer, previous]);
  firstBrowser.setItem('another-app:history', 'keep');
  assert.equal(clearHistory(), true);
  assert.deepEqual(readDrafts(), []);
  assert.equal(firstBrowser.getItem('neuron-gym:draft:draft-1'), null);
  assert.deepEqual(readLocalData().history, []);
  assert.equal(firstBrowser.getItem('neuron-gym:history'), null);
  assert.equal(firstBrowser.getItem('neuron-gym:report:report-a'), null);
  assert.equal(firstBrowser.getItem('neuron-gym:report:report-b'), null);
  assert.deepEqual(readLocalData().settings.types, ['divide']);
  assert.deepEqual(readLocalData().preferences, { sound: true, motion: false });
  assert.deepEqual(readModuleSettings('precision'), { types: ['symbol'], mode: 'intensive', duration: 60 });
  assert.equal(firstBrowser.getItem('another-app:history'), 'keep');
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
  assert.equal(clearHistory(), false);
  assert.equal(writeReport({ id: 'test' }), false);
  assert.equal(writePreference('preferences', { sound: true, motion: true }), false);
});
