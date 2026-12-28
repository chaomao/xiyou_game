import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const out = process.argv[2] || '/tmp/xiyou-polish/live';
const port = process.env.PORT || '5411';
const mode = process.argv[3] || 'heroes';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 900000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(String(e.stack || e)));
page.on('console', m => { if (m.type() === 'error' || /WebGL|shader|THREE.WebGLProgram/i.test(m.text())) errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${port}/?dev`, { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForFunction('window.G && G.ready', { timeout: 120000 });
const shot = async (name, fn, frames) => {
  await page.evaluate(fn);
  await page.evaluate(n => G.run(n), frames);
  await page.screenshot({ path: `${out}/${name}`, type: 'png' });
  console.log(name, JSON.stringify(await page.evaluate(() => G.info())));
};
if (mode === 'heroes' || mode === 'all') {
  for (let i = 0; i < 4; i++) {
    await page.evaluate(k => G.qa.select(k), i);
    await page.evaluate(n => G.run(n), i === 0 ? 16 : 10);
    await page.screenshot({ path: `${out}/select${i}.png`, type: 'png' });
    console.log('select' + i, JSON.stringify(await page.evaluate(() => G.info())));
  }
}
if (mode === 'play' || mode === 'all') {
  await shot('combat.png', () => { G.qa.select(0); G.qa.combat(); }, 28);
  await shot('boss1.png', () => { G.qa.select(0); G.qa.boss(1); }, 48);
  await shot('boss2.png', () => { G.qa.select(0); G.qa.boss(2); }, 48);
  await shot('boss3.png', () => { G.qa.select(0); G.qa.boss(3); }, 70);
}
console.log('errors', JSON.stringify(errors));
await browser.close();
if (errors.length) process.exitCode = 1;
