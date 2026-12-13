const providers = {
  cloudflare: async (env, messages, _signal, { maxTokens = 900, json = false } = {}) => {
    const result = await env.AI.run(env.AI_MODEL, { messages, max_completion_tokens: maxTokens, reasoning_effort: 'low',
      chat_template_kwargs: { enable_thinking: false }, store: false,
      ...(json ? { response_format: { type: 'json_object' } } : {}) });
    return result?.choices?.[0]?.message?.content ?? result?.response;
  },
  compatible: async (env, messages, signal, { maxTokens = 500, json = false } = {}) => {
    const response = await fetch(env.AI_ENDPOINT, {
      method: 'POST', signal,
      headers: { Authorization: 'Bearer ' + env.AI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: env.AI_MODEL, messages, max_tokens: maxTokens, temperature: 0.3,
        ...(json ? { response_format: { type: 'json_object' } } : {}) }),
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
  return (messages, signal, options) => providers[name](env, messages, signal, options);
}
