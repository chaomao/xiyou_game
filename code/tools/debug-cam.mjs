import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--mute-audio'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
page.on('pageerror', e => console.log('ERR', e.message));
await page.goto('http://127.0.0.1:5400/?dev', { waitUntil: 'domcontentloaded' });
await page.waitForFunction('window.G && G.ready');
const r = await page.evaluate(() => {
  G.qa.boss(1); G.run(8);
  const b = G.play.boss;
  const box = new G.E.cam.constructor();
  return {
    cam: G.E.cam.position.toArray(),
    fov: G.E.cam.fov,
    player: G.play.P.pos.toArray(),
    boss: b.position.toArray(),
    bossScale: b.scale.toArray(),
    p1: b.userData.p1.visible,
    children: b.children.length,
    hero: G.play.heroMesh?.position.toArray(),
    heroVisible: G.play.heroMesh?.visible,
  };
});
console.log(JSON.stringify(r, null, 2));
await page.screenshot({ path: '/tmp/xiyou-shots/boss-debug.png' });
await browser.close();
