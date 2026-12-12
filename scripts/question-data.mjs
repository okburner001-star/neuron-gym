const fields = ['id', 'module', 'difficulty', 'domain', 'title', 'context', 'prompt', 'reference', 'checklist'];
const modules = ['abstraction', 'reasoning', 'decision', 'articulation'];
const textFields = { domain: 80, title: 120, context: 1200, prompt: 2400, reference: 4000 };

export function parseQuestionCsv(source) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let closed = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') { quoted = false; closed = true; }
      else field += char;
    } else if (char === ',' || char === '\n' || char === '\r') {
      row.push(field);
      field = '';
      closed = false;
      if (char !== ',') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (char === '\r' && source[i + 1] === '\n') i++;
      }
    } else if (char === '"' && !field && !closed) quoted = true;
    else if (closed || char === '"') throw new Error('CSV 引号格式有误');
    else field += char;
  }
  if (quoted) throw new Error('CSV 字段的引号未闭合');
  if (row.length || field) rows.push([...row, field]);
  const headers = rows.shift();
  if (!headers || headers.length !== fields.length || !fields.every(field => headers.includes(field))) {
    throw new Error('CSV 表头应包含：' + fields.join(', '));
  }
  return rows.map((cells, i) => {
    if (cells.length !== headers.length) throw new Error(`CSV 数据行 ${i + 1} 的列数有误`);
    const value = Object.fromEntries(headers.map((header, i) => [header, cells[i]]));
    value.difficulty = Number(value.difficulty);
    value.checklist = value.checklist.split('|');
    return value;
  });
}

export function validateQuestions(items, reserved = []) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 500) throw new Error('请提供 1–500 道题的数组');
  const ids = new Set(reserved);
  return items.map((item, index) => {
    const fail = field => { throw new Error(`第 ${index + 1} 道题的 ${field} 无效`); };
    if (!item || typeof item !== 'object') fail('题目');
    const { id, module, difficulty, checklist } = item;
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(id) || ids.has(id)) fail('ID（格式错误或已存在）');
    if (!modules.includes(module)) fail('模块');
    if (![2, 3].includes(difficulty)) fail('难度');
    const clean = { id, module, difficulty };
    for (const [field, max] of Object.entries(textFields)) {
      if (typeof item[field] !== 'string' || !item[field].trim() || item[field].length > max) fail(field);
      clean[field] = item[field].trim();
    }
    if (!Array.isArray(checklist) || checklist.length < 3 || checklist.length > 6 ||
      !checklist.every(point => typeof point === 'string' && point.trim() && point.length <= 160)) fail('自评要点');
    ids.add(id);
    return { ...clean, checklist: checklist.map(point => point.trim()) };
  });
}
