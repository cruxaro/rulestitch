import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const host = '127.0.0.1';
const port = Number(process.env.PORT ?? '8083');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('PORT must be an integer from 1024 to 65535.');
const authority = host + ':' + port;
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript' };
const paths = new Map();
for (const name of ['index.html', 'preview.html', 'styles.css', 'app.js', 'model.js', 'analysis.js', 'sample.js', 'preview.js']) {
  paths.set('/' + name, { body: await readFile(new URL('./public/' + name, import.meta.url)),
    type: types[name.split('.').at(-1)] + '; charset=utf-8' });
}
paths.set('/', paths.get('/index.html'));
const main = "default-src 'none'; script-src 'self'; style-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const preview = "default-src 'none'; script-src 'none'; style-src 'none'; connect-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'; sandbox allow-same-origin";
createServer((request, response) => {
  const path = request.url.split('?')[0];
  response.setHeader('Content-Security-Policy', path === '/preview.html' ? preview : main);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Referrer-Policy', 'no-referrer');
  if (request.headers.host !== authority) return response.writeHead(421).end();
  if (request.method !== 'GET' && request.method !== 'HEAD') return response.writeHead(405, { Allow: 'GET, HEAD' }).end();
  const item = paths.get(path);
  if (!item) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': item.type, 'Content-Length': item.body.length });
  response.end(request.method === 'HEAD' ? undefined : item.body);
}).listen(port, host, () => console.log('Rulestitch is available at http://' + authority));
