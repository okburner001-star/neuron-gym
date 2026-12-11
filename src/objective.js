import { bank, bankVersion } from './bank.js';

const generatedVersion = 'templates.1';

function symbol(high, draw) {
  const size = high ? 8 : 6;
  const target = draw(0, 3);
  const alphabet = high ? ['◆', '◇', '◈', '◊'] : ['○', '△', '□', '◆'];
  const count = draw(1, 4);
  const rows = Array.from({ length: size }, (_, index) =>
    alphabet[index < count ? target : (target + draw(1, 3)) % 4]);
  for (let index = rows.length - 1; index > 0; index--) {
    const other = draw(0, index);
    [rows[index], rows[other]] = [rows[other], rows[index]];
  }
  return {
    expression: `数出下面有几个「${alphabet[target]}」：\n${rows.join('　')}`,
    answer: String(count), distractors: [1, 2, 3, 4].filter(number => number !== count).map(String),
    explanation: `逐个比对目标符号 ${alphabet[target]}，共出现 ${count} 次。`,
  };
}

function pattern(high, draw) {
  const divisor = draw(3, high ? 9 : 6);
  const offset = high ? draw(1, divisor - 1) : 0;
  const start = draw(2, 5);
  const numbers = [start, start + 2, start + 5].map(multiplier => multiplier * divisor + offset);
  const rule = remainder => remainder ? `除以 ${divisor} 余 ${remainder}` : `能被 ${divisor} 整除`;
  const distractors = [rule((offset + 1) % divisor), rule((offset + 2) % divisor), '都是连续整数'];
  return {
    expression: `${numbers.join('、')} 三个数都符合哪一条规则？`,
    answer: rule(offset), distractors,
    explanation: `这三个数分别除以 ${divisor}，余数都是 ${offset}。`,
  };
}

function relation(high, draw) {
  const names = ['小林', '小周', '小陈', '小李'];
  const rotation = draw(0, 3);
  const [a, b, c, d] = names.slice(rotation).concat(names.slice(0, rotation));
  return high ? {
    expression: `${a}比${b}早到，${c}比${d}晚到，${b}比${d}早到。谁倒数第二到？`,
    answer: d, distractors: [a, b, c],
    explanation: `从早到晚是 ${a}、${b}、${d}、${c}。`,
  } : {
    expression: `${a}比${b}早到，${b}比${c}晚到，${c}比${a}早到。谁最晚到？`,
    answer: b, distractors: [a, c, '无法判断'],
    explanation: `从早到晚是 ${c}、${a}、${b}。`,
  };
}

function budget(high, draw) {
  const cap = draw(24, 40);
  const low = cap - draw(4, 9);
  const mid = cap - draw(1, 3);
  const fee = high ? draw(2, 6) : 0;
  const quota = draw(9, 15);
  const offer = (cost, gain) => `${cost} 元，得 ${gain} 分`;
  const answer = offer(mid, quota + 3);
  const distractors = [offer(low, quota), offer(cap + 1, quota + 6), offer(low, quota - 2)];
  return {
    expression: `预算为 ${cap + fee} 元，${high ? `所有方案另收 ${fee} 元手续费，` : ''}只能选一个方案。不超预算时，哪个方案得分最高？`,
    answer, distractors,
    explanation: `${high ? `扣除手续费后可用于方案的金额为 ${cap} 元。` : ''}可行方案中，${mid} 元的方案得分最高，为 ${quota + 3} 分。`,
  };
}

const procedures = [
  ['寄送包裹', '称重', '填写运单', '贴单', '交寄'],
  ['发布公告', '整理资料', '起草文案', '审核文案', '发布'],
  ['提交表格', '收集资料', '填写表格', '复核信息', '提交'],
  ['借阅图书', '查书目', '找到图书', '办理借阅', '取走图书'],
];

function sequence(high, draw) {
  const [topic, a, b, c, d] = procedures[draw(0, procedures.length - 1)];
  const order = high ? [a, b, c, d] : [a, b, c];
  const format = steps => steps.join(' → ');
  const [first, second, third, fourth] = order;
  const prompts = high
    ? `${topic}说明：${third}后才能${fourth}；${first}是第一步；必须先${second}再${third}。哪项顺序正确？`
    : `${topic}说明：先${first}，${third}之前要${second}。哪项顺序正确？`;
  const tail = high ? [fourth] : [];
  return {
    expression: prompts, answer: format(order),
    distractors: [
      format([second, first, third, ...tail]),
      format([first, third, second, ...tail]),
      format(high ? [first, second, fourth, third] : [third, first, second]),
    ],
    explanation: `按先后条件排列应为 ${format(order)}。`,
  };
}

const generators = { symbol, pattern, relation, budget, sequence };

function shuffle(choices, draw) {
  for (let index = choices.length - 1; index > 0; index--) {
    const target = draw(0, index);
    [choices[index], choices[target]] = [choices[target], choices[index]];
  }
  return choices;
}

export function objectiveQuestion(type, difficulty, draw, previous) {
  const entries = bank[type];
  let item;
  if (entries) {
    const eligible = entries.filter(entry => entry[1] === difficulty && entry[2] !== previous);
    const [id, , expression, answer, distractors, explanation] = eligible[draw(0, eligible.length - 1)];
    item = { id, expression, answer, distractors, explanation, contentVersion: bankVersion };
  } else {
    item = { id: type, contentVersion: generatedVersion, ...generators[type](difficulty === 3, draw) };
  }
  const { answer, distractors, ...prompt } = item;
  const options = shuffle([answer, ...distractors], draw);
  return { ...prompt, type, difficulty, options, value: options.indexOf(answer), rule: 'choice.1' };
}
