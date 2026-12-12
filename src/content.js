export const modules = [
  ['工作记忆', '口算、比例和倒序记忆', 'memory', 'blue'],
  ['细节识别', '符号搜索与规则核验', 'precision', 'mint'],
  ['抽象归纳', '共同规律与信息归纳', 'abstraction', 'violet'],
  ['逻辑推理', '关系推导与假设验证', 'reasoning', 'amber'],
  ['决策能力', '资源分配与优先级判断', 'decision', 'sky'],
  ['表达能力', '结构排序与核心表达', 'articulation', 'rose'],
];

export const trainingPrinciples = {
  memory: '暂存并更新数字，练习工作记忆中的保持与操作。',
  precision: '在干扰中查找差异，练习选择性注意和错误监控。',
  abstraction: '提取共同特征与主干，练习把复杂信息压缩成规则。',
  reasoning: '把结论和证据对应起来，练习推导与检验假设。',
  decision: '比较约束、收益和代价，练习权衡与调整方案。',
  articulation: '按听众组织信息与措辞，练习表达的连贯性。',
};

export const specialtyNotes = {
  memory: '做口算时，先记住中间结果，再接着算。倒背数字时，要记住同一串数，还要调换顺序。这两步都会用到工作记忆。',
  precision: '在一排相似的符号里找目标，或按规则核对编号。选择性注意帮你盯住要找的特征，略过旁边的干扰。',
  abstraction: '给物品分类，或从一段话里选出大意。比较几个例子时，大脑要抓住它们共有的特点，放下只在个别例子里出现的细节。',
  reasoning: '根据几条线索排出到场顺序，或挑出能验证猜想的实验。推理时要同时记住几个条件，再检查结论能否和它们一一对上。',
  decision: '在预算或时间有限时选一个方案。做决定时，大脑要记住目标，比较各个选择的代价，还要排除看似划算却做不到的选项。',
  articulation: '把打乱的步骤排好，或选一句最清楚的通知。组织语言时，既要找到合适的词，也要安排顺序，让读者跟得上。',
  'text-abstraction': '读一份小简报，用自己的话写出重点。把几条信息压成一句话时，要从记忆里提取关键事实，判断哪些细节可以省略。',
  'text-reasoning': '同一件事可能有几种解释。先写下你的猜想，再想什么证据会让你改主意。这会用到认知灵活性，也就是换个角度重新判断的能力。',
  'text-decision': '替店主分配预算，或为团队安排工时。写方案时，你要在脑中预想每个选择的后果，再决定遇到什么情况就换一种做法。',
  'text-articulation': '给家人解释一个概念，或给客户写一条通知。写的时候要记住对方已经知道什么，再从自己的词汇里挑出对方容易懂的说法。',
};

export const moduleInfo = Object.fromEntries(modules.map(entry => [entry[2], entry]));

export const operations = {
  add: ['加法', '+'],
  subtract: ['减法', '−'],
  multiply: ['乘法', '×'],
  divide: ['除法', '÷'],
};

export const applications = {
  equation: ['求未知数', 'x'],
  angle: ['角度', '∠'],
  area: ['面积', 'cm²'],
  physics: ['物理', 'v'],
};
export const recall = {
  percent: ['百分比', '%'],
  reverse: ['倒序记忆', '↶'],
};
export const moduleTypes = {
  memory: { ...operations, ...applications, ...recall },
  precision: { symbol: ['符号搜索', '◎'], check: ['规则核验', '✓'] },
  abstraction: { pattern: ['共同规律', '◇'], gist: ['信息归纳', '≋'] },
  reasoning: { relation: ['关系推导', '↔'], experiment: ['假设验证', '?'] },
  decision: { budget: ['资源分配', '↗'], priority: ['优先级判断', '≻'] },
  articulation: { sequence: ['结构排序', '≡'], summary: ['核心表达', '↳'] },
};
export const questionTypes = Object.assign({}, ...Object.values(moduleTypes));

export const modes = {
  normal: ['正常', '初中 · 两位数、多步运算'],
  intensive: ['加强', '高中 · 三位数、方程与应用'],
  random: ['随机', '混合初中与高中难度'],
};

export const durations = {
  60: '1 分钟',
  180: '3 分钟',
  300: '5 分钟',
  0: '不限时',
};
export const durationOptions = [60, 180, 300, 0];
export const defaults = { types: Object.keys(moduleTypes.memory), mode: 'normal', duration: 180 };

export const choiceModes = {
  normal: ['正常', '单一规则与直接判断'],
  intensive: ['加强', '组合条件与多步判断'],
  random: ['随机', '混合两档难度'],
};

export function settingsFor(module) {
  return module === 'memory' ? defaults : { ...defaults, types: Object.keys(moduleTypes[module]) };
}

export function settingsKey(module) {
  return module === 'memory' ? 'settings' : 'settings:' + module;
}

export function leastRecentlySeen(entries, attempts, key) {
  const last = new Map(attempts.map((answer, index) => [answer.id, index]));
  const oldest = Math.min(...entries.map(entry => last.get(key(entry)) ?? -1));
  return entries.filter(entry => (last.get(key(entry)) ?? -1) === oldest);
}
