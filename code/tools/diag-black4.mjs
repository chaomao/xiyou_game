import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const out = '/tmp/xiyou-polish/diag10';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 180000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
await page.goto('http://127.0.0.1:5411/?dev', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForFunction('window.G && G.ready', { timeout: 120000 });

const stats = () => page.evaluate(() => {
  const c = document.getElementById('c');
  const gl = G.E.r.getContext();
  const w = c.width, h = c.height;
  const px = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let minX = w, minY = h, maxX = 0, maxY = 0, black = 0;
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4;
      if (px[i] < 8 && px[i + 1] < 8 && px[i + 2] < 8) {
        black++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const samples = w * h / 4;
  const cx = ((h / 2) | 0) * w + ((w / 2) | 0);
  return {
    black: +(black / samples).toFixed(3),
    box: black ? [minX, minY, maxX, maxY] : null,
    center: [px[cx * 4], px[cx * 4 + 1], px[cx * 4 + 2]],
  };
});

// find a black combat frame
let found = false;
for (let i = 0; i < 6; i++) {
  await page.evaluate(() => { G.qa.select(0); G.qa.combat(); G.run(28); });
  const s = await stats();
  console.log('combat', i, s);
  if (s.center[0] < 8 && s.center[1] < 8 && s.center[2] < 8 && s.black > 0.25) { found = true; break; }
}
if (!found) {
  console.log('no black');
  await browser.close();
  process.exit(0);
}
await page.screenshot({ path: `${out}/black.png` });

const n = await page.evaluate(() => {
  G.W.fx.visible = false;
  G.W.scene.children.forEach((o, j) => { o.visible = j === 0; });
  const g = G.W.scene.children[0];
  g.children.forEach(o => { o.visible = true; });
  G.E.render(1 / 60, G.play.P.pos);
  return g.children.length;
});
console.log('world full', await stats(), 'children', n);
await page.screenshot({ path: `${out}/world-full.png` });

// prefix enable
for (let k = 0; k < n; k++) {
  await page.evaluate((kk) => {
    const g = G.W.scene.children[0];
    g.children.forEach((o, j) => { o.visible = j <= kk; });
    G.E.render(1 / 60, G.play.P.pos);
  }, k);
  const s = await stats();
  console.log('prefix', k, s.center, 'black', s.black, 'box', s.box);
  if (s.center[0] < 8 && s.black > 0.2) {
    await page.screenshot({ path: `${out}/prefix-${k}.png` });
    break;
  }
}

// hide one at a time from full world
await page.evaluate(() => {
  G.W.scene.children[0].children.forEach(o => { o.visible = true; });
});
for (let k = 0; k < n; k++) {
  await page.evaluate((kk) => {
    const g = G.W.scene.children[0];
    g.children.forEach((o, j) => { o.visible = j !== kk; });
    G.E.render(1 / 60, G.play.P.pos);
  }, k);
  const s = await stats();
  console.log('hideWorld', k, s.center, 'black', s.black);
  if (!(s.center[0] < 8 && s.center[1] < 8 && s.center[2] < 8)) {
    await page.screenshot({ path: `${out}/hideWorld-${k}.png` });
  }
}

await browser.close();
