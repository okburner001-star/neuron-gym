import { feedbackProvider } from './providers.js';

export default {
  async fetch(request, env) {
    const authorized = env.ADMIN_GENERATOR_KEY &&
      request.headers.get('Authorization') === 'Bearer ' + env.ADMIN_GENERATOR_KEY;
    const path = new URL(request.url).pathname;
    if (authorized && path === '/health' && request.method === 'GET') return new Response(null, { status: 204 });
    if (authorized && path === '/generate' && request.method === 'POST') {
      const provider = feedbackProvider(env);
      if (!provider) return Response.json({ error: 'unavailable' }, { status: 503 });
      try {
        const { messages } = await request.json();
        const text = await provider(messages, request.signal, { maxTokens: 3300, json: true });
        return Response.json({ text });
      } catch {
        return Response.json({ error: 'generation failed' }, { status: 502 });
      }
    }
    return new Response('Not found', { status: 404 });
  },
};
