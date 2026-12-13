import { leastRecentlySeen } from './content.js';
import { bank, bankVersion, importedBank } from './bank.js';

import { activeRelease } from './written-release.js';

const generatedVersion = 'templates.2';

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
    expression: `下面这行里有几个「${alphabet[target]}」？\n${rows.join('　')}`,
    answer: String(count), distractors: [1, 2, 3, 4].filter(number => number !== count).map(String),
    explanation: `从左往右数，${alphabet[target]} 一共出现了 ${count} 次。`,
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
    expression: `看看 ${numbers.join('、')}。哪条规则对这三个数都成立？`,
    answer: rule(offset), distractors,
    explanation: `这三个数分别除以 ${divisor}，余数都是 ${offset}。`,
  };
}

function relation(high, draw) {
  const names = ['小林', '小周', '小陈', '小李'];
  const rotation = draw(0, 3);
  const [a, b, c, d] = names.slice(rotation).concat(names.slice(0, rotation));
  return high ? {
    expression: `四个人先后到场。${a}比${b}早，${c}比${d}晚。${b}到的时候，${d}还没到。倒数第二个到的是谁？`,
    answer: d, distractors: [a, b, c],
    explanation: `从早到晚是 ${a}、${b}、${d}、${c}。`,
  } : {
    expression: `${a}比${b}先到。${c}不仅比${b}早，也比${a}早。三个人里谁最后到？`,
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
    expression: `你有 ${cap + fee} 元，只能选一个方案。${high ? `选哪个都要另付 ${fee} 元手续费。` : ''}钱要够用，还要尽量多得分。你选哪个？`,
    answer, distractors,
    explanation: `${high ? `扣除手续费后可用于方案的金额为 ${cap} 元。` : ''}在付得起的方案里，${mid} 元这项得分最高，有 ${quota + 3} 分。`,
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
    ? `你在写一份${topic}的指南。第一步是${first}。${third}之前要先${second}，做完${third}才能${fourth}。步骤该怎么排？`
    : `你在写一份${topic}的指南。第一步是${first}，${third}之前要先${second}。步骤该怎么排？`;
  const tail = high ? [fourth] : [];
  return {
    expression: prompts, answer: format(order),
    distractors: [
      format([second, first, third, ...tail]),
      format([first, third, second, ...tail]),
      format(high ? [first, second, fourth, third] : [third, first, second]),
    ],
    explanation: `按这些条件，顺序是 ${format(order)}。`,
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

export function objectiveQuestion(type, difficulty, draw, previous, attempts = []) {
  const entries = bank[type] ?? [];
  const eligible = entries.filter(entry => entry[1] === difficulty && entry[2] !== previous);
  const recent = attempts.slice(-12).map(attempt => attempt.id);
  // Generated topics retain a generated fallback once their imported items were seen recently.
  const pool = leastRecentlySeen(generators[type] ? eligible.filter(entry => !recent.includes(entry[0])) : eligible,
    attempts, entry => entry[0]);
  let item;
  if (pool.length) {
    const [id, , expression, answer, distractors, explanation] = pool[draw(0, pool.length - 1)];
    const version = importedBank[type]?.some(entry => entry.id === id) ? bankVersion + '+' + activeRelease : bankVersion;
    item = { id, expression, answer, distractors, explanation, contentVersion: version };
  } else {
    item = { id: type, contentVersion: generatedVersion, ...generators[type](difficulty === 3, draw) };
  }
  const { answer, distractors, ...prompt } = item;
  const options = shuffle([answer, ...distractors], draw);
  return { ...prompt, type, difficulty, options, value: options.indexOf(answer), rule: 'choice.1' };
}
