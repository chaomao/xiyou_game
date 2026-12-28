import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const port = +process.env.PORT || 5400;
const ctx = await esbuild.context({
  entryPoints: [root + '/src/main.js'],
  bundle: true,
  outfile: root + '/dist/main.js',
  format: 'esm',
  sourcemap: 'inline',
  loader: { '.css': 'text', '.glsl': 'text', '.svg': 'text' },
  target: 'es2022',
});
let seen = '', busy = null;
const stamp = () => fs.readdirSync(root + '/src', { recursive: true }).map(f => {
  try { return f + fs.statSync(root + '/src/' + f).mtimeMs; } catch { return f; }
}).join('|');
const fresh = () => busy ||= (async () => {
  const s = stamp();
  if (s !== seen) { await ctx.rebuild(); seen = s; }
})().finally(() => { busy = null; });

const types = {
  html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json',
  png: 'image/png', jpg: 'image/jpeg', ico: 'image/x-icon', svg: 'image/svg+xml',
  ttf: 'font/ttf', otf: 'font/otf', woff2: 'font/woff2',
};
http.createServer(async (q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  if (p === '/favicon.ico' && !fs.existsSync(path.join(root, 'favicon.ico'))) p = '/assets/icons/app.ico';
  if (p.startsWith('/icons/') && !fs.existsSync(path.join(root, p))) p = '/assets' + p;
  const f = path.join(root, p);
  if (!f.startsWith(root)) return r.writeHead(403).end();
  if (p === '/dist/main.js') {
    try { await fresh(); } catch (e) {
      r.writeHead(200, { 'content-type': types.js, 'cache-control': 'no-store' });
      return r.end('throw Error(' + JSON.stringify('打包失败：' + e.message) + ')');
    }
  }
  fs.readFile(f, (e, d) => {
    if (e) return r.writeHead(404).end('no');
    r.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' });
    r.end(d);
  });
}).listen(port, '127.0.0.1', () => console.log(`ready http://127.0.0.1:${port}/`));
