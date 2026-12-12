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
