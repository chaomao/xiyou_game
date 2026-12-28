import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const out = '/tmp/xiyou-polish/live28';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 180000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://127.0.0.1:5411/?dev', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForFunction('window.G && G.ready', { timeout: 120000 });

const center = () => page.evaluate(() => {
  const gl = G.E.r.getContext();
  const c = document.getElementById('c');
  const px = new Uint8Array(4);
  gl.readPixels((c.width / 2) | 0, (c.height / 2) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return [px[0], px[1], px[2]];
});

for (let i = 0; i < 4; i++) {
  await page.evaluate(k => G.qa.select(k), i);
  await page.evaluate(() => G.run(12));
  await page.screenshot({ path: `${out}/select${i}.png` });
}
for (let i = 0; i < 6; i++) {
  await page.evaluate(() => { G.qa.select(0); G.qa.combat(); G.run(28); });
  const c = await center();
  await page.screenshot({ path: `${out}/combat${i}.png` });
  console.log('combat', i, c, JSON.stringify(await page.evaluate(() => G.info())));
}
await page.evaluate(() => { G.qa.select(0); G.qa.boss(1); G.run(48); });
await page.screenshot({ path: `${out}/boss1.png` });
await page.evaluate(() => { G.qa.select(0); G.qa.boss(3); G.run(70); });
await page.screenshot({ path: `${out}/boss3.png` });
console.log('errors', errors);
await browser.close();
if (errors.length) process.exitCode = 1;
