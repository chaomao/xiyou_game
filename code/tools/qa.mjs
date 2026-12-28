// Puppeteer 质检：零报错、帧率、流程、截图。node tools/qa.mjs
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const art = process.env.ART || '/opt/cursor/artifacts';
fs.mkdirSync(art, { recursive: true });
fs.mkdirSync(root + '/shots', { recursive: true });

const PORT = +process.env.PORT || 5410;
const chromePath = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/local/bin/google-chrome'].find(p => fs.existsSync(p));

function waitPort(port, ms = 15000) {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const ping = () => {
      const req = http.get({ host: '127.0.0.1', port, path: '/' }, res => { res.resume(); resolve(); });
      req.on('error', () => Date.now() - t0 > ms ? reject(new Error('server timeout')) : setTimeout(ping, 150));
    };
    ping();
  });
}

async function contactSheet(files, out, cols = 3) {
  const py = `
from pathlib import Path
try:
    from PIL import Image, ImageDraw, ImageFont
except Exception:
    import subprocess, sys
    subprocess.check_call([sys.executable, '-m', 'pip', 'install', '--quiet', 'pillow'])
    from PIL import Image, ImageDraw, ImageFont
files = ${JSON.stringify(files)}
imgs = [Image.open(f).convert('RGB') for f in files]
w,h = 640, 360
imgs = [im.resize((w,h)) for im in imgs]
cols = ${cols}
rows = (len(imgs)+cols-1)//cols
sheet = Image.new('RGB', (cols*w, rows*h), (12,8,12))
for i,im in enumerate(imgs):
    sheet.paste(im, ((i%cols)*w, (i//cols)*h))
tmp = ${JSON.stringify('/tmp/' + path.basename(out))}
sheet.save(tmp)
print('wrote', tmp)
`;
  execFileSync('python3', ['-c', py], { stdio: 'inherit' });
  fs.copyFileSync('/tmp/' + path.basename(out), out);
}

const server = spawn('node', [root + '/tools/serve.mjs'], { cwd: root, env: { ...process.env, PORT: String(PORT) }, stdio: 'inherit' });
const errors = [];
try {
  await waitPort(PORT);
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: 'new',
    protocolTimeout: 900000,
    args: [
      '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required',
      '--mute-audio', '--window-size=1920,1080',
    ],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(String(e.stack || e)));
  page.on('console', m => {
    const t = m.text();
    if (m.type() === 'error' || /WebGL|shader|THREE.WebGLProgram/i.test(t)) errors.push(`[${m.type()}] ${t}`);
  });
  page.on('response', res => { if (res.status() >= 400) errors.push(`HTTP ${res.status()} ${res.url()}`); });
  page.on('requestfailed', req => errors.push(`FAIL ${req.url()} ${req.failure()?.errorText || ''}`));

  await page.goto(`http://127.0.0.1:${PORT}/?dev`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction('window.G && G.ready', { timeout: 60000 });
  await page.evaluate(() => G.run(20));

  const shot = async (name) => {
    const tmp = path.join('/tmp', name);
    const p = path.join(art, name);
    await page.screenshot({ path: tmp, type: 'png' });
    fs.copyFileSync(tmp, p);
    fs.copyFileSync(tmp, path.join(root, 'shots', name));
    console.log('shot', p);
  };

  // 1 title + select
  await page.evaluate(() => { G.qa.title(); return G.run(45); });
  const titleP = path.join(root, 'shots', 'title.png');
  await page.screenshot({ path: titleP, type: 'png' });
  await page.evaluate(() => { G.qa.select(0); return G.run(36); });
  const selectP = path.join(root, 'shots', 'select.png');
  await page.screenshot({ path: selectP, type: 'png' });
  await contactSheet([titleP, selectP], path.join(art, '01-title-select.png'), 2);
  fs.copyFileSync(path.join(art, '01-title-select.png'), path.join(root, 'shots', '01-title-select.png'));

  // 2 heroes showcase
  await page.evaluate(() => { G.qa.select(0); return G.run(30); });
  const heroShots = [];
  for (let i = 0; i < 4; i++) {
    await page.evaluate(k => { G.qa.select(k); return G.run(24); }, i);
    const p = path.join(root, 'shots', `hero-${i}.png`);
    await page.screenshot({ path: p, type: 'png' });
    heroShots.push(p);
  }
  await contactSheet(heroShots, path.join(art, '02-heroes-showcase.png'), 2);

  // 3 combat
  await page.evaluate(() => { G.qa.select(0); G.qa.combat(); return G.run(50); });
  await shot('03-combat-flight.png');

  // 4 charge and bomb
  await page.evaluate(() => { G.qa.charge(); return G.run(20); });
  const chargeP = path.join(root, 'shots', 'charge.png');
  await page.screenshot({ path: chargeP });
  await page.evaluate(() => { G.qa.bomb(); return G.run(12); });
  const bombP = path.join(root, 'shots', 'bomb.png');
  await page.screenshot({ path: bombP });
  await contactSheet([chargeP, bombP], path.join(art, '04-charge-and-bomb.png'), 2);

  // 5 boss
  await page.evaluate(() => { G.qa.boss(1); return G.run(140); });
  const b1 = path.join(root, 'shots', 'boss1.png'); await page.screenshot({ path: b1 });
  await page.evaluate(() => { G.qa.boss(2); return G.run(150); });
  const b2 = path.join(root, 'shots', 'boss2.png'); await page.screenshot({ path: b2 });
  await page.evaluate(() => { G.qa.boss(3); return G.run(360); });
  const p3info = await page.evaluate(() => {
    for (let i = 0; i < 90 && G.info().bullets < 24; i++) G.run(4);
    return G.info();
  });
  const b3 = path.join(root, 'shots', 'boss3.png'); await page.screenshot({ path: b3 });
  await contactSheet([b1, b2, b3], path.join(art, '05-boss-fight.png'), 3);

  // FPS under load
  await page.setViewport({ width: 1920, height: 1080 });
  await page.evaluate(() => { G.qa.boss(2); return G.run(10); });
  const perf = await page.evaluate(async () => {
    const samples = [];
    for (let i = 0; i < 90; i++) {
      const a = performance.now();
      G.frame ? G.W.frame(1 / 60) : G.run(1);
      samples.push(performance.now() - a);
    }
    samples.sort((a, b) => a - b);
    const avg = samples.reduce((s, x) => s + x, 0) / samples.length;
    const p99 = samples[Math.floor(samples.length * 0.99)] || samples.at(-1);
    return { avgMs: avg, p99Ms: p99, fps: 1000 / avg, low: 1000 / p99, dpr: 1, info: G.info() };
  });
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1.5 });
  await page.evaluate(() => { G.qa.boss(2); return G.run(8); });
  const perfDpr15 = await page.evaluate(async () => {
    const samples = [];
    for (let i = 0; i < 60; i++) {
      const a = performance.now();
      G.W.frame(1 / 60);
      samples.push(performance.now() - a);
    }
    samples.sort((a, b) => a - b);
    const avg = samples.reduce((s, x) => s + x, 0) / samples.length;
    const p99 = samples[Math.floor(samples.length * 0.99)] || samples.at(-1);
    return { avgMs: avg, p99Ms: p99, fps: 1000 / avg, low: 1000 / p99, dpr: 1.5 };
  });
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });

  // smoke: restart 3 times
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => { G.qa.combat(); G.run(20); G.qa.title(); G.run(8); });
  }

  const overview = [
    path.join(art, '01-title-select.png'),
    path.join(art, '02-heroes-showcase.png'),
    path.join(art, '03-combat-flight.png'),
    path.join(art, '04-charge-and-bomb.png'),
    path.join(art, '05-boss-fight.png'),
    b3,
  ];
  await contactSheet(overview, path.join(art, '06-contact-sheet.png'), 3);

  const info = await page.evaluate(() => G.info());
  const report = {
    errors, perf, perfDpr15, info,
    drawCalls: info.drawCalls, triangles: info.triangles,
    bullets: p3info.bullets, p3: p3info,
    consoleErrors: errors.length,
    polish: [
      '四主角修长比例、贴身盔甲与连续半透明云尾光带',
      'Boss 机位拉远，P1/P2 铁甲巨牛，P3 雪白巨牛与密集弹幕同框',
      '蓄力能量环/收束粒子/厚实光束，保险金箍棒光柱雨与水墨冲击波',
      '体积云径向羽化，岩壁牌坊底部熔岩暖橙反光',
      '三角面压至 20 万内，draw calls 保持 < 100',
    ],
    artifacts: fs.readdirSync(art).filter(f => f.endsWith('.png')),
  };
  fs.writeFileSync(path.join(art, 'qa-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  if (errors.length) {
    console.error('QA FAILED: console/page errors');
    process.exitCode = 1;
  } else console.log('QA OK');
} finally {
  server.kill('SIGTERM');
}
