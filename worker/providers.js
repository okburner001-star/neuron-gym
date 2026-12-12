const providers = {
  cloudflare: async (env, messages) => {
    const result = await env.AI.run(env.AI_MODEL, { messages, max_completion_tokens: 900, reasoning_effort: 'low',
      chat_template_kwargs: { enable_thinking: false }, store: false });
    return result?.choices?.[0]?.message?.content ?? result?.response;
  },
  compatible: async (env, messages, signal) => {
    const response = await fetch(env.AI_ENDPOINT, {
      method: 'POST', signal,
      headers: { Authorization: 'Bearer ' + env.AI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: env.AI_MODEL, messages, max_tokens: 500, temperature: 0.3 }),
    });
    if (!response.ok) throw new Error('Model unavailable');
    return (await response.json()).choices?.[0]?.message?.content;
  },
};

export function feedbackProvider(env) {
  const name = env.AI_PROVIDER;
  if (!env.AI_MODEL || !Object.hasOwn(providers, name)) return null;
  if (name === 'cloudflare' && !env.AI?.run) return null;
  if (name === 'compatible' && (!env.AI_ENDPOINT?.startsWith('https://') || !env.AI_API_KEY)) return null;
  return (messages, signal) => providers[name](env, messages, signal);
}
