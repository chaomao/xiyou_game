import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const out = '/tmp/xiyou-polish/diag8';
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

const measure = () => page.evaluate(() => {
  const c = document.getElementById('c');
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  const w = c.width, h = c.height;
  const px = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let minX = w, minY = h, maxX = 0, maxY = 0, black = 0, n = 0;
  // sample center band
  for (let y = Math.floor(h * 0.25); y < h * 0.75; y += 2) {
    for (let x = Math.floor(w * 0.25); x < w * 0.75; x += 2) {
      const i = (y * w + x) * 4;
      n++;
      if (px[i] < 8 && px[i + 1] < 8 && px[i + 2] < 8) {
        black++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const cx = (w / 2) | 0, cy = (h / 2) | 0;
  const ci = (cy * w + cx) * 4;
  return {
    black: +(black / n).toFixed(3),
    box: black ? [minX, minY, maxX, maxY] : null,
    center: [px[ci], px[ci + 1], px[ci + 2]],
    size: [w, h],
  };
});

async function untilBlack() {
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => { G.qa.select(0); G.qa.combat(); G.run(28); });
    const m = await measure();
    console.log('try', i, m);
    if (m.black > 0.7) return m;
  }
  return null;
}

const hit = await untilBlack();
if (!hit) {
  console.log('no black frame');
  await browser.close();
  process.exit(0);
}
await page.screenshot({ path: `${out}/black.png` });

const kids = await page.evaluate(() => {
  const rows = [];
  const cam = G.E.cam;
  const v = new THREE.Vector3();
  G.W.scene.children.forEach((o, i) => {
    const box = new THREE.Box3().setFromObject(o);
    const c = box.getCenter(new THREE.Vector3());
    v.copy(c).project(cam);
    rows.push({
      i, name: o.name || o.type, type: o.type, vis: o.visible,
      kids: o.children?.length || 0,
      center: c.toArray().map(x => +x.toFixed(1)),
      ndc: [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)],
      size: box.getSize(new THREE.Vector3()).toArray().map(x => +x.toFixed(1)),
    });
  });
  return rows;
});
fs.writeFileSync(`${out}/kids.json`, JSON.stringify(kids, null, 2));
console.log('scene children', kids.length);
for (const k of kids) console.log(JSON.stringify(k));

for (let i = 0; i < kids.length; i++) {
  await page.evaluate((idx) => {
    G.W.scene.children.forEach((o, j) => { o.visible = j !== idx ? true : false; });
    // hide only idx
    G.W.scene.children.forEach((o) => { o.visible = true; });
    G.W.scene.children[idx].visible = false;
    G.W.fx.visible = false;
    G.E.render(1 / 60, G.play.P.pos);
  }, i);
  const m = await measure();
  console.log('hide', i, kids[i].name, m.black, m.center);
  if (m.black < 0.35) {
    await page.screenshot({ path: `${out}/hide-${i}-${kids[i].name || 'obj'}.png` });
  }
}

// also hide hero specifically and all foes
await page.evaluate(() => {
  G.W.scene.children.forEach(o => { o.visible = true; });
  G.W.fx.visible = true;
  if (G.play.heroMesh) G.play.heroMesh.visible = false;
  G.E.render(1 / 60, G.play.P.pos);
});
console.log('hide hero', await measure());
await page.screenshot({ path: `${out}/hide-hero.png` });

await page.evaluate(() => {
  if (G.play.heroMesh) G.play.heroMesh.visible = true;
  G.play.heroMesh?.traverse(o => {
    if (o.name === 'CapeRoot' || (o.material && o.material.uniforms && o.material.uniforms.uWind)) o.visible = false;
  });
  G.E.render(1 / 60, G.play.P.pos);
});
console.log('hide wind meshes', await measure());
await page.screenshot({ path: `${out}/hide-wind.png` });

await browser.close();
