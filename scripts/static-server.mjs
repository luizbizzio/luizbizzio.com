// Serves public/ for the tests and for local work: node scripts/static-server.mjs 8123
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../public/', import.meta.url));
const types = {html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', json: 'application/json',
  svg: 'image/svg+xml', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', ico: 'image/x-icon', woff2: 'font/woff2', txt: 'text/plain', xml: 'application/xml'};

export function serve(port) {
  const server = http.createServer(async (request, response) => {
    try {
      const wanted = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const file = path.join(root, wanted.endsWith('/') ? wanted + 'index.html' : wanted);
      if (!file.startsWith(root)) throw new Error('Outside public/');
      if ((await fs.stat(file)).isDirectory()) return response.writeHead(308, {location: wanted + '/'}).end();
      const body = await fs.readFile(file);
      response.writeHead(200, {'content-type': types[path.extname(file).slice(1)] || 'application/octet-stream',
        'cache-control': 'no-cache'});
      response.end(body);
    } catch {
      // The same page that Cloudflare Pages shows for a wrong address.
      response.writeHead(404, {'content-type': types.html});
      response.end(await fs.readFile(path.join(root, request.url.match(/^\/(?:pt|es)(?=\/)/)?.[0] || '', '404.html')));
    }
  });
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve(server)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8123;
  await serve(port);
  console.log('http://localhost:' + port);
}
