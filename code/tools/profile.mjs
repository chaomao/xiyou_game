import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--mute-audio'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080 });
await page.goto('http://127.0.0.1:5400/?dev', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction('window.G && G.ready', { timeout: 30000 });
const r = await page.evaluate(() => {
  const gl = G.E.r.getContext();
  const sync = () => { gl.finish(); };
  G.qa.boss(2);
  for (let i = 0; i < 3; i++) { G.W.frame(1 / 60); sync(); }
  const samples = [];
  for (let i = 0; i < 12; i++) {
    const t0 = performance.now();
    G.W.frame(1 / 60);
    sync();
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);
  const avg = samples.reduce((s, x) => s + x, 0) / samples.length;
  return { avgMs: avg, fps: 1000 / avg, min: samples[0], max: samples.at(-1), samples, bullets: G.info().bullets };
});
console.log(JSON.stringify(r, null, 2));
await browser.close();
