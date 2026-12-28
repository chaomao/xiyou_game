import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const out = '/tmp/xiyou-polish/diag-bajie';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 180000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
await page.goto('http://127.0.0.1:5411/?dev', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForFunction('window.G && G.ready', { timeout: 120000 });
await page.evaluate(() => { G.qa.select(1); G.run(8); });
const info = await page.evaluate(() => {
  const THREE = window.THREE;
  let hero = null;
  G.W.scene.traverse(o => { if (o.name === 'HeroRoot') hero = o; });
  const rows = [];
  const wp = new THREE.Vector3();
  hero.traverse(o => {
    if (!o.isMesh) return;
    o.getWorldPosition(wp);
    const alb = o.material?.uniforms?.uAlb?.value;
    o.geometry.computeBoundingBox();
    const b = o.geometry.boundingBox;
    rows.push({
      alb: alb ? '#' + alb.getHexString() : o.material?.type,
      visible: o.visible,
      world: wp.toArray().map(n => +n.toFixed(2)),
      bb: b ? [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map(n => +n.toFixed(2)) : null,
      parent: o.parent?.name || o.parent?.type,
    });
  });
  return { hero: hero.position.toArray(), scale: hero.scale.x, rows };
});
fs.writeFileSync(out + '/info.json', JSON.stringify(info, null, 2));
await page.evaluate(() => {
  G.W.scene.traverse(o => {
    if (!o.isMesh) return;
    const alb = o.material?.uniforms?.uAlb?.value;
    if (alb && alb.getHexString() === 'f0a898') {
      alb.set('#ff00ff');
      o.material.uniforms.uEmi?.value.set('#ff00ff');
    }
  });
});
await page.evaluate(() => G.run(2));
await page.screenshot({ path: out + '/magenta.png' });
await page.evaluate(() => {
  G.W.scene.traverse(o => {
    if (!o.isMesh) return;
    const alb = o.material?.uniforms?.uAlb?.value;
    if (alb && (alb.getHexString() === 'c4846c' || alb.getHexString() === 'ff00ff')) o.visible = false;
  });
  G.run(2);
});
await page.screenshot({ path: out + '/hide-head.png' });
console.log(JSON.stringify(info.rows.filter(r => /f0a898|c4846c|4a2c28|f6e2b4|5a3288/.test(r.alb) || (r.bb && r.bb[5] > 0.6)), null, 2));
await browser.close();
