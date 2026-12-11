import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const pages = new Map([
  ['/', ['index.html', 'text/html']],
  ['/src/app.js', ['src/app.js', 'text/javascript']],
  ['/src/training.js', ['src/training.js', 'text/javascript']],
  ['/src/content.js', ['src/content.js', 'text/javascript']],
  ['/src/styles.css', ['src/styles.css', 'text/css']],
]);

const port = Number(process.env.PORT ?? 3000);
createServer(async (request, response) => {
  const page = pages.get(request.url.split('?')[0]);
  if (!page) {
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
}).listen(port, '127.0.0.1', () => console.log('Neuron Gym http://localhost:' + port));
