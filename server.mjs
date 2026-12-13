import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { serveAdmin } from './admin/server.mjs';

const pages = new Map([
  ['/manifest.webmanifest', ['manifest.webmanifest', 'application/manifest+json']],
  ['/', ['index.html', 'text/html']],
  ['/src/analytics.js', ['src/analytics.js', 'text/javascript']],
  ['/src/app.js', ['src/app.js', 'text/javascript']],
  ['/src/profile.js', ['src/profile.js', 'text/javascript']],
  ['/src/session.js', ['src/session.js', 'text/javascript']],
  ['/src/storage.js', ['src/storage.js', 'text/javascript']],
  ['/src/components.js', ['src/components.js', 'text/javascript']],
  ['/src/questions.js', ['src/questions.js', 'text/javascript']],
  ['/src/bank.js', ['src/bank.js', 'text/javascript']],
  ['/src/objective.js', ['src/objective.js', 'text/javascript']],
  ['/src/written-release.js', ['src/written-release.js', 'text/javascript']],
  ['/src/written.js', ['src/written.js', 'text/javascript']],
  ['/src/scoring.js', ['src/scoring.js', 'text/javascript']],
  ['/src/assessment.js', ['src/assessment.js', 'text/javascript']],
  ['/src/training.js', ['src/training.js', 'text/javascript']],
  ['/src/content.js', ['src/content.js', 'text/javascript']],
  ['/src/styles.css', ['src/styles.css', 'text/css']],
]);

const port = Number(process.env.PORT ?? 3000);
const host = process.env.NEURON_GYM_HOST ?? '127.0.0.1';
createServer(async (request, response) => {
  if (!['localhost:' + port, '127.0.0.1:' + port, host + ':' + port].includes(request.headers.host)) {
    response.writeHead(421).end();
    return;
  }
  const path = request.url.split('?')[0];
  if (host === '127.0.0.1' && await serveAdmin(request, response, path)) return;
  const page = pages.get(path);
  if (!page || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const [file, type] = page;
    const body = await readFile(new URL(file, import.meta.url));
    response.writeHead(200, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'",
    }).end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(500).end();
  }
}).listen(port, host, () => console.log('Neuron Gym http://' + host + ':' + port));
