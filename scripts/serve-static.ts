import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const root = resolve(process.argv[2] ?? 'dist');

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.gz': 'application/gzip',
};

createServer((req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method ?? '')) {
      res.writeHead(405).end();
      return;
    }

    const path = decodeURIComponent(
      new URL(req.url ?? '/', 'http://127.0.0.1').pathname,
    );

    if (!path.startsWith('/atlas/')) {
      res.writeHead(404).end();
      return;
    }

    const relative =
      path.slice('/atlas/'.length) + (path.endsWith('/') ? 'index.html' : '');

    const file = resolve(root, relative);

    if (!file.startsWith(root + sep) || !statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }

    res.writeHead(200, {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });

    if (req.method === 'HEAD') {
      res.end();
    } else {
      createReadStream(file).pipe(res);
    }
  } catch {
    res.writeHead(404).end();
  }
}).listen(4174, '127.0.0.1');
