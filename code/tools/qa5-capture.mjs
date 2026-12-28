import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';

const PORT = 5417;
fs.mkdirSync('/tmp/qa5', { recursive: true });
const server = spawn('node', ['tools/serve.mjs'], {
  cwd: '/agent/repos/tmp-31c41830d7e01275',
  env: { ...process.env, PORT: String(PORT) },
  stdio: 'ignore',
});
await new Promise((res, rej) => {
  const t0 = Date.now();
  const ping = () => {
    const req = http.get({ host: '127.0.0.1', port: PORT, path: '/' }, r => { r.resume(); res(); });
    req.on('error', () => Date.now() - t0 > 20000 ? rej(new Error('timeout')) : setTimeout(ping, 150));
  };
  ping();
});
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 900000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1920,1080'],
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e.stack || e)));
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.setViewport({ width: 1920, height: 1080 });
await page.goto(`http://127.0.0.1:${PORT}/?dev`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction('window.G && G.ready', { timeout: 60000 });
const snap = async (name, setup) => {
  await page.evaluate(setup);
  const info = await page.evaluate(() => G.info());
  await page.screenshot({ path: `/tmp/qa5/${name}.png`, type: 'png' });
  console.log(name, JSON.stringify(info), 'errs', errs.length);
};
for (let i = 0; i < 4; i++) {
  await snap('hero' + i, new Function(`G.qa.select(${i}); return G.run(20);`));
}
await snap('combat', () => { G.qa.select(0); G.qa.combat(); return G.run(36); });
await snap('charge', () => { G.qa.charge(); return G.run(16); });
await snap('bomb', () => { G.qa.bomb(); return G.run(12); });
await snap('boss1', () => { G.qa.boss(1); return G.run(120); });
await snap('boss2', () => { G.qa.boss(2); return G.run(120); });
await page.evaluate(() => { G.qa.boss(3); return G.run(340); });
await page.evaluate(() => { for (let i = 0; i < 90 && G.info().bullets < 24; i++) G.run(4); });
const info = await page.evaluate(() => G.info());
await page.screenshot({ path: '/tmp/qa5/boss3.png', type: 'png' });
console.log('boss3', JSON.stringify(info), 'errs', errs.length);
console.log('ERRORS', errs);
await browser.close();
server.kill('SIGTERM');
