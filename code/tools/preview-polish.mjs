import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const PORT = 5466;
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
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
    protocolTimeout: 900000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1920,1080'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(String(e.stack || e)));
page.on('console', m => { if (m.type() === 'error' || /WebGL|shader|THREE/i.test(m.text())) errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/?dev`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction('window.G && G.ready', { timeout: 90000 });
const shot = async (name, fn, frames) => {
  await page.evaluate(fn);
  await page.evaluate(n => G.run(n), frames);
  await page.screenshot({ path: `${out}/${name}`, type: 'png' });
  console.log(name, JSON.stringify(await page.evaluate(() => G.info())));
};
await shot('select0.png', () => G.qa.select(0), 28);
await shot('select1.png', () => G.qa.select(1), 20);
await shot('select2.png', () => G.qa.select(2), 20);
await shot('select3.png', () => G.qa.select(3), 20);
await shot('combat.png', () => G.qa.combat(), 36);
await shot('boss1.png', () => G.qa.boss(1), 90);
await shot('boss2.png', () => G.qa.boss(2), 90);
await shot('boss3.png', () => G.qa.boss(3), 120);
console.log('errors', errors);
await browser.close();
server.kill('SIGTERM');
if (errors.length) process.exitCode = 1;
