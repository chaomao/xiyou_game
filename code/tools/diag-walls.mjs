import puppeteer from 'puppeteer-core';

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

const dump = () => page.evaluate(() => {
  const walls = G.W.scene.children[0].children[4];
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const rows = [];
  for (let i = 0; i < walls.count; i++) {
    walls.getMatrixAt(i, m);
    m.decompose(p, q, s);
    rows.push({ i, p: p.toArray().map(x => +x.toFixed(2)), s: s.toArray().map(x => +x.toFixed(2)) });
  }
  const cam = G.E.cam.position;
  return {
    name: walls.type, count: walls.count, frustum: walls.frustumCulled,
    cam: cam.toArray().map(x => +x.toFixed(2)),
    rows,
  };
});

const center = () => page.evaluate(() => {
  const gl = G.E.r.getContext();
  const c = document.getElementById('c');
  const px = new Uint8Array(4);
  gl.readPixels((c.width / 2) | 0, (c.height / 2) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return [px[0], px[1], px[2]];
});

for (let i = 0; i < 5; i++) {
  await page.evaluate(() => { G.qa.select(0); G.qa.combat(); G.run(28); });
  const c = await center();
  const d = await dump();
  console.log('run', i, 'center', c, 'cam', d.cam, 'count', d.count);
  console.log(JSON.stringify(d.rows));
}
await browser.close();
