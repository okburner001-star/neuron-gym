import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { spawn } from 'node:child_process';
import { moduleInfo, moduleTypes } from '../src/content.js';
import { validateQuestions } from '../scripts/question-data.mjs';

const writtenModules = ['abstraction', 'reasoning', 'decision', 'articulation'];
const topicTasks = {
  symbol: '给出一列完整的可见符号，让读者数指定符号出现几次。答案和干扰项用数字。',
  check: '交代明确的格式或核验规则，让读者选符合规则的一项。',
  pattern: '提供多个例子，让读者选出它们共有的规律。',
  gist: '提供一小段信息，让读者选择准确概括。',
  relation: '给出关系或顺序线索，让读者推导唯一结论。',
  experiment: '给出观察或假说，让读者选择可区分解释的验证方法。',
  budget: '给出预算与几种资源用途，让读者选满足限制的最优方案。',
  priority: '给出明确的优先规则和约束，让读者选先做的事项。',
  sequence: '给出步骤和先后限制，让读者选正确顺序。',
  summary: '给出读者、目标与原信息，让读者选最清楚准确的表达。',
};

export function generationOptions() {
  return Object.entries(moduleTypes).filter(([id]) => id !== 'memory').map(([id, topics]) => ({
    id, name: moduleInfo[id][0], written: writtenModules.includes(id),
    topics: Object.entries(topics).map(([id, [name]]) => ({ id, name })),
  }));
}

export async function makeDraft({ format, module, type, difficulty, count }, generate) {
  const target = generationOptions().find(option => option.id === module);
  if (!target || ![2, 3].includes(difficulty) || !Number.isInteger(count) || count < 1 || count > 6 ||
    (format === 'objective' ? !target.topics.some(topic => topic.id === type) : format !== 'written' || !target.written)) {
    throw new Error('请选择有效的模块、题型、难度及 1–6 道题。');
  }
  const topic = target.topics.find(topic => topic.id === type)?.name;
  const schema = format === 'objective'
    ? { prompt: '题面', answer: '唯一正确选项', distractors: ['不同的错误项', '不同的错误项', '不同的错误项'], explanation: '解释并核对答案' }
    : { domain: '行业', title: '标题', context: '场景背景', prompt: '具体作答要求', reference: '参考答案', checklist: ['要点一', '要点二', '要点三'] };
  const prompts = new Set();
  const questions = [];
  while (questions.length < count) {
    const size = Math.min(2, count - questions.length);
    const messages = [
      { role: 'system', content: '你为 Neuron Gym 生成简体中文认知练习草稿。题意清晰，自包含，条件和数字彼此一致。客观题必须只有一个正确答案。题面不要包含选项或 A/B/C/D 标签，应用会随机排列选项。用生活化场景，避免依赖实时资讯。只输出 JSON 对象，顶层键 items。' },
      { role: 'user', content: JSON.stringify({
        module: target.name, type: format === 'objective' ? topic : '文字训练',
        difficulty: difficulty === 2 ? '正常，条件清楚' : '加强，多个条件或分步推理',
        count: size, task: format === 'objective' ? topicTasks[type] : '写一份具体案例，交代背景并要求读者用自己的话作答。',
        exampleFields: schema, avoidPrompts: [...prompts],
      }) },
    ];
    const raw = await generate(messages);
    let parsed;
    try { parsed = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, '')); }
    catch { throw new Error('模型输出不是有效题库数据，请重试。'); }
    if (!Array.isArray(parsed?.items) || parsed.items.length !== size) throw new Error('模型返回的题量不符，请重试。');
    const batch = validateQuestions(parsed.items.map(item => ({
      ...item, id: 'ai-' + randomUUID(), format, module, difficulty, ...(format === 'objective' ? { type } : {}),
    })));
    for (const item of batch) {
      if (prompts.has(item.prompt)) throw new Error('生成批次含重复题面，请重试。');
      prompts.add(item.prompt);
      questions.push(item);
    }
  }
  return questions;
}

export async function withLocalGenerator(cwd, operation) {
  const port = 8796;
  const key = randomUUID();
  const child = spawn('npx', ['--yes', '--package=node@22', '--package=wrangler@4.173.1', '--',
    'wrangler', 'dev', '--config', 'wrangler.generator.jsonc', '--ip', '127.0.0.1', '--port', String(port),
    '--var', 'ADMIN_GENERATOR_KEY:' + key], { cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  const base = 'http://127.0.0.1:' + port;
  const authorization = 'Bearer ' + key;
  child.stdout.resume();
  child.stderr.resume();
  let stopped = false;
  child.once('error', () => { stopped = true; });
  child.once('exit', () => { stopped = true; });
  try {
    let ready = false;
    const deadline = Date.now() + 45000;
    while (!stopped && Date.now() < deadline) {
      const probe = await fetch(base + '/health', {
        headers: { Authorization: authorization }, signal: AbortSignal.timeout(1000),
      }).catch(() => null);
      if (probe?.status === 204) { ready = true; break; }
      await delay(400);
    }
    if (!ready) throw new Error('Cloudflare 出题服务未启动，请检查本机 Wrangler 授权或端口。');
    return await operation(async messages => {
      const response = await fetch(base + '/generate', {
        method: 'POST', signal: AbortSignal.timeout(60000),
        headers: { Authorization: authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages }),
      });
      if (!response.ok) throw new Error('Cloudflare 暂时无法出题，请稍后重试。');
      const { text } = await response.json();
      if (typeof text !== 'string') throw new Error('AI 没有返回题目，请重试。');
      return text;
    });
  } finally {
    if (child.pid) {
      try { process.kill(-child.pid, 'SIGTERM'); } catch { /* Already stopped. */ }
    }
  }
}
