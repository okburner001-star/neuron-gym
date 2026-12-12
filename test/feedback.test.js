import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { handleFeedback } from '../worker/index.js';
import { feedbackProvider } from '../worker/providers.js';

const url = 'https://gym.example/api/feedback';
const data = { id: 'written-pilot', answer: '先选择一家门店试行。' };
const request = (body = data, origin = new URL(url).origin) => new Request(url, {
  method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const limiter = { FEEDBACK_LIMITER: { limit: async () => ({ success: true }) } };

test('native binding sends the canonical question and submitted answer', async () => {
  const env = { ...limiter, AI_PROVIDER: 'cloudflare', AI_MODEL: 'mock-model', AI: {
    run: async (id, input) => {
      assert.equal(id, 'mock-model');
      const payload = JSON.parse(input.messages[1].content);
      assert.match(payload.context, /开户/);
      assert.equal(payload.answer, data.answer);
      return { choices: [{ message: { content: '<think>internal</think>先试点的建议可执行。' } }] };
    },
  } };
  const response = await worker.fetch(request(), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { feedback: '先试点的建议可执行。' });
});

test('swapping to a compatible provider preserves the response contract', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://mock.example/chat');
    assert.equal(options.headers.Authorization, 'Bearer test-only');
    assert.equal(JSON.parse(options.body).model, 'other');
    return Response.json({ choices: [{ message: { content: '补充明确的停止条件。' } }] });
  });
  const env = { ...limiter, AI_PROVIDER: 'compatible', AI_ENDPOINT: 'https://mock.example/chat', AI_MODEL: 'other', AI_API_KEY: 'test-only' };
  const response = await handleFeedback(request(), env);
  assert.deepEqual(await response.json(), { feedback: '补充明确的停止条件。' });
  assert.equal(feedbackProvider({ ...env, AI_API_KEY: '' }), null);
});

test('invalid input, absent binding, rate limit and upstream failures are isolated', async () => {
  const invalid = async () => { throw new Error('should not run'); };
  assert.equal((await handleFeedback(request(data, 'https://other.example'), limiter, invalid)).status, 403);
  assert.equal((await handleFeedback(request({ ...data, id: 'invalid' }), limiter, invalid)).status, 400);
  assert.equal((await handleFeedback(request({ ...data, answer: '字'.repeat(2001) }), limiter, invalid)).status, 400);
  assert.equal((await handleFeedback(request(), {})).status, 503);
  assert.equal((await handleFeedback(request(), { FEEDBACK_LIMITER: { limit: async () => ({ success: false }) } }, invalid)).status, 429);
  assert.equal((await handleFeedback(request(), limiter, invalid)).status, 502);
  const staticResponse = await worker.fetch(new Request('https://gym.example/'), { ASSETS: { fetch: () => new Response('static') } });
  assert.equal(await staticResponse.text(), 'static');
});
