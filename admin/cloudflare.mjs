import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

export const publicUrl = 'https://neuron-gym.zz22.workers.dev/';
const releaseUrl = new URL('src/written-release.js', publicUrl);
const exec = promisify(execFile);

export async function inspectPublicRelease() {
  const response = await fetch(releaseUrl, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('暂时无法读取公网题库版本。');
  const source = await response.text();
  const version = source.match(/^export const activeRelease = ["'](builtin|[a-f0-9]{64})["'];/m)?.[1];
  if (!version) throw new Error('公网题库版本无法识别。');
  return { version, source };
}

export async function publishToCloudflare(cwd) {
  const expected = await readFile(new URL('../src/written-release.js', import.meta.url), 'utf8');
  try {
    await exec(process.execPath, ['build.mjs'], { cwd, timeout: 30000 });
  } catch {
    throw new Error('构建失败。公网发布尚未开始。');
  }
  let output;
  try {
    ({ stdout: output } = await exec('npx', ['--yes', '--package=node@22', '--package=wrangler@4.173.1',
      '--', 'wrangler', 'deploy'], { cwd, timeout: 180000, maxBuffer: 1024 * 1024 }));
  } catch (error) {
    if (/authenticat|wrangler login/i.test(error.stderr + error.stdout)) {
      throw new Error('Cloudflare 授权已失效。请重新授权后再部署。');
    }
    throw new Error('Cloudflare 部署未能确认。请先核对公网版本，再重试。');
  }
  const deployment = output.match(/Current Version ID:\s*([a-f0-9-]+)/i)?.[1] ?? null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const live = await inspectPublicRelease().catch(() => null);
    if (live?.source === expected) return { version: live.version, deployment, url: publicUrl };
    if (attempt < 4) await delay(1500);
  }
  throw new Error('Cloudflare 已接受部署，但公网版本尚未核对成功。请刷新公网状态。');
}
