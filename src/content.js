export const modules = [
  ['工作记忆', '口算、数字序列与空间记忆', 'memory', 'blue'],
  ['细节识别', '符号搜索与差异识别', 'precision', 'mint'],
  ['抽象归纳', '信息分类与规律识别', 'abstraction', 'violet'],
  ['逻辑推理', '因果关系与假设验证', 'reasoning', 'amber'],
  ['决策能力', '风险评估与优先级判断', 'decision', 'sky'],
  ['表达能力', '即兴表达与观点组织', 'articulation', 'rose'],
];

export const operations = {
  add: ['加法', '+'],
  subtract: ['减法', '−'],
  multiply: ['乘法', '×'],
  divide: ['除法', '÷'],
};

export const modes = {
  normal: ['正常', '按近期表现匹配难度'],
  intensive: ['加强', '提高难度，优先练习易错题型'],
  random: ['随机', '随机组合题型与难度'],
};

export const durations = {
  60: '1 分钟',
  180: '3 分钟',
  300: '5 分钟',
  0: '不限时',
};
export const durationOptions = [60, 180, 300, 0];
export const defaults = { types: Object.keys(operations), mode: 'normal', duration: 180 };
