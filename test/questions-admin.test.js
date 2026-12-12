import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseQuestionCsv } from '../scripts/question-data.mjs';

test('CSV supports quoted commas, line breaks and escaped quotes', () => {
  const csv = 'id,module,difficulty,domain,title,context,prompt,reference,checklist\r\n' +
    'import-1,reasoning,2,生活,"先后,顺序","第一行\n第二行","他说""好""",答案,一|二|三';
  const [item] = parseQuestionCsv(csv);
  assert.equal(item.context, '第一行\n第二行');
  assert.equal(item.prompt, '他说"好"');
  assert.deepEqual(item.checklist, ['一', '二', '三']);
  assert.throws(() => parseQuestionCsv(csv + '\n"unfinished'), /引号/);
});

test('import, verify approval, publish, and roll back using an isolated project', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'ng-questions-'));
  t.after(() => rm(cwd, { force: true, recursive: true }));
  await Promise.all(['src', 'scripts'].map(dir => cp(new URL('../' + dir, import.meta.url), join(cwd, dir), { recursive: true })));
  await writeFile(join(cwd, 'package.json'), '{"type":"module"}');
  const run = (...args) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
  const cli = (...args) => run('scripts/questions.mjs', ...args);
  const item = { id: 'import-1', module: 'decision', difficulty: 2, domain: '商业', title: '试点安排',
    context: '一家小店想试营业。', prompt: '写出试点安排。', reference: '先选择一个时段。', checklist: ['时间', '人手', '反馈'] };
  await writeFile(join(cwd, 'batch.json'), JSON.stringify([item]));
  const imported = cli('import', 'batch.json');
  assert.equal(imported.status, 0, imported.stderr);
  const id = imported.stdout.match(/[a-f0-9]{64}/)[0];
  assert.equal(cli('publish', id).status, 1);
  assert.match(cli('review', id).stdout, /试点安排/);
  assert.equal(cli('approve', id).status, 0);
  assert.equal(cli('publish', id).status, 0);
  const count = () => run('--input-type=module', '-e',
    "import { writtenBank, writtenContext } from './src/written.js'; console.log(writtenBank.decision.length, writtenContext({id:'import-1'}))").stdout.trim();
  assert.equal(count(), '13 一家小店想试营业。');
  assert.equal(cli('import', 'batch.json').status, 1);
  assert.equal(cli('rollback', 'builtin').status, 0);
  assert.equal(count(), '12');
});
