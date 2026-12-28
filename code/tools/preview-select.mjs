import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const PORT = 5478;
const out = '/tmp/xiyou-polish';
fs.mkdirSync(out, { recursive: true });
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], {
  cwd: new URL('../dist', import.meta.url).pathname,
  stdio: 'ignore',
});
const wait = () => new Promise((resolve, reject) => {
  const t0 = Date.now();
  const ping = () => {
    const req = http.get({ host: '127.0.0.1', port: PORT, path: '/' }, res => { res.resume(); resolve(); });
    req.on('error', () => Date.now() - t0 > 15000 ? reject(new Error('timeout')) : setTimeout(ping, 120));
  };
  ping();
});
await wait();
const browser = await puppeteer.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 900000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',   '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(String(e.stack || e)));
page.on('console', m => { if (m.type() === 'error' || /WebGL|shader|THREE/i.test(m.text())) errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/?dev`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction('window.G && G.ready', { timeout: 90000 });
for (let i = 0; i < 4; i++) {
  await page.evaluate(k => G.qa.select(k), i);
  await page.evaluate(n => G.run(n), i === 0 ? 18 : 12);
  await page.screenshot({ path: `${out}/select${i}.png`, type: 'png' });
  console.log('select' + i, JSON.stringify(await page.evaluate(() => G.info())));
}
console.log('errors', errors);
await browser.close();
server.kill('SIGTERM');
if (errors.length) process.exitCode = 1;
