import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
fs.mkdirSync('/tmp/xiyou-shots', { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--mute-audio'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const errors = [];
page.on('pageerror', e => errors.push(String(e.stack || e)));
page.on('console', m => {
  const t = m.text();
  if (m.type() === 'error' || /WebGL|shader|THREE.WebGLProgram/i.test(t)) errors.push(`[${m.type()}] ${t.slice(0, 400)}`);
});
await page.goto('http://127.0.0.1:5400/?dev', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction('window.G && G.ready', { timeout: 30000 });
const shots = [
  ['title', () => { G.qa.title(); return G.run(18); }],
  ['select', () => { G.qa.select(0); return G.run(12); }],
  ['combat', () => { G.qa.combat(); return G.run(18); }],
  ['boss1', () => { G.qa.boss(1); return G.run(16); }],
  ['boss2', () => { G.qa.boss(2); return G.run(12); }],
  ['boss3', () => { G.qa.boss(3); return G.run(12); }],
];
for (const [name, fn] of shots) {
  await page.evaluate(fn);
  await page.screenshot({ path: `/tmp/xiyou-shots/${name}.png` });
  console.log(name, JSON.stringify(await page.evaluate(() => G.info())));
}
console.log('errors', errors.slice(0, 20));
await browser.close();
