import { operations } from './content.js';

function arithmetic(type, high, available, draw) {
  const number = () => high ? draw(100, 999) : draw(10, 99);
  if (type === 'divide') {
    const additive = available.filter(operation => operation === 'add' || operation === 'subtract');
    if (additive.length) {
      const divisor = high ? draw(100, 145) : draw(10, 19);
      const quotient = draw(2, Math.floor((high ? 999 : 99) / divisor));
      const first = additive[0];
      const second = additive.at(-1);
      const c = number();
      const d = number();
      const value = quotient + (first === 'add' ? c : -c) + (second === 'add' ? d : -d);
      return {
        expression: `${divisor * quotient} ÷ ${divisor} ${operations[first][1]} ${c} ${operations[second][1]} ${d}`,
        value,
      };
    }

    // Construct two exact divisions whose quotients also divide exactly.
    const scale = draw(2, 3);
    const value = draw(2, Math.floor(9 / scale));
    const divisor = high ? draw(100, Math.floor(999 / (scale * value)))
      : draw(10, Math.floor(99 / (scale * value)));
    const denominator = high ? draw(120, 250) : draw(13, 30);
    return {
      expression: `(${divisor * scale * value} ÷ ${divisor}) ÷ (${denominator * scale} ÷ ${denominator})`,
      value,
    };
  }
  const a = number();
  if (type === 'multiply') {
    const b = draw(10, high ? 99 : 29);
    const c = number();
    const d = number();
    const product = a * b;
    if (available.includes('add') && available.includes('subtract')) {
      return { expression: `${a} × ${b} + ${c} − ${d}`, value: product + c - d };
    }
    if (available.includes('add')) {
      return { expression: `${a} × ${b} + ${c} + ${d}`, value: product + c + d };
    }
    if (available.includes('subtract')) {
      return { expression: `${a} × ${b} − ${c} − ${d}`, value: product - c - d };
    }
    const factor = draw(10, high ? 19 : 13);
    return { expression: `${a} × ${b} × 10 × ${factor}`, value: product * 10 * factor };
  }
  const numbers = [number(), number(), number()];
  let expression = String(a);
  let value = a;
  numbers.forEach((operand, index) => {
    const mixed = index > 0 && available.includes('add') && available.includes('subtract');
    const operation = mixed ? draw(0, 1) ? 'add' : 'subtract' : type;
    expression += ` ${operations[operation][1]} ${operand}`;
    value += operation === 'add' ? operand : -operand;
  });
  return { expression, value };
}

function equation(high, draw) {
  const coefficient = draw(12, 29);
  const value = high ? draw(11, 29) : draw(2, 5);
  if (high) {
    const shift = draw(11, 24);
    const rightCoefficient = draw(4, coefficient - 4);
    const right = (coefficient - rightCoefficient) * value + coefficient * shift;
    return {
      expression: `${coefficient}(x + ${shift}) = ${rightCoefficient}x + ${right}`,
      instruction: '求未知数 x',
      value,
      explanation: `展开括号并移项：(${coefficient} − ${rightCoefficient})x = ${right} − ${coefficient} × ${shift}，所以 x = ${value}。`,
    };
  }
  const offset = draw(10, 39);
  const shift = draw(10, 29);
  const right = coefficient * value + offset - shift;
  return {
    expression: `${coefficient}x + ${offset} = ${right} + ${shift}`,
    instruction: '求未知数 x',
    value,
    explanation: `x = (${right} + ${shift} − ${offset}) ÷ ${coefficient} = ${value}`,
  };
}

function angle(high, draw) {
  const a = draw(35, 75);
  const b = draw(25, 65);
  if (high) {
    const offset = draw(12, 35);
    const value = a + b - offset;
    return {
      expression: `三角形的一个外角为 (x + ${offset})°，与它不相邻的两个内角分别为 ${a}° 和 ${b}°。求 x。`,
      value, unit: '°',
      explanation: `外角等于两个不相邻内角之和，x = ${a} + ${b} − ${offset} = ${value}。`,
    };
  }
  const value = 180 - a - b;
  return {
    expression: `三角形的两个内角分别为 ${a}° 和 ${b}°，第三个内角是多少度？`,
    value, unit: '°',
    explanation: `三角形内角和为 180°，180 − ${a} − ${b} = ${value}。`,
  };
}

function area(high, draw) {
  const base = high ? draw(48, 96) : draw(12, 37);
  const height = 2 * draw(6, high ? 24 : 14);
  if (high) {
    const top = draw(12, 47);
    const side = draw(4, 9);
    const value = (base + top) * height / 2 - side ** 2;
    return {
      expression: `梯形上底 ${top} cm、下底 ${base} cm、高 ${height} cm，内部挖去一个边长 ${side} cm 的正方形。剩余面积是多少？`,
      value, unit: 'cm²',
      explanation: `(${top} + ${base}) × ${height} ÷ 2 − ${side} × ${side} = ${value} cm²。`,
    };
  }
  const value = base * height / 2;
  return {
    expression: `三角形的底为 ${base} cm，高为 ${height} cm。面积是多少？`,
    value, unit: 'cm²',
    explanation: `${base} × ${height} ÷ 2 = ${value} cm²。`,
  };
}

function physics(high, draw) {
  const speed = draw(12, 28);
  const time = high ? 2 * draw(5, 17) : draw(10, 35);
  if (high) {
    const acceleration = draw(2, 6);
    const value = speed * time + acceleration * time ** 2 / 2;
    return {
      expression: `物体初速度为 ${speed} m/s，沿直线同向匀加速，加速度为 ${acceleration} m/s²。经过 ${time} 秒，行进了多少米？`,
      value, unit: 'm',
      explanation: `s = v₀t + at² ÷ 2 = ${speed} × ${time} + ${acceleration} × ${time}² ÷ 2。`,
    };
  }
  const value = speed * time;
  return {
    expression: `小车以 ${speed} m/s 的速度匀速行驶 ${time} 秒，行进了多少米？`,
    value, unit: 'm',
    explanation: `路程 = 速度 × 时间，${speed} × ${time} = ${value} m。`,
  };
}

const generators = { equation, angle, area, physics };
export function generateQuestion(type, difficulty, available, draw) {
  const generator = generators[type];
  const high = difficulty === 3;
  const question = generator ? generator(high, draw) : arithmetic(type, high, available, draw);
  return { type, difficulty, ...question };
}

export function memoryQuestion(type, difficulty, available, draw) {
  const high = difficulty === 3;
  const base = { id: type, contentVersion: 'templates.1', type, difficulty };
  if (type === 'reverse') {
    const length = high ? 6 : 4;
    const digits = Array.from({ length }, () => draw(0, 9));
    return {
      ...base, rule: 'digits.1', expression: digits.join(' '),
      value: digits.reverse().join(''), previewMs: high ? 5000 : 4000,
      explanation: '从最后一位开始，按相反的顺序输入全部数字。',
    };
  }
  if (type === 'percent') {
    const whole = 20 * (high ? draw(15, 49) : draw(2, 4));
    const percent = 5 * draw(3, 16);
    const value = whole * percent / 100;
    return {
      ...base, rule: 'integer.1', expression: `${whole} 的 ${percent}% 是多少？`,
      instruction: '计算百分比', value,
      explanation: `${whole} × ${percent} ÷ 100 = ${value}。`,
    };
  }
  return { ...base, rule: 'integer.1', ...generateQuestion(type, difficulty, available, draw) };
}
