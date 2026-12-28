import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const out = '/tmp/xiyou-polish/diag7';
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

const blackRatio = async () => page.evaluate(() => {
  const c = document.getElementById('c');
  const t = document.createElement('canvas');
  t.width = 160; t.height = 90;
  const g = t.getContext('2d');
  g.drawImage(c, 0, 0, 160, 90);
  const d = g.getImageData(40, 22, 80, 46).data;
  let n = 0, black = 0;
  for (let i = 0; i < d.length; i += 4) {
    n++;
    if (d[i] < 12 && d[i + 1] < 12 && d[i + 2] < 12) black++;
  }
  return +(black / n).toFixed(3);
});

const snap = async (name) => {
  await page.screenshot({ path: `${out}/${name}.png`, type: 'png' });
  const r = await blackRatio();
  console.log(name, 'black', r);
  return r;
};

await page.evaluate(() => { G.qa.select(0); G.qa.combat(); G.run(28); });
const info = await page.evaluate(() => {
  const cam = G.E.cam.position;
  const bullets = G.W.vfx.eBullets.filter(b => b.alive).map(b => ({
    x: +b.pos.x.toFixed(2), y: +b.pos.y.toFixed(2), z: +b.pos.z.toFixed(2),
    vis: +b.vis.toFixed(3), dist: +b.pos.distanceTo(cam).toFixed(2),
  })).sort((a, b) => a.dist - b.dist);
  const meshes = [];
  const walk = (root, tag) => root.traverse(o => {
    if (!o.isMesh && !o.isInstancedMesh) return;
    meshes.push({
      tag, name: o.name || o.type, vis: o.visible, order: o.renderOrder,
      count: o.count, inst: !!o.isInstancedMesh,
      mat: o.material?.type, transparent: !!o.material?.transparent,
    });
  });
  walk(G.W.scene, 'scene');
  walk(G.W.fx, 'fx');
  return {
    cam: cam.toArray().map(x => +x.toFixed(2)),
    player: G.play.P.pos.toArray().map(x => +x.toFixed(2)),
    nearest: bullets.slice(0, 8),
    bulletN: bullets.length,
    meshes: meshes.filter(m => m.vis),
  };
});
fs.writeFileSync(`${out}/info.json`, JSON.stringify(info, null, 2));
console.log('cam', info.cam, 'player', info.player, 'bullets', info.bulletN, 'nearest', info.nearest);
await snap('base');

const hides = [
  ['no-fx', () => { G.W.fx.visible = false; }],
  ['no-ink', () => { G.W.fx.traverse(o => { if (o.isInstancedMesh && o.renderOrder === 40) o.visible = false; }); }],
  ['no-glow', () => { G.W.fx.traverse(o => { if (o.isInstancedMesh && (o.renderOrder === 41 || o.renderOrder === 30)) o.visible = false; }); }],
  ['no-scene', () => { G.W.scene.visible = false; }],
  ['no-hero', () => { if (G.play.heroMesh) G.play.heroMesh.visible = false; }],
  ['no-world-clouds', () => { G.W.scene.traverse(o => { if (o.renderOrder === 8 || o.renderOrder === 10 || o.renderOrder === 12) o.visible = false; }); }],
];

for (const [name, fn] of hides) {
  await page.evaluate(() => {
    G.W.fx.visible = true;
    G.W.scene.visible = true;
    G.W.fx.traverse(o => { o.visible = true; });
    G.W.scene.traverse(o => { o.visible = true; });
    if (G.play.heroMesh) G.play.heroMesh.visible = true;
  });
  await page.evaluate(fn);
  await page.evaluate(() => G.E.render(1 / 60, G.play.P.pos));
  await snap(name);
}

// restore and run more frames to see if blackout is intermittent
await page.evaluate(() => {
  G.W.fx.visible = true;
  G.W.scene.visible = true;
  G.W.fx.traverse(o => { o.visible = true; });
  G.W.scene.traverse(o => { o.visible = true; });
});
for (let i = 0; i < 6; i++) {
  await page.evaluate(() => { G.qa.combat(); G.run(28); });
  await snap('run' + i);
}

console.log('errors', errors);
await browser.close();
