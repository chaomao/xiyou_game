import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const out = '/tmp/xiyou-polish/diag-now';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 180000,
  args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--mute-audio','--window-size=1280,720'],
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
  await page.evaluate(() => G.run(10));
  const info = await page.evaluate(() => {
    const scene = G.W.scene;
    let hero = null;
    scene.traverse(o => { if (o.name === 'HeroRoot') hero = o; });
    const meshes = [];
    hero?.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      const alb = o.material?.uniforms?.uAlb?.value;
      meshes.push({
        keep: !!o.userData.keep,
        verts: o.geometry.attributes.position?.count || 0,
        alb: alb ? '#' + alb.getHexString() : (o.material?.type || ''),
        pos: o.getWorldPosition(new (o.position.constructor)()).toArray().map(n => +n.toFixed(2)),
        bb: b ? [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map(n => +n.toFixed(2)) : null,
      });
    });
    return {
      scale: hero?.scale.x,
      yaw: hero?.rotation.y,
      pos: hero?.position.toArray(),
      meshCount: meshes.length,
      meshes,
    };
  });
  fs.writeFileSync(`${out}/hero${i}.json`, JSON.stringify(info, null, 2));
  await page.screenshot({ path: `${out}/select${i}.png` });
  await page.evaluate(() => {
    const cam = G.W.engine.cam;
    cam.position.set(1.15, 2.55, 2.15);
    cam.lookAt(1.15, 2.35, 0.15);
    cam.fov = 32;
    cam.updateProjectionMatrix();
  });
  await page.screenshot({ path: `${out}/face${i}.png` });
}
console.log('errors', JSON.stringify(errors));
await browser.close();
