import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createApi } from './server/api.js';
import { openDatabase } from './server/database.js';

const pages = new Map([
  ['/', ['index.html', 'text/html']],
  ['/src/app.js', ['src/app.js', 'text/javascript']],
  ['/src/storage.js', ['src/storage.js', 'text/javascript']],
  ['/src/components.js', ['src/components.js', 'text/javascript']],
  ['/src/training.js', ['src/training.js', 'text/javascript']],
  ['/src/content.js', ['src/content.js', 'text/javascript']],
  ['/src/styles.css', ['src/styles.css', 'text/css']],
]);

export function createAppServer(databaseFile = process.env.NEURON_GYM_DB ??
  fileURLToPath(new URL('./.data/neuron.sqlite', import.meta.url))) {
  const db = openDatabase(databaseFile);
  const api = createApi(db);
  const server = createServer(async (request, response) => {
    const port = request.socket.localPort;
    if (!['localhost:' + port, '127.0.0.1:' + port].includes(request.headers.host)) {
      response.writeHead(421).end();
      return;
    }
    const path = request.url.split('?')[0];
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Content-Security-Policy',
      "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'");
    if (path.startsWith('/api/')) return api(request, response, path);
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
      }).end(request.method === 'HEAD' ? undefined : body);
    } catch {
      response.writeHead(500).end();
    }
  });
  server.once('close', () => db.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  createAppServer().listen(port, '127.0.0.1', () => console.log('Neuron Gym http://127.0.0.1:' + port));
}
