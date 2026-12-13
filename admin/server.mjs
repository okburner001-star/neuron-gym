import { generationOptions, makeDraft, withLocalGenerator } from './generate.mjs';
import { execFile } from 'node:child_process';
import { readFile, readdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { inspectPublicRelease, publishToCloudflare, publicUrl } from './cloudflare.mjs';

const exec = promisify(execFile);
const cwd = fileURLToPath(new URL('../', import.meta.url));
const drafts = new URL('../.question-drafts/', import.meta.url);
const assets = new Map([
  ['/admin', ['index.html', 'text/html']],
  ['/admin/app.js', ['app.js', 'text/javascript']],
  ['/admin/styles.css', ['styles.css', 'text/css']],
]);
const run = async (...args) => (await exec(process.execPath, ['scripts/questions.mjs', ...args], {
  cwd, timeout: 10000, maxBuffer: 8 * 1024 * 1024,
})).stdout.trim();

async function state() {
  const names = await readdir(drafts).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const [current, ...versions] = (await run('list')).split('\n');
  return {
    generation: generationOptions(),
    active: current.split(' ').at(-1), versions,
    drafts: names.filter(name => /^[a-f0-9]{64}\.json$/.test(name)).map(name => ({
      id: name.slice(0, -5), approved: names.includes(name.replace('.json', '.approved')),
    })),
  };
}

async function body(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 6 * 1024 * 1024) throw new Error('文件超过 6 MB');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function importFile({ format, source }) {
  if (!['csv', 'json'].includes(format) || typeof source !== 'string') throw new Error('请选择 CSV 或 JSON 文件');
  const folder = await mkdtemp(join(tmpdir(), 'neuron-bank-'));
  try {
    const file = join(folder, 'draft.' + format);
    await writeFile(file, source);
    const message = await run('import', file);
    return { message, id: message.match(/[a-f0-9]{64}$/)?.[0] };
  } finally { await rm(folder, { recursive: true, force: true }); }
}

let queue = Promise.resolve();
async function action({ command, id, ...data }) {
  if (command === 'import') return importFile(data);
  if (command === 'generate') {
    const items = await withLocalGenerator(cwd, generate => makeDraft(data, generate));
    return importFile({ format: 'json', source: JSON.stringify(items) });
  }
  if (command === 'public-status') {
    const live = await inspectPublicRelease();
    return { version: live?.version ?? null, url: publicUrl };
  }
  if (command === 'deploy-current') {
    const current = await state();
    if (current.active !== id) throw new Error('本机版本已经变化，请刷新页面后重新选择。');
    return publishToCloudflare(cwd);
  }
  if (command === 'publish-public' || command === 'rollback-public') {
    const operation = command === 'publish-public' ? 'publish' : 'rollback';
    if (!(/^[a-f0-9]{64}$/.test(id ?? '') || (operation === 'rollback' && id === 'builtin'))) {
      throw new Error('草稿或版本无效。');
    }
    await run(operation, id);
    return publishToCloudflare(cwd);
  }
  if (!['review', 'approve', 'publish', 'rollback'].includes(command) ||
    !(/^[a-f0-9]{64}$/.test(id ?? '') || (command === 'rollback' && id === 'builtin'))) {
    throw new Error('未知操作或版本');
  }
  const output = await run(command, id);
  return command === 'review' ? { items: JSON.parse(output) } : { message: output };
}

export async function serveAdmin(request, response, path) {
  if (path !== '/admin/api' && !assets.has(path)) return false;
  const headers = {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  };
  if (assets.has(path) && request.method === 'GET') {
    const [file, type] = assets.get(path);
    response.writeHead(200, { ...headers, 'Content-Type': type + '; charset=utf-8' });
    response.end(await readFile(new URL(file, import.meta.url)));
    return true;
  }
  const json = (status, data) => {
    response.writeHead(status, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(data));
  };
  if (path !== '/admin/api') { json(405, { error: '操作不支持' }); return true; }
  try {
    if (request.method === 'GET') json(200, await state());
    else if (request.method === 'POST' && request.headers.origin === 'http://' + request.headers.host &&
      request.headers['content-type'] === 'application/json') {
      const data = await body(request);
      const result = queue.then(() => action(data));
      queue = result.catch(() => {});
      json(200, await result);
    } else json(403, { error: '请求来源无效' });
  } catch (error) {
    json(400, { error: String(error.stderr?.trim() || error.message || '操作失败。').slice(0, 700) });
  }
  return true;
}
