import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAppServer } from '../server.mjs';

async function start(file) {
  const server = createAppServer(file).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  return {
    close: () => new Promise(resolve => server.close(resolve)),
    async call(path, { method = 'GET', body, session, actor, from = origin } = {}) {
      const headers = { Origin: from };
      if (session) headers.Cookie = session.cookie;
      if (actor ?? session) headers['X-Neuron-Account'] = (actor ?? session).account.id;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await fetch(origin + '/api/' + path, { method, headers, body: JSON.stringify(body) });
      return { status: response.status, cookie: response.headers.get('set-cookie'), body: await response.json() };
    },
  };
}

const password = 'testing-only-passphrase';
async function sign(app, username, path = 'register') {
  const result = await app.call(path, { method: 'POST', body: { username, password } });
  assert.equal(result.status, path === 'register' ? 201 : 200);
  assert.match(result.cookie, /HttpOnly; SameSite=Strict; Max-Age=/);
  return { cookie: result.cookie.split(';')[0], account: result.body.account };
}
const report = id => ({ id, date: Date.now(), elapsed: 12, reason: 'exit', attempts: [
  { type: 'add', difficulty: 1, expression: '2 + 3', value: 99, input: 5, correct: false, seconds: 2 },
] });

test('accounts isolate profiles and reports and authenticate after a database restart', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'neuron-phase1-'));
  const file = join(directory, 'test.sqlite');
  let app = await start(file);
  t.after(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });
  const a = await sign(app, 'alice');
  const b = await sign(app, 'bob');
  assert.equal((await app.call('session')).body.account, null);
  const aSettings = { types: ['divide'], mode: 'random', duration: 60 };
  const bSettings = { types: ['add'], mode: 'normal', duration: 0 };
  const aPreferences = { sound: true, motion: false };
  assert.equal((await app.call('settings', { method: 'PUT', session: a, body: aSettings })).status, 200);
  assert.equal((await app.call('preferences', { method: 'PUT', session: a, body: aPreferences })).status, 200);
  assert.equal((await app.call('settings', { method: 'PUT', session: b, body: bSettings })).status, 200);
  assert.equal((await app.call('settings', { method: 'PUT', session: b, actor: a, body: bSettings })).status, 409);

  const id = randomUUID();
  const created = await app.call('reports', { method: 'POST', session: a, body: report(id) });
  assert.equal(created.status, 200);
  assert.equal(created.body.attempts[0].value, 5);
  assert.equal(created.body.attempts[0].correct, true);
  assert.equal((await app.call('reports/' + id, { session: b })).status, 404);
  assert.equal((await app.call('reports/' + id)).status, 401);
  assert.equal((await app.call('reports', { method: 'POST', body: report(id) })).status, 401);
  assert.deepEqual((await app.call('session', { session: b })).body.history, []);
  const retry = await app.call('reports', {
    method: 'POST', session: a, body: { ...report(id), elapsed: 99 },
  });
  assert.deepEqual(retry.body, created.body);

  const other = await app.call('reports', {
    method: 'POST', session: b, body: { ...report(id), elapsed: 99 },
  });
  assert.equal(other.body.elapsed, 99);
  assert.deepEqual((await app.call('reports/' + id, { session: a })).body, created.body);
  const bob = (await app.call('session', { session: b })).body;
  assert.deepEqual(bob.settings, bSettings);
  assert.equal(bob.preferences, null);
  assert.equal(bob.history.length, 1);

  await app.close();
  app = await start(file);
  const alice = (await app.call('session', { session: a })).body;
  assert.deepEqual(alice.settings, aSettings);
  assert.deepEqual(alice.preferences, aPreferences);
  assert.deepEqual(alice.history, [created.body]);
  const loggedIn = await sign(app, 'ALICE', 'login');
  assert.equal(loggedIn.account.id, a.account.id);
});

test('rejects invalid credentials and foreign origins, and revokes an exited session', async t => {
  const app = await start(':memory:');
  t.after(app.close);
  const a = await sign(app, 'alice');
  assert.equal((await app.call('login', {
    method: 'POST', body: { username: 'alice', password: 'wrong-password' },
  })).status, 401);
  assert.equal((await app.call('register', {
    method: 'POST', body: { username: 'ALICE', password },
  })).status, 409);
  assert.equal((await app.call('preferences', {
    method: 'PUT', session: a, body: { sound: true, motion: false }, from: 'https://example.org',
  })).status, 403);
  const logout = await app.call('logout', { method: 'POST', session: a });
  assert.equal(logout.status, 200);
  assert.match(logout.cookie, /Max-Age=0/);
  assert.equal((await app.call('session', { session: a })).body.account, null);
  assert.equal((await app.call('reports', { method: 'POST', session: a, body: report(randomUUID()) })).status, 401);
});
