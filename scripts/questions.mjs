import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { activeRelease, releases } from '../src/written-release.js';
import { builtinBank } from '../src/bank.js';
import { moduleTypes } from '../src/content.js';
import { builtinWrittenBank } from '../src/written.js';
import { parseQuestionCsv, validateQuestions } from './question-data.mjs';

const [command, arg] = process.argv.slice(2);
const staging = new URL('../.question-drafts/', import.meta.url);
const releaseFile = new URL('../src/written-release.js', import.meta.url);
const builtinIds = [
  ...Object.values(builtinWrittenBank).flat().map(row => row[0]),
  ...Object.values(builtinBank).flat().map(row => row[0]),
  ...Object.values(moduleTypes).flatMap(Object.keys),
];
const active = releases[activeRelease] ?? [];
const reserved = [...builtinIds, ...Object.values(releases).flat().map(item => item.id)];
const digest = items => createHash('sha256').update(JSON.stringify(items)).digest('hex');
const filename = (id, suffix) => {
  if (!/^[a-f0-9]{64}$/.test(id ?? '')) throw new Error('需要完整的草稿 ID');
  return new URL(id + suffix, staging);
};
async function setRelease(id, entries) {
  const temporary = new URL('.written-release-' + randomUUID() + '.tmp', releaseFile);
  await writeFile(temporary, `export const activeRelease = ${JSON.stringify(id)};\nexport const releases = ${JSON.stringify(entries, null, 2)};\n`);
  await rename(temporary, releaseFile);
  console.log('当前题库版本', id);
}

try {
  if (command === 'import') {
    if (!/\.(json|csv)$/i.test(arg ?? '')) throw new Error('请选择 JSON 或 CSV 文件');
    const source = (await readFile(arg, 'utf8')).replace(/^\uFEFF/, '');
    const items = validateQuestions(/\.csv$/i.test(arg) ? parseQuestionCsv(source) : JSON.parse(source), reserved);
    const id = digest(items);
    await mkdir(staging, { recursive: true });
    await writeFile(filename(id, '.json'), JSON.stringify(items, null, 2) + '\n');
    console.log(`已导入 ${items.length} 道草稿题。草稿 ID ${id}`);
  } else if (command === 'review' || command === 'approve' || command === 'publish') {
    const items = validateQuestions(JSON.parse(await readFile(filename(arg, '.json'), 'utf8')), command === 'review' ? builtinIds : reserved);
    if (digest(items) !== arg) throw new Error('草稿内容已变化，请重新导入审核');
    if (command === 'review') console.log(JSON.stringify(items, null, 2));
    else if (command === 'approve') {
      await writeFile(filename(arg, '.approved'), arg);
      console.log('已批准该版本草稿');
    } else {
      if (await readFile(filename(arg, '.approved'), 'utf8') !== arg) throw new Error('请先批准该草稿');
      const combined = [...active, ...items];
      const id = digest(combined);
      await setRelease(id, { ...releases, [id]: combined });
    }
  } else if (command === 'rollback') {
    if (arg !== 'builtin' && !Object.hasOwn(releases, arg)) throw new Error('发布版本不存在');
    await setRelease(arg, releases);
  } else if (command === 'list') {
    console.log('当前版本', activeRelease);
    console.log(['builtin', ...Object.keys(releases)].join('\n'));
  } else throw new Error('用法：npm run questions -- import|review|approve|publish|rollback|list [文件或版本]');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
