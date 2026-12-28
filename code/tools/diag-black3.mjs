import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const out = '/tmp/xiyou-polish/diag9';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 180000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
const logs = [];
page.on('console', m => logs.push(m.type() + ' ' + m.text()));
await page.goto('http://127.0.0.1:5411/?dev', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForFunction('window.G && G.ready', { timeout: 120000 });

const measure = () => page.evaluate(() => {
  const c = document.getElementById('c');
  const gl = G.E.r.getContext();
  const w = c.width, h = c.height;
  const px = new Uint8Array(4);
  gl.readPixels((w / 2) | 0, (h / 2) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const vp = gl.getParameter(gl.VIEWPORT);
  const sc = gl.getParameter(gl.SCISSOR_BOX);
  const scOn = gl.getParameter(gl.SCISSOR_TEST);
  return { center: [px[0], px[1], px[2]], vp: [...vp], sc: [...sc], scOn };
});

await page.evaluate(() => { G.qa.select(0); G.qa.combat(); G.run(28); });
console.log('base', await measure());
await page.screenshot({ path: `${out}/base.png` });

// isolate: hide every scene child, then show one
const n = await page.evaluate(() => G.W.scene.children.length);
for (let i = 0; i < n; i++) {
  const info = await page.evaluate((idx) => {
    G.W.fx.visible = false;
    G.W.scene.children.forEach((o, j) => { o.visible = j === idx; });
    G.E.render(1 / 60, G.play.P.pos);
    const o = G.W.scene.children[idx];
    return { name: o.name || o.type, type: o.type, inst: !!o.isInstancedMesh, count: o.count };
  }, i);
  const m = await measure();
  console.log('only', i, info.name, info.type, 'count', info.count, m.center, 'vp', m.vp.join(','), 'scOn', m.scOn);
  if (m.center[0] < 8 && m.center[1] < 8 && m.center[2] < 8) {
    await page.screenshot({ path: `${out}/only-${i}.png` });
  }
}

// all hidden
await page.evaluate(() => {
  G.W.scene.children.forEach(o => { o.visible = false; });
  G.W.fx.visible = false;
  G.E.render(1 / 60, G.play.P.pos);
});
console.log('none', await measure());
await page.screenshot({ path: `${out}/none.png` });

// world internals
await page.evaluate(() => {
  G.W.scene.children.forEach((o, j) => { o.visible = j === 0; });
  G.W.fx.visible = false;
});
const wn = await page.evaluate(() => G.W.scene.children[0].children.length);
for (let i = 0; i < wn; i++) {
  const info = await page.evaluate((idx) => {
    const g = G.W.scene.children[0];
    g.children.forEach((o, j) => { o.visible = j === idx; });
    G.E.render(1 / 60, G.play.P.pos);
    const o = g.children[idx];
    return { name: o.name || o.type, order: o.renderOrder, inst: !!o.isInstancedMesh, count: o.count };
  }, i);
  const m = await measure();
  console.log('world', i, info.name, 'ord', info.order, 'n', info.count, m.center);
  if (m.center[0] < 8 && m.center[1] < 8 && m.center[2] < 8) {
    await page.screenshot({ path: `${out}/world-${i}.png` });
  }
}

fs.writeFileSync(`${out}/logs.txt`, logs.join('\n'));
await browser.close();
