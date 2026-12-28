import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const out = process.argv[2] || '/tmp/xiyou-polish/live34';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 300000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(String(e.stack || e)));
page.on('console', m => { if (m.type() === 'error' || /WebGL|shader|THREE.WebGLProgram/i.test(m.text())) errors.push(m.text()); });
await page.goto('http://127.0.0.1:5411/?dev', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForFunction('window.G && G.ready', { timeout: 120000 });
for (let i = 0; i < 4; i++) {
  await page.evaluate(k => G.qa.select(k), i);
  await page.evaluate(() => G.run(12));
  await page.screenshot({ path: `${out}/select${i}.png`, type: 'png' });
  console.log('select' + i, JSON.stringify(await page.evaluate(() => G.info())));
}
console.log('errors', JSON.stringify(errors));
await browser.close();
if (errors.length) process.exitCode = 1;
