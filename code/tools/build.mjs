// 出成品：release/site（网页版）与 release/西游之刃.exe（Windows 单文件）。node tools/build.mjs [win]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync as run } from 'node:child_process';
import * as esbuild from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const requiredFonts = [
  'assets/fonts/MaShanZheng-Subset.woff2',
  'assets/fonts/ZCOOLXiaoWei-Subset.woff2',
  'assets/fonts/Cinzel-Subset.woff2',
  'assets/fonts/NotoSerifSC-Bold.woff2',
  'assets/fonts/NotoSansSC-Medium.woff2',
  'assets/fonts/OFL-mashan.txt',
  'assets/fonts/OFL-zcool.txt',
  'assets/fonts/OFL-cinzel.txt',
  'assets/fonts/OFL-noto.txt',
];
for (const file of requiredFonts) {
  if (!fs.existsSync(path.join(root, file))) {
    console.error('构建失败：缺少随包字体或许可证 ' + file);
    process.exit(1);
  }
}
const out = root + '/release';
const site = root + '/dist';
fs.rmSync(site, { recursive: true, force: true });
fs.mkdirSync(site + '/assets', { recursive: true });

await esbuild.build({
  entryPoints: [root + '/src/main.js'],
  bundle: true, minify: true, format: 'esm', target: 'es2022',
  loader: { '.css': 'text', '.glsl': 'text', '.svg': 'text' },
  legalComments: 'none', outfile: site + '/game.js',
});

let html = fs.readFileSync(root + '/index.html', 'utf8')
  .replace('./dist/main.js', './game.js')
  .replaceAll('./assets/icons/', './icons/');
fs.writeFileSync(site + '/index.html', html);
fs.cpSync(root + '/assets', site + '/assets', { recursive: true, filter: (src) => !src.includes('src-fonts') });
if (fs.existsSync(root + '/assets/icons')) fs.cpSync(root + '/assets/icons', site + '/icons', { recursive: true });
if (fs.existsSync(root + '/assets/icons/favicon-32.png')) fs.copyFileSync(root + '/assets/icons/favicon-32.png', site + '/favicon.png');
const faviconIco = [root + '/favicon.ico', root + '/assets/icons/favicon.ico', root + '/assets/icons/app.ico'].find(p => fs.existsSync(p));
if (faviconIco) fs.copyFileSync(faviconIco, site + '/favicon.ico');

const note = (file, text) => fs.writeFileSync(file, '\ufeff' + text.replace(/\r?\n/g, '\r\n'));
const threeLic = fs.readFileSync(root + '/node_modules/three/LICENSE', 'utf8');
note(site + '/第三方许可.txt', '===== three.js =====\n' + threeLic + '\n\n===== 开源字体 =====\nMa Shan Zheng, ZCOOL XiaoWei, Cinzel, Noto Serif SC, Noto Sans SC: SIL Open Font License 1.1\n');
const mb = d => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).reduce((s, e) => s + fs.statSync(path.join(e.parentPath, e.name)).size, 0) / 1e6;
fs.mkdirSync(out, { recursive: true });
fs.cpSync(site, out + '/site', { recursive: true });
console.log('网页版', mb(site).toFixed(1) + ' MB', site);

if (process.argv[2] === 'win') {
  const zip = out + '/site.zip';
  fs.rmSync(zip, { force: true });
  run('python3', ['-c', `import zipfile,os
z=zipfile.ZipFile(${JSON.stringify(zip)},'w',zipfile.ZIP_DEFLATED,compresslevel=6)
for d,_,fs in os.walk(${JSON.stringify(site)}):
  for f in fs:
    p=os.path.join(d,f); z.write(p,os.path.relpath(p,${JSON.stringify(site)}), zipfile.ZIP_STORED if f.endswith(('.png','.jpg','.ttf','.otf','.woff2')) else zipfile.ZIP_DEFLATED)
z.close()`]);
  fs.copyFileSync(site + '/第三方许可.txt', out + '/第三方许可.txt');
  note(out + '/说明.txt', fs.readFileSync(root + '/build/win/说明.txt', 'utf8'));

  const cs = fs.readFileSync(root + '/build/win/Xiyou.cs', 'utf8');
  const exeOut = out + '/西游之刃.exe';
  const tryWinCsc = () => {
    const csc = '/mnt/c/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe';
    if (!fs.existsSync(csc)) return false;
    const tmp = '/mnt/c/Windows/Temp/xiyou-build';
    fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    fs.writeFileSync(tmp + '/Xiyou.cs', '\ufeff' + cs);
    fs.copyFileSync(zip, tmp + '/site.zip');
    if (fs.existsSync(root + '/build/win/icon.ico')) fs.copyFileSync(root + '/build/win/icon.ico', tmp + '/icon.ico');
    const args = ['/nologo', '/target:winexe', '/optimize+', '/platform:anycpu', '/out:Xiyou.exe', '/resource:site.zip,site.zip', '/r:System.IO.Compression.dll', '/r:System.Windows.Forms.dll', 'Xiyou.cs'];
    if (fs.existsSync(tmp + '/icon.ico')) args.splice(5, 0, '/win32icon:icon.ico');
    run(csc, args, { cwd: tmp });
    fs.copyFileSync(tmp + '/Xiyou.exe', exeOut);
    return true;
  };
  const tryMono = () => {
    const mcs = ['/usr/bin/mcs', '/usr/bin/csc'].find(p => fs.existsSync(p));
    if (!mcs) return false;
    const tmp = out + '/win-tmp';
    fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    fs.writeFileSync(tmp + '/Xiyou.cs', cs);
    fs.copyFileSync(zip, tmp + '/site.zip');
    const args = ['-nologo', '-target:winexe', '-optimize+', '-out:' + tmp + '/Xiyou.exe', '-resource:' + tmp + '/site.zip,site.zip', '-r:System.IO.Compression', '-r:System.Windows.Forms', '-r:System.Drawing'];
    if (fs.existsSync(root + '/build/win/icon.ico')) {
      fs.copyFileSync(root + '/build/win/icon.ico', tmp + '/icon.ico');
      args.push('-win32icon:' + tmp + '/icon.ico');
    }
    args.push(tmp + '/Xiyou.cs');
    run(mcs, args);
    fs.copyFileSync(tmp + '/Xiyou.exe', exeOut);
    return true;
  };
  let ok = false;
  try { ok = tryWinCsc(); } catch (e) { console.warn('Windows csc 不可用：', e.message); }
  if (!ok) {
    try { ok = tryMono(); } catch (e) { console.warn('mono mcs 编译失败：', e.message); }
  }
  if (ok) console.log('Windows 版', (fs.statSync(exeOut).size / 1e6).toFixed(1) + ' MB', exeOut);
  else {
    console.log('未能在本机生成 exe。已写出 release/site 与 release/site.zip。');
    console.log('在 Windows 上执行: node tools/build.mjs win');
  }
}
await esbuild.stop();
