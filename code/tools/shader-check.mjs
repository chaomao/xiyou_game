// 编译校验：加载游戏并抓取 WebGL / shader 报错。node tools/shader-check.mjs
import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const root = new URL('..', import.meta.url).pathname;
const PORT = +process.env.PORT || 5422;
const chromePath = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/local/bin/google-chrome'].find(p => fs.existsSync(p));

function waitPort(port, ms = 20000) {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const ping = () => {
      const req = http.get({ host: '127.0.0.1', port, path: '/' }, res => { res.resume(); resolve(); });
      req.on('error', () => Date.now() - t0 > ms ? reject(new Error('server timeout')) : setTimeout(ping, 150));
    };
    ping();
  });
}

const server = spawn('node', [root + '/tools/serve.mjs'], { cwd: root, env: { ...process.env, PORT: String(PORT) }, stdio: 'inherit' });
const errors = [];
try {
  await waitPort(PORT);
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: 'new',
    args: [
      '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1280,720',
    ],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(String(e.stack || e)));
  page.on('console', m => {
    const t = m.text();
    if (m.type() === 'error' || /WebGL|shader|THREE.WebGLProgram|GLSL/i.test(t)) errors.push(`[${m.type()}] ${t}`);
  });
  await page.goto(`http://127.0.0.1:${PORT}/?dev`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('window.G && G.ready', { timeout: 60000 });
  await page.evaluate(() => G.run(8));
  await page.evaluate(() => { G.qa.combat(); return G.run(20); });
  await page.evaluate(() => { G.qa.bomb(); return G.run(12); });
  await page.evaluate(() => { G.qa.boss(1); return G.run(16); });
  const info = await page.evaluate(() => G.info());
  await browser.close();
  const report = { ok: errors.length === 0, errors, info };
  console.log(JSON.stringify(report, null, 2));
  if (errors.length) process.exitCode = 1;
} finally {
  server.kill('SIGTERM');
}
