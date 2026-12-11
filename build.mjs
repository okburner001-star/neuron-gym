import { cp, mkdir } from 'node:fs/promises';

const output = new URL('./dist/', import.meta.url);
await mkdir(output, { recursive: true });
await Promise.all([
  cp(new URL('./index.html', import.meta.url), new URL('index.html', output)),
  cp(new URL('./src/', import.meta.url), new URL('src/', output), { recursive: true }),
]);
