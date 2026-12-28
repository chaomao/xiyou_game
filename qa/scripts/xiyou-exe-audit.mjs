#!/usr/bin/env node
/**
 * 《西游之刃》Web 静态包 + Windows .exe 打包 静态审计（零依赖，仅 Node.js 内置模块）
 * 对齐 /workspace/xiyou-qa-checklist.md D4-01..D4-04 与红线 #12（双端打包就绪），以及“离线零外链 CDN”红线。
 *
 * 识别的交付形态：
 *  - 《烛龙》约定（依据 /workspace/cw-research/zhulong__tools__build.mjs）：
 *      node tools/build.mjs      -> release/site/{index.html, game.js, icon.png, assets/*, 第三方许可.txt}
 *      node tools/build.mjs win  -> 另产出 release/<名称>.exe（C# WinExe 单文件壳，/resource:site.zip,site.zip 内嵌站点）
 *                                   + release/说明.txt + release/第三方许可.txt；壳源码位于 build/win/*.cs
 *  - 标准 Vite / Webpack：dist/（或 build/）+ Electron（electron-builder）/ Tauri（src-tauri）/ WebView2 / NSIS / Inno / PyInstaller
 */
import fs from 'node:fs';
import path from 'node:path';

const VERSION = '1.0.0';
const SCAN_EXT = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.css', '.json', '.svg', '.webmanifest']);
const ASSET_EXT = 'png|jpe?g|webp|avif|gif|svg|ico|woff2|woff|ttf|otf|eot|mp3|ogg|oga|wav|m4a|flac|glb|gltf|bin|hdr|exr|ktx2|basis|json|wasm|css|js|mjs|glsl|mp4|webm';
const SKIP_DIRS = new Set(['node_modules', '.git', '.hg', '.svn', '.cache', 'coverage']);
const MIN_EXE_BYTES = 16 * 1024;

function usage() {
  return `《西游之刃》exe / 离线资源静态审计 v${VERSION}

用法:
  node xiyou-exe-audit.mjs --root <dir> [选项]
  node xiyou-exe-audit.mjs <dir> [选项]

选项:
  --root <dir>        待审计的项目根目录或发布目录（必填，也可用位置参数）
  --site-dir <dir>    指定网页静态包目录（默认自动探测 release/site、site、dist、build、public、根目录 index.html）
  --out-dir <dir>     报告输出目录（默认 /workspace/qa-reports/exe-audit-<YYYYmmdd-HHMMSS>）
  --require-exe       缺少已构建 .exe 视为 P0 REJECT；存在的 .exe 必须为 MZ/PE 且体积非平凡
  --strict-exit       结论为 REJECT 时以退出码 3 结束（默认无论结论均退出 0）
  -h, --help          显示帮助

退出码: 0 正常完成 | 2 参数错误 | 3 REJECT（仅 --strict-exit）| 1 内部错误
`;
}

function parseArgs(argv) {
  const opt = { root: null, siteDir: null, outDir: null, requireExe: false, strictExit: false, help: false };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const need = (name) => {
      const v = argv[++i];
      if (v === undefined || (v.startsWith('--') && v.length > 2)) throw new Error(name + ' 需要一个目录参数');
      return v;
    };
    if (a === '-h' || a === '--help') opt.help = true;
    else if (a === '--root') opt.root = need('--root');
    else if (a.startsWith('--root=')) opt.root = a.slice(7);
    else if (a === '--site-dir') opt.siteDir = need('--site-dir');
    else if (a.startsWith('--site-dir=')) opt.siteDir = a.slice(11);
    else if (a === '--out-dir') opt.outDir = need('--out-dir');
    else if (a.startsWith('--out-dir=')) opt.outDir = a.slice(10);
    else if (a === '--require-exe') opt.requireExe = true;
    else if (a === '--strict-exit') opt.strictExit = true;
    else if (a.startsWith('-') && a !== '-') throw new Error('未知选项: ' + a);
    else positional.push(a);
  }
  if (positional.length > 1) throw new Error('只能指定一个目标目录');
  if (positional.length === 1) {
    if (opt.root && path.resolve(opt.root) !== path.resolve(positional[0])) throw new Error('--root 与位置参数指向不同目录');
    opt.root = positional[0];
  }
  if (!opt.help && !opt.root) throw new Error('缺少目标目录：请使用 --root <dir> 或位置参数 <dir>');
  return opt;
}

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const readText = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };
function readJson(p) {
  const t = readText(p);
  if (t == null) return null;
  try { return JSON.parse(t.replace(/^\uFEFF/, '')); } catch { return { __parseError: true }; }
}
const rel = (root, p) => (path.relative(root, p).split(path.sep).join('/') || '.');

function walk(dir, { maxDepth = 12, skip = SKIP_DIRS, prune = null } = {}) {
  const out = [];
  const rec = (d, depth) => {
    let ents;
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const full = path.join(d, e.name);
      if (e.isSymbolicLink()) { try { if (fs.statSync(full).isFile()) out.push(full); } catch {} continue; }
      if (e.isDirectory()) {
        if (skip.has(e.name)) continue;
        if (prune && prune(full, e.name)) continue;
        if (depth < maxDepth) rec(full, depth + 1);
      } else if (e.isFile()) out.push(full);
    }
  };
  if (isDir(dir)) rec(dir, 0);
  return out;
}

function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return (offset) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= offset) lo = mid; else hi = mid - 1; }
    return lo + 1;
  };
}

function kindOf(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.html' || ext === '.htm') return 'html';
  if (ext === '.svg') return 'svg';
  if (ext === '.css') return 'css';
  if (ext === '.json' || ext === '.webmanifest') return 'json';
  return 'js';
}

// 0=代码 1=注释 2=字符串内容（长度与 text 相同）
function maskSource(text, kind) {
  const m = new Uint8Array(text.length);
  const n = text.length;
  const mark = (a, b, v) => { for (let k = a; k < b && k < n; k++) m[k] = v; };
  if (kind === 'html' || kind === 'svg') {
    let i = 0;
    while (i < n) {
      const c = text.indexOf('<!--', i);
      if (c < 0) break;
      const e = text.indexOf('-->', c + 4);
      const end = e < 0 ? n : e + 3;
      mark(c, end, 1);
      i = end;
    }
    const block = /<(style|script)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;
    let bm;
    while ((bm = block.exec(text))) {
      const open = bm[0].indexOf('>');
      const inner = bm.index + open + 1;
      const sub = maskSource(bm[2], bm[1].toLowerCase() === 'style' ? 'css' : 'js');
      for (let k = 0; k < sub.length; k++) if (sub[k] === 1 && m[inner + k] === 0) m[inner + k] = 1;
    }
    return m;
  }
  if (kind === 'json') return m;
  let i = 0;
  if (kind === 'css') {
    while (i < n) {
      const ch = text[i];
      if (ch === '/' && text[i + 1] === '*') {
        const e = text.indexOf('*/', i + 2);
        const end = e < 0 ? n : e + 2;
        mark(i, end, 1); i = end; continue;
      }
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        while (j < n && text[j] !== ch && text[j] !== '\n') { if (text[j] === '\\') j++; j++; }
        mark(i + 1, j, 2); i = j + 1; continue;
      }
      i++;
    }
    return m;
  }
  // JS：识别字符串、模板串、注释；正则字面量按“前一个有效字符”启发式判断
  let prev = '';
  while (i < n) {
    const ch = text[i];
    if (ch === '/' && text[i + 1] === '/') {
      let e = text.indexOf('\n', i); if (e < 0) e = n;
      mark(i, e, 1); i = e; continue;
    }
    if (ch === '/' && text[i + 1] === '*') {
      const e = text.indexOf('*/', i + 2);
      const end = e < 0 ? n : e + 2;
      mark(i, end, 1); i = end; continue;
    }
    if (ch === '/' && (prev === '' || '(,=:[!&|?{};+-*%<>~^'.includes(prev))) {
      // 正则字面量：跳过，避免其中的引号打乱状态
      let j = i + 1, cls = false, ok = false;
      while (j < n && text[j] !== '\n') {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === '[') cls = true;
        else if (text[j] === ']') cls = false;
        else if (text[j] === '/' && !cls) { ok = true; break; }
        j++;
      }
      if (ok) { i = j + 1; prev = '/'; continue; }
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < n) {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === ch) break;
        if (ch !== '`' && text[j] === '\n') break;
        j++;
      }
      mark(i + 1, Math.min(j, n), 2);
      i = j + 1; prev = ch; continue;
    }
    if (!/\s/.test(ch)) prev = ch;
    i++;
  }
  return m;
}

// ---------------------------------------------------------------- findings
const findings = [];
const checks = [];
const notes = [];
function add(severity, checkId, file, line, message, extra = {}) {
  const key = severity + '|' + checkId + '|' + file + '|' + line + '|' + message;
  if (findings.some((f) => f._k === key)) return;
  findings.push({ _k: key, severity, check: checkId, file, line: line || null, message, ...extra });
}
function setCheck(id, title, level, status, note) { checks.push({ id, title, level, status, note: note || '' }); }
const hasSev = (id, sev) => findings.some((f) => f.check === id && (!sev || f.severity === sev));
const statusOf = (ids) => {
  const fs_ = findings.filter((f) => ids.includes(f.check));
  if (fs_.some((f) => f.severity === 'P0')) return 'FAIL';
  if (fs_.some((f) => f.severity === 'P1')) return 'WARN';
  return 'PASS';
};

// ---------------------------------------------------------------- layout
function detectLayout(root, siteOverride) {
  const info = { siteDir: null, siteHow: '', conventions: [] };
  const has = (p) => fs.existsSync(path.join(root, p));
  if (isFile(path.join(root, 'release', 'site', 'index.html')) || isDir(path.join(root, 'release', 'site'))) info.conventions.push('zhulong:release/site');
  if (isFile(path.join(root, 'site', 'index.html')) && !isDir(path.join(root, 'release'))) info.conventions.push('release-dir:site/');
  if (isFile(path.join(root, 'tools', 'build.mjs'))) info.conventions.push('zhulong:tools/build.mjs');
  if (isDir(path.join(root, 'build', 'win'))) info.conventions.push('zhulong:build/win');
  if (['vite.config.js', 'vite.config.ts', 'vite.config.mjs', 'vite.config.mts', 'vite.config.cjs'].some(has)) info.conventions.push('vite');
  if (['webpack.config.js', 'webpack.config.cjs', 'webpack.config.mjs'].some(has)) info.conventions.push('webpack');
  if (isDir(path.join(root, 'src-tauri'))) info.conventions.push('tauri');

  if (siteOverride) {
    const s = path.resolve(siteOverride);
    if (!isDir(s)) throw Object.assign(new Error('--site-dir 不是目录: ' + s), { badArgs: true });
    info.siteDir = s; info.siteHow = '--site-dir';
    return info;
  }
  const candidates = [
    ['release/site', path.join(root, 'release', 'site')],
    ['site', path.join(root, 'site')],
    ['dist', path.join(root, 'dist')],
    ['build', path.join(root, 'build')],
    ['www', path.join(root, 'www')],
    ['public', path.join(root, 'public')],
    ['out', path.join(root, 'out')],
  ];
  for (const [name, p] of candidates) {
    if ((name === 'build' || name === 'public' || name === 'out') && !isFile(path.join(p, 'index.html'))) continue;
    if (isFile(path.join(p, 'index.html'))) { info.siteDir = p; info.siteHow = name; break; }
  }
  if (!info.siteDir && isFile(path.join(root, 'index.html'))) {
    // 根目录 index.html：若是源码仓库（有 src/ 或 package.json 且引用 /src/），仍视为站点入口，但记录
    info.siteDir = root; info.siteHow = 'root index.html';
  }
  if (!info.siteDir) {
    for (const [name, p] of candidates) if (isDir(p) && !['build', 'public', 'out'].includes(name)) { info.siteDir = p; info.siteHow = name + '（缺少 index.html）'; break; }
  }
  return info;
}

// ---------------------------------------------------------------- packaging
function detectPackaging(root) {
  const pkgPath = path.join(root, 'package.json');
  const pkg = isFile(pkgPath) ? readJson(pkgPath) : null;
  const scripts = (pkg && pkg.scripts) || {};
  const deps = { ...((pkg && pkg.dependencies) || {}), ...((pkg && pkg.devDependencies) || {}), ...((pkg && pkg.optionalDependencies) || {}) };
  const kinds = [];
  const evidence = [];
  const buildMjs = path.join(root, 'tools', 'build.mjs');
  const buildText = readText(buildMjs) || '';
  const winDir = path.join(root, 'build', 'win');
  const shellSources = isDir(winDir) ? walk(winDir, { maxDepth: 3 }).filter((f) => /\.(cs|csproj|go|rs|cpp|c|h)$/i.test(f)) : [];
  const zhulongLike = (isFile(buildMjs) && /release\/site|['"]site['"]/.test(buildText) && (/csc(\.exe)?/i.test(buildText) || /winexe/i.test(buildText) || /site\.zip/i.test(buildText) || /win/.test(buildText)))
    || (shellSources.length > 0 && (isDir(path.join(root, 'release')) || isFile(buildMjs)));
  if (zhulongLike) {
    kinds.push('custom-windows-shell (烛龙式 release/site + 单文件 exe)');
    if (isFile(buildMjs)) evidence.push('tools/build.mjs');
    for (const f of shellSources) evidence.push(rel(root, f));
  }
  const ebConfigs = ['electron-builder.yml', 'electron-builder.yaml', 'electron-builder.json', 'electron-builder.json5'].map((f) => path.join(root, f)).filter(isFile);
  const electron = 'electron' in deps || 'electron-builder' in deps || 'electron-packager' in deps || !!(pkg && pkg.build) || ebConfigs.length > 0
    || Object.values(scripts).some((s) => /\belectron(-builder|-packager|ize)?\b/.test(String(s)));
  if (electron) { kinds.push('electron'); evidence.push(ebConfigs.length ? rel(root, ebConfigs[0]) : 'package.json (electron)'); }

  const tauriConf = ['src-tauri/tauri.conf.json', 'src-tauri/tauri.conf.json5', 'src-tauri/Tauri.toml', 'src-tauri/tauri.conf.toml'].map((p) => path.join(root, p)).find(isFile) || null;
  if (tauriConf || '@tauri-apps/cli' in deps || isDir(path.join(root, 'src-tauri'))) { kinds.push('tauri'); evidence.push(tauriConf ? rel(root, tauriConf) : 'src-tauri/');
  }

  const misc = [];
  const collect = (d, depth) => {
    if (!isDir(d) || depth > 3) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (SKIP_DIRS.has(e.name) || ['release', 'dist', 'qa-reports'].includes(e.name)) continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) collect(f, depth + 1);
      else misc.push(f);
    }
  };
  collect(root, 0);
  for (const f of misc) {
    const b = path.basename(f);
    const bl = b.toLowerCase();
    if (shellSources.includes(f)) continue;
    if (bl.endsWith('.nsi')) { kinds.push('nsis'); evidence.push(rel(root, f)); }
    else if (bl.endsWith('.iss')) { kinds.push('inno-setup'); evidence.push(rel(root, f)); }
    else if (bl.endsWith('.spec') && /pyinstaller|Analysis\(/.test(readText(f) || '')) { kinds.push('pyinstaller'); evidence.push(rel(root, f)); }
    else if (/^(build|package|make|release|pack)[-_]?win/i.test(b) && /\.(mjs|cjs|js|ts|ps1|bat|cmd|sh|py)$/i.test(b) && f !== buildMjs) { kinds.push('custom-script'); evidence.push(rel(root, f)); }
    else if (bl.endsWith('.csproj') && /WebView2|Photino|CefSharp/i.test(readText(f) || '')) { kinds.push('webview2-dotnet'); evidence.push(rel(root, f)); }
  }
  return {
    pkg, pkgPath: isFile(pkgPath) ? pkgPath : null, scripts, deps,
    kinds: [...new Set(kinds)], evidence: [...new Set(evidence)],
    buildMjs: isFile(buildMjs) ? buildMjs : null, buildText, shellSources, tauriConf, ebConfigs, misc,
  };
}

function findExes(root) {
  return walk(root, { maxDepth: 7 }).filter((f) => /\.exe$/i.test(f) && !/\/(?:uninstall|unins\d*)[^/]*\.exe$/i.test(f.split(path.sep).join('/')));
}

function peInfo(file) {
  const st = fs.statSync(file);
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(Math.min(64, st.size));
    fs.readSync(fd, head, 0, head.length, 0);
    const mz = head.length >= 2 && head[0] === 0x4d && head[1] === 0x5a;
    let pe = false, machine = null;
    if (mz && head.length >= 0x40) {
      const off = head.readUInt32LE(0x3c);
      if (off > 0 && off + 6 <= st.size) {
        const b = Buffer.alloc(6);
        fs.readSync(fd, b, 0, 6, off);
        if (b.toString('latin1', 0, 4) === 'PE\0\0') {
          pe = true;
          const m = b.readUInt16LE(4);
          machine = m === 0x8664 ? 'x64' : m === 0x14c ? 'x86/anycpu' : m === 0xaa64 ? 'arm64' : '0x' + m.toString(16);
        }
      }
    }
    return { size: st.size, mz, pe, machine };
  } finally { fs.closeSync(fd); }
}

// 查找 exe 内嵌 ZIP 的中央目录条目（烛龙：/resource:site.zip,site.zip）
function embeddedZipEntries(file) {
  const buf = fs.readFileSync(file);
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf[i] === 0x50 && buf[i + 1] === 0x4b && buf[i + 2] === 0x05 && buf[i + 3] === 0x06) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  // .NET 资源中的 zip 若整体被嵌入，中央目录偏移是相对 zip 起点的；尝试直接偏移与扫描修正
  const readDir = (start) => {
    const names = [];
    let o = start;
    for (let k = 0; k < count && o + 46 <= buf.length; k++) {
      if (!(buf[o] === 0x50 && buf[o + 1] === 0x4b && buf[o + 2] === 0x01 && buf[o + 3] === 0x02)) break;
      const nlen = buf.readUInt16LE(o + 28), xlen = buf.readUInt16LE(o + 30), clen = buf.readUInt16LE(o + 32);
      names.push(buf.toString('utf8', o + 46, o + 46 + nlen));
      o += 46 + nlen + xlen + clen;
    }
    return names;
  };
  let names = readDir(off);
  if (!names.length) {
    const cd = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    if (cd >= 0) names = readDir(cd);
  }
  return names.length ? names : [];
}

// ---------------------------------------------------------------- URL rules
const NS_RE = /^(?:https?:)?\/\/(?:www\.)?(?:w3\.org\/(?:2000\/svg|1999\/xhtml|1999\/xlink|1998\/Math|2000\/xmlns|XML\/1998\/namespace|1999\/02\/22-rdf-syntax-ns|2001\/XMLSchema|XML\/1998\/namespace|TR\/)|schemas\.[a-z0-9.-]+|purl\.org\/dc\/|ns\.adobe\.com\/|inkscape\.org\/namespaces|sodipodi\.sourceforge\.net\/DTD|creativecommons\.org\/ns|www\.inkscape\.org\/namespaces)/i;
const LICENSE_RE = /^https?:\/\/(?:www\.)?(?:opensource\.org|spdx\.org|choosealicense\.com|apache\.org\/licenses|gnu\.org\/licenses|creativecommons\.org\/licenses|mozilla\.org\/(?:en-US\/)?MPL|scripts\.sil\.org\/OFL|openfontlicense\.org)/i;
const CDN_HOST_RE = /(?:^|\.)(?:fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com|jsdelivr\.net|cdnjs\.cloudflare\.com|esm\.sh|skypack\.dev|jspm\.io|jspm\.dev|esm\.run|bootcdn\.net|bootcss\.com|baomitu\.com|ajax\.googleapis\.com|code\.jquery\.com|bootstrapcdn\.com|fontawesome\.com|polyfill\.io|staticfile\.org|zhimg\.com|elemecdn\.com)$/i;
const LOCAL_HOST_RE = /^(?:localhost|127(?:\.\d+){3}|0\.0\.0\.0|\[::1\]|::1)(?::\d+)?$/i;
const REMOTE_ASSET_RE = new RegExp('\\.(?:' + ASSET_EXT + ')(?:[?#]|$)', 'i');

function hostOf(url) {
  const u = url.replace(/^https?:/i, '').replace(/^\/\//, '');
  return u.split(/[\/?#]/)[0].toLowerCase();
}

const LOADER_BEFORE_RE = /(?:\b(?:src|href|poster|srcset|data|action|formaction|xlink:href)\s*=\s*["']?\s*|\burl\(\s*["']?\s*|@import\s+(?:url\(\s*)?["']?\s*|\bimport\s*\(\s*["'`]\s*|\bimport\s+(?:[\w*{}$,\s]+\s+from\s+)?["']\s*|\bexport\s+[\w*{}$,\s]+\s+from\s*["']\s*|\bfetch\s*\(\s*["'`]\s*|new\s+Audio\s*\(\s*["'`]\s*|new\s+FontFace\s*\([^)]*?["'`]\s*|importScripts\s*\(\s*["'`]\s*|new\s+(?:Worker|SharedWorker)\s*\(\s*["'`]\s*|\.open\s*\(\s*["'][A-Za-z]+["']\s*,\s*["'`]\s*|new\s+URL\s*\(\s*["'`]\s*|\bload(?:Async)?\s*\(\s*["'`]\s*|setAttribute\s*\(\s*["'](?:src|href)["']\s*,\s*["'`]\s*)$/i;

function loaderContext(text, offset) {
  return LOADER_BEFORE_RE.test(text.slice(Math.max(0, offset - 200), offset));
}

// ---------------------------------------------------------------- audit
function audit(opt) {
  const root = path.resolve(opt.root);
  if (!isDir(root)) throw Object.assign(new Error('目标目录不存在或不是目录: ' + root), { badArgs: true });
  const layout = detectLayout(root, opt.siteDir);
  const pack = detectPackaging(root);
  const site = layout.siteDir;

  // ---------- 打包形态 / exe 发现（先做，供根路径判定使用） ----------
  const exes = findExes(root);
  const shellTexts = [];
  for (const f of pack.shellSources) shellTexts.push({ file: f, text: readText(f) || '' });
  if (pack.buildMjs) shellTexts.push({ file: pack.buildMjs, text: pack.buildText });
  // Electron 主进程
  const electronMainCandidates = [];
  if (pack.kinds.includes('electron')) {
    const mainField = pack.pkg && typeof pack.pkg.main === 'string' ? pack.pkg.main : null;
    for (const c of [mainField, 'electron/main.js', 'electron/main.cjs', 'electron/main.mjs', 'electron/main.ts', 'main.js', 'main.cjs', 'electron.js', 'src/main/index.js', 'src/main/index.ts', 'electron-main.js'].filter(Boolean)) {
      const p = path.join(root, c);
      if (isFile(p) && !electronMainCandidates.includes(p)) electronMainCandidates.push(p);
    }
  }
  const electronMainTexts = electronMainCandidates.map((f) => ({ file: f, text: readText(f) || '' }));
  const tauriTexts = [];
  if (pack.tauriConf) tauriTexts.push({ file: pack.tauriConf, text: readText(pack.tauriConf) || '' });
  const customScriptTexts = pack.evidence.filter((e) => /\.(mjs|cjs|js|ts|ps1|bat|cmd|sh|py|nsi|iss|csproj)$/i.test(e)).map((e) => ({ file: path.join(root, e), text: readText(path.join(root, e)) || '' }));
  const allShell = [...shellTexts, ...electronMainTexts, ...tauriTexts, ...customScriptTexts];

  // 壳是否通过本地 HTTP / 虚拟主机提供站点（此时根路径 /assets 可用）
  let rootPathSafe = null;
  for (const s of allShell) {
    if (/SetVirtualHostNameToFolderMapping|WebResourceRequested|HttpListener|new\s+http\.Server|createServer\s*\(|protocol\.(?:handle|registerFileProtocol|registerBufferProtocol|registerStreamProtocol)|RegisterCustomScheme|app:\/\/|https?:\/\/(?:app|localhost)[./]|127\.0\.0\.1|localhost:\d|tauri:\/\//i.test(s.text)) {
      rootPathSafe = rel(root, s.file);
      break;
    }
  }
  if (!rootPathSafe && pack.kinds.includes('tauri')) rootPathSafe = 'Tauri 自定义协议（tauri://localhost / http://tauri.localhost）';

  // ---------- WEB-01 index.html ----------
  const siteFiles = site ? walk(site, { maxDepth: 20 }) : [];
  const indexPath = site ? path.join(site, 'index.html') : null;
  if (!site) {
    add('P0', 'WEB-01', '.', null, '未找到网页静态包目录（release/site、site、dist、build、public 或根目录 index.html）。请先执行 Web 构建，或用 --site-dir 指定。');
  } else if (!isFile(indexPath)) {
    add('P0', 'WEB-01', rel(root, site), null, '静态包目录中缺少 index.html。');
  } else {
    const html = readText(indexPath) || '';
    if (!html.trim()) add('P0', 'WEB-01', rel(root, indexPath), 1, 'index.html 为空文件。');
    else {
      const hasCanvas = /<canvas\b/i.test(html);
      const hasModule = /<script\b[^>]*type\s*=\s*["']?module/i.test(html);
      const hasScript = /<script\b/i.test(html);
      if (!hasCanvas && !hasScript) add('P0', 'WEB-01', rel(root, indexPath), 1, 'index.html 既没有 <canvas>，也没有 <script> 入口，无法启动游戏。');
      else if (!hasCanvas && !hasModule) add('P1', 'WEB-01', rel(root, indexPath), 1, 'index.html 未发现 <canvas> 或 type="module" 入口；请确认入口脚本会创建 WebGL 画布。');
      if (!/<!doctype\s+html/i.test(html)) add('P2', 'WEB-01', rel(root, indexPath), 1, 'index.html 缺少 <!DOCTYPE html>。');
      if (!/<meta\b[^>]*charset/i.test(html)) add('P2', 'WEB-01', rel(root, indexPath), 1, 'index.html 缺少 charset 声明，中文 UI 可能乱码。');
      if (site === root && /<script\b[^>]*src\s*=\s*["']\/?src\//i.test(html) && isDir(path.join(root, 'src'))) {
        add('P1', 'WEB-01', rel(root, indexPath), lineIndex(html)(html.search(/<script\b[^>]*src\s*=\s*["']\/?src\//i)), '审计对象是源码入口 index.html（引用 /src/），不是构建产物。请先构建 release/site 或 dist 后再审计产物。');
      }
    }
  }

  // ---------- WEB-02 构建脚本 / vite base ----------
  let viteBase = null, viteBaseFile = null;
  for (const vf of ['vite.config.js', 'vite.config.ts', 'vite.config.mjs', 'vite.config.mts', 'vite.config.cjs']) {
    const p = path.join(root, vf);
    if (!isFile(p)) continue;
    const t = readText(p) || '';
    viteBaseFile = vf;
    const m = t.match(/\bbase\s*:\s*['"`]([^'"`]*)['"`]/);
    viteBase = m ? m[1] : '/';
    if (!(viteBase.startsWith('./') || viteBase === '.')) {
      add('P1', 'WEB-02', vf, m ? lineIndex(t)(m.index) : 1, `vite 配置 base=${JSON.stringify(viteBase)}${m ? '' : '（未设置，默认 "/"）'}，产物会使用根路径 /assets/...；以 file:// 打开或放入相对路径壳时会 404。建议 base: './'。`);
    }
  }
  const isSourceRepo = !!(pack.pkgPath || pack.buildMjs || isDir(path.join(root, 'src')) || viteBaseFile || pack.kinds.length);
  const webScripts = Object.entries(pack.scripts).filter(([k, v]) => /^(build|build:web|build:site|web:build|release:web)$/i.test(k) || (/build/i.test(k) && /\b(vite build|webpack|esbuild|rollup|parcel build|tools\/build\.mjs)\b/.test(String(v))));
  const zhulongWebBuild = !!(pack.buildMjs && /release\/site|site\s*=/.test(pack.buildText));
  if (pack.pkg && pack.pkg.__parseError) add('P1', 'WEB-02', 'package.json', 1, 'package.json 解析失败。');
  if (isSourceRepo && !webScripts.length && !zhulongWebBuild) {
    const other = pack.misc.find((f) => /(?:^|\/)(?:build|package)[-_.]?(?:web|site)?\.(?:mjs|js|sh|bat|ps1)$/i.test(f));
    if (other) add('P1', 'WEB-02', rel(root, other), null, 'package.json 中没有 build / build:web 脚本，但存在构建脚本文件 ' + rel(root, other) + '；请在 package.json 或 README 中登记一键命令。');
    else add('P0', 'WEB-02', pack.pkgPath ? 'package.json' : '.', null, '源码仓库缺少 Web 一键构建脚本（package.json 的 build / build:web，或 tools/build.mjs 产出 release/site）。');
  }
  if (!isSourceRepo) notes.push('审计对象判定为发布目录（未发现 package.json / tools/build.mjs / src/），构建脚本项按产物是否存在判定。');

  // ---------- 扫描站点文件：CDN / 路径 / 缺失 ----------
  const scanFiles = siteFiles.filter((f) => SCAN_EXT.has(path.extname(f).toLowerCase()));
  const rootAbsRefs = [];
  const assetExtEnd = new RegExp('\\.(?:' + ASSET_EXT + ')$', 'i');

  const resolveLocal = (raw, fromFile, mode) => {
    let ref = raw.trim();
    if (!ref || ref.startsWith('#')) return null;
    if (/^(?:data|blob|javascript|mailto|tel|about):/i.test(ref)) return null;
    if (/^(?:https?:)?\/\//i.test(ref) || /^https?:/i.test(ref) || /^file:/i.test(ref)) return null;
    ref = ref.split('#')[0].split('?')[0];
    if (!ref) return null;
    try { ref = decodeURIComponent(ref); } catch {}
    if (ref.includes('${') || /[*<>|]/.test(ref) || ref.includes('`')) return { dynamic: true, ref };
    if (/^[A-Za-z]:[\\/]/.test(ref) || /^\/(?:Users|home)\//.test(ref)) return null;
    const cands = [];
    if (ref.startsWith('/')) cands.push(path.join(site, ref));
    else if (mode === 'js-doc') cands.push(path.resolve(site, ref), path.resolve(path.dirname(fromFile), ref));
    else if (mode === 'module') cands.push(path.resolve(path.dirname(fromFile), ref), path.resolve(site, ref));
    else cands.push(path.resolve(path.dirname(fromFile), ref));
    const uniq = [...new Set(cands)];
    const hit = uniq.find((c) => fs.existsSync(c));
    return { ref, cands: uniq, hit: hit || null };
  };

  const missing = (file, line, raw, res, what) => {
    if (!res || res.dynamic || res.hit) return;
    // 目录引用（以 / 结尾）若目录存在则放过
    add('P0', 'PATH-04', rel(root, file), line, `${what} 引用的本地文件不存在: ${raw}（查找: ${res.cands.map((c) => rel(root, c)).join(' | ')}）`, { ref: raw });
  };

  const checkAbs = (file, line, raw, inComment) => {
    const s = raw.trim();
    if (/^file:\/\//i.test(s)) { add('P0', 'PATH-01', rel(root, file), line, '硬编码 file:// 本地路径: ' + s, { ref: s }); return true; }
    if (/^(?:[A-Za-z]:[\\/]|\\\\)/.test(s)) { add('P0', 'PATH-01', rel(root, file), line, '硬编码 Windows 本地绝对路径: ' + s, { ref: s }); return true; }
    if (/^\/(?:Users|home)\/[^/\s]+\//.test(s)) { add('P0', 'PATH-01', rel(root, file), line, '硬编码本机绝对路径: ' + s, { ref: s }); return true; }
    return false;
  };

  const checkLocalhost = (file, line, url) => {
    add('P0', 'PATH-02', rel(root, file), line, '生产构建中硬编码开发服务器地址: ' + url, { ref: url });
  };

  const noteRootAbs = (file, line, raw) => {
    rootAbsRefs.push({ file: rel(root, file), line, ref: raw });
  };

  for (const file of scanFiles) {
    const text = readText(file);
    if (text == null) continue;
    const kind = kindOf(file);
    const mask = maskSource(text, kind);
    const lineOf = lineIndex(text);

    // ===== 1. 外链扫描 =====
    const urlRe = /(?:https?:)?(?:\/\/|\\\/\\\/)[A-Za-z0-9\[][^\s"'`<>()\\{}\]^|]*/gi;
    let um;
    while ((um = urlRe.exec(text))) {
      let url = um[0].replace(/\\\//g, '/');
      url = url.replace(/[.,;]+$/, '');
      const off = um.index;
      const protoRel = !/^https?:/i.test(url);
      const prevCh = off > 0 ? text[off - 1] : '';
      if (protoRel) {
        // 协议相对地址必须位于字符串/属性值中，且前面是引号、括号、= 或空白；排除 // 注释与路径中的双斜杠
        if (kind === 'js' && mask[off] === 1) continue;
        if (prevCh && !/["'`(=,\s\[]/.test(prevCh)) continue;
        if (kind === 'js' && mask[off] !== 2 && mask[off] !== 0) continue;
        if (!/^(?:https?:)?\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+/i.test(url)) continue;
      } else if (/[A-Za-z0-9]/.test(prevCh)) continue;
      const host = hostOf(url);
      const line = lineOf(off);
      const inComment = mask[off] === 1 || (off > 0 && mask[off - 1] === 1 && mask[off] !== 2);
      if (NS_RE.test(url)) continue;
      if (LOCAL_HOST_RE.test(host)) {
        if (!inComment) checkLocalhost(file, line, url);
        else add('P2', 'PATH-02', rel(root, file), line, '注释中出现 localhost 地址: ' + url, { ref: url });
        continue;
      }
      const loader = loaderContext(text, off);
      const cdn = CDN_HOST_RE.test(host) || /(?:^|\.)cdn[.-]/i.test(host) || /^cdn\./i.test(host);
      const remoteAsset = REMOTE_ASSET_RE.test(url);
      if (inComment && !loader) {
        if (cdn) add('P1', 'CDN-01', rel(root, file), line, '注释中出现 CDN 地址（不会被加载，但需确认不是遗留的外链配置）: ' + url, { ref: url });
        continue; // 注释 / 许可证 URL
      }
      if (loader || cdn || remoteAsset) {
        const why = loader ? '被加载引用（src/href/url()/import/fetch/Audio/FontFace 等）' : cdn ? 'CDN 主机' : '远程资源文件';
        add('P0', 'CDN-01', rel(root, file), line, `外部网络资源${inComment ? '（位于注释内的加载语句）' : ''}：${url} —— ${why}。离线 / exe 环境必须改为随包本地资源。`, { ref: url });
        continue;
      }
      if (LICENSE_RE.test(url)) continue;
      if (kind === 'js' && mask[off] !== 2 && !inComment) continue;
      add(inComment ? 'P2' : 'P1', 'CDN-01', rel(root, file), line, `${inComment ? '注释中的' : ''}外部 URL（未识别为资源加载，请人工确认不会在运行时联网）: ${url}`, { ref: url });
    }
    // 裸 "http://localhost" 不带后续路径的情况
    const bareLocal = /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?(?=[\s"'`/]|$)/gi;
    // 已由 urlRe 覆盖（urlRe 要求主机后至少一个字符，localhost 本身已匹配）
    void bareLocal;

    // ===== 2. 本地绝对路径（字符串中） =====
    const absRe = /(?:file:\/\/[^\s"'`<>)]*|(?<![A-Za-z0-9])[A-Za-z]:[\\/][^\s"'`<>)]*|\/(?:Users|home)\/[^\s"'`<>)]+)/g;
    let am;
    while ((am = absRe.exec(text))) {
      const off = am.index;
      const line = lineOf(off);
      const inComment = mask[off] === 1;
      const s = am[0];
      if (/^[A-Za-z]:[\\/]/.test(s) && !/^[A-Za-z]:[\\/](?:Users|Program Files|Windows|home|[^\\/]+[\\/])/i.test(s)) continue;
      if (inComment) { add('P2', 'PATH-01', rel(root, file), line, '注释中出现本机绝对路径: ' + s, { ref: s }); continue; }
      checkAbs(file, line, s, inComment);
    }

    // ===== 2b. 引用收集 =====
    const refs = [];
    if (kind === 'html' || kind === 'svg') {
      const attrRe = /\b(src|href|poster|data|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
      let m;
      while ((m = attrRe.exec(text))) {
        const val = m[2] ?? m[3] ?? m[4] ?? '';
        const off = m.index + m[0].indexOf(val, m[0].search(/[=]/) + 1);
        if (mask[m.index] === 1) continue;
        const tagStart = text.lastIndexOf('<', m.index);
        const tag = (text.slice(tagStart + 1).match(/^\/?([\w:-]+)/) || [])[1] || '';
        refs.push({ val, off, attr: m[1].toLowerCase(), tag: tag.toLowerCase(), mode: 'file' });
      }
      const srcsetRe = /\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
      while ((m = srcsetRe.exec(text))) {
        const val = m[1] ?? m[2] ?? '';
        for (const part of val.split(',')) {
          const u = part.trim().split(/\s+/)[0];
          if (u) refs.push({ val: u, off: m.index, attr: 'srcset', tag: 'img', mode: 'file' });
        }
      }
    }
    if (kind === 'css' || kind === 'html' || kind === 'svg' || kind === 'js') {
      const cssUrl = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))\s*\)/gi;
      let m;
      while ((m = cssUrl.exec(text))) {
        const val = (m[1] ?? m[2] ?? m[3] ?? '').trim();
        const off = m.index + m[0].indexOf(val);
        if (mask[m.index] === 1) continue;
        // JS 中的 url() 只在看起来像 CSS 片段时处理
        refs.push({ val, off, attr: 'url', tag: 'css', mode: kind === 'js' ? 'js-doc' : 'file' });
      }
      const imp = /@import\s+(?!url\()(?:"([^"]*)"|'([^']*)')/gi;
      while ((m = imp.exec(text))) {
        const val = m[1] ?? m[2];
        if (mask[m.index] === 1) continue;
        refs.push({ val, off: m.index, attr: '@import', tag: 'css', mode: 'file' });
      }
    }
    if (kind === 'js' || kind === 'html') {
      // 静态资源字符串
      const strRe = /(["'`])((?:\.{1,2}\/|\/)?(?:[^"'`\n\s]|\$\{[^}]*\})*?\.(?:png|jpe?g|webp|avif|gif|svg|ico|woff2|woff|ttf|otf|eot|mp3|ogg|oga|wav|m4a|flac|glb|gltf|bin|hdr|exr|ktx2|json|wasm|mp4|webm))(?:[?#][^"'`\n]*)?\1/gi;
      let m;
      while ((m = strRe.exec(text))) {
        const val = m[2];
        const off = m.index + 1;
        if (mask[m.index] === 1) continue;
        if (/^(?:https?:)?\/\//i.test(val) || /^https?:/i.test(val)) continue;
        if (/\s/.test(val) || val.length > 300) continue;
        if (/^\.[A-Za-z0-9]+$/.test(val)) continue; // 仅扩展名的拼接后缀，如 '.ogg'
        if (/[*?<>|]/.test(val.replace(/\$\{[^}]*\}/g, ''))) continue;
        const before = text.slice(Math.max(0, m.index - 40), m.index);
        const isImport = /(?:\bfrom\s*|\bimport\s*\(?\s*|\bexport\s*)$/.test(before);
        refs.push({ val, off, attr: isImport ? 'import' : 'string', tag: 'js', mode: isImport || /import\.meta\.url/.test(text.slice(m.index, m.index + 80)) ? 'module' : 'js-doc', dynamic: val.includes('${') });
      }
      // 动态前缀：`assets/audio-${name}.ogg` 或 'assets/' + name
      const dynRe = /(["'`])((?:\.{1,2}\/|\/)?[\w./-]+\/)\$\{/g;
      let d;
      while ((d = dynRe.exec(text))) {
        if (mask[d.index] === 1) continue;
        refs.push({ val: d[2], off: d.index + 1, attr: 'dynamic-prefix', tag: 'js', mode: 'js-doc', prefixOnly: true });
      }
      // JS 模块导入 .js
      const modRe = /(?:\bimport\s*(?:[\w*{}$,\s]+\s+from\s*)?|\bexport\s+[\w*{}$,\s]+\s+from\s*|\bimport\s*\(\s*)(["'])(\.{1,2}\/[^"']+\.m?js)\1/g;
      while ((m = modRe.exec(text))) {
        if (mask[m.index] === 1) continue;
        refs.push({ val: m[2], off: m.index, attr: 'import', tag: 'js', mode: 'module' });
      }
    }
    if (kind === 'json' || kind === 'webmanifest') {
      const j = readJson(file);
      if (j && Array.isArray(j.icons)) {
        for (const ic of j.icons) if (ic && typeof ic.src === 'string') {
          const off = Math.max(0, text.indexOf(ic.src));
          refs.push({ val: ic.src, off, attr: 'src', tag: 'manifest', mode: 'file' });
        }
      }
    }

    const seenRef = new Set();
    for (const r of refs) {
      const val = r.val.trim();
      if (!val) continue;
      const key = r.off + '|' + val;
      if (seenRef.has(key)) continue;
      seenRef.add(key);
      const line = lineOf(r.off);
      if (val.startsWith('#') || /^(?:data|blob|javascript|mailto|tel|about):/i.test(val)) continue;
      if (/^(?:https?:)?\/\//i.test(val) || /^https?:/i.test(val)) continue; // 外链已在 CDN 扫描中处理
      if (checkAbs(file, line, val, false)) continue;
      if (/^\/(?!\/)/.test(val)) {
        // 根路径引用
        if (r.attr === 'string' && !assetExtEnd.test(val.split(/[?#]/)[0]) ) { /* 仍记录 */ }
        if (!/^\/(?:Users|home)\//.test(val)) noteRootAbs(file, line, val);
      }
      if (r.prefixOnly) {
        const dirA = path.resolve(site, r.val);
        const dirB = path.resolve(path.dirname(file), r.val);
        if (!isDir(dirA) && !isDir(dirB) && !r.val.startsWith('/')) {
          add('P1', 'PATH-04', rel(root, file), line, `动态资源前缀目录不存在: ${r.val}${'${...}'}（查找: ${rel(root, dirA)} | ${rel(root, dirB)}）`, { ref: r.val });
        }
        continue;
      }
      if (r.dynamic || val.includes('${')) continue;
      // HTML 中非资源型链接：外站锚点已排除；页面跳转 .html 也检查
      if ((kind === 'html' || kind === 'svg') && r.attr === 'href' && !['link', 'a', 'use', 'image'].includes(r.tag)) continue;
      if (r.tag === 'a' && !/\.[a-z0-9]+(?:[?#]|$)/i.test(val)) continue;
      const mode = r.mode;
      const res = resolveLocal(val, file, mode);
      if (!res) continue;
      if (res.hit && fs.existsSync(res.hit) && isDir(res.hit) && !val.endsWith('/')) {
        // 引用到目录：若是 html 入口目录则看 index
        if (!isFile(path.join(res.hit, 'index.html'))) add('P1', 'PATH-04', rel(root, file), line, `引用指向目录而非文件: ${val}`, { ref: val });
        continue;
      }
      const what = r.attr === 'string' ? 'JS 资源字符串' : r.attr === 'import' ? '模块导入' : `${r.tag === 'css' ? 'CSS' : r.tag} ${r.attr}`;
      missing(file, line, val, res, what);
    }
  }

  // 根路径引用定级
  if (rootAbsRefs.length) {
    const sev = rootPathSafe ? 'P2' : 'P1';
    for (const r of rootAbsRefs) {
      add(sev, 'PATH-03', r.file, r.line, `根路径引用 ${r.ref}：以 file:// 打开或相对路径壳内会解析到磁盘根目录。` + (rootPathSafe ? `已检测到本地服务/虚拟主机壳（${rootPathSafe}），降为提示。` : '建议改为相对路径（./assets/...），或确认 exe 壳通过本地 HTTP/虚拟主机加载。'), { ref: r.ref });
    }
  }

  // ---------- exe 与壳 ----------
  const exeReports = [];
  for (const e of exes) {
    const info = peInfo(e);
    const rec = { file: rel(root, e), ...info, embeddedZip: null };
    if (!info.mz) add('P0', 'WIN-02', rel(root, e), null, `.exe 不是有效 PE 文件：缺少 MZ 文件头（实际前两字节非 0x4D 0x5A），大小 ${info.size} 字节。`);
    else if (!info.pe) add('P0', 'WIN-02', rel(root, e), null, '.exe 有 MZ 头但缺少 PE\0\0 签名，文件可能损坏或不是 Windows 可执行文件。');
    if (info.size === 0) add('P0', 'WIN-02', rel(root, e), null, '.exe 大小为 0。');
    else if (info.size < MIN_EXE_BYTES) add(opt.requireExe ? 'P0' : 'P1', 'WIN-02', rel(root, e), null, `.exe 体积仅 ${info.size} 字节，低于非平凡阈值 ${MIN_EXE_BYTES} 字节，疑似桩文件或截断。`);
    if (info.mz) {
      const entries = embeddedZipEntries(e);
      if (entries && entries.length) {
        rec.embeddedZip = { entries: entries.length, hasIndex: entries.some((n) => /(^|\/)index\.html$/i.test(n)) };
        if (!rec.embeddedZip.hasIndex) add('P1', 'WIN-02', rel(root, e), null, `exe 内嵌 ZIP 共 ${entries.length} 个条目，但未发现 index.html。`);
        else notes.push(`${rel(root, e)} 内嵌站点 ZIP：${entries.length} 个条目，含 index.html。`);
      }
    }
    // Electron 解包目录：同级 resources/app.asar 或 resources/app
    const dir = path.dirname(e);
    if (isDir(path.join(dir, 'resources'))) {
      const hasApp = isFile(path.join(dir, 'resources', 'app.asar')) || isFile(path.join(dir, 'resources', 'app', 'index.html')) || isDir(path.join(dir, 'resources', 'app'));
      rec.electronResources = hasApp;
      if (!hasApp) add('P0', 'WIN-02', rel(root, dir), null, 'Electron 解包目录缺少 resources/app.asar 或 resources/app。');
      if (!isFile(path.join(dir, 'icudtl.dat')) && !isFile(path.join(dir, 'resources.pak'))) add('P1', 'WIN-02', rel(root, dir), null, 'Electron 解包目录缺少 icudtl.dat / resources.pak 等运行时文件。');
    }
    exeReports.push(rec);
  }
  if (!exes.length) {
    if (opt.requireExe) add('P0', 'WIN-02', '.', null, '未找到任何 .exe 产物，且指定了 --require-exe。');
    else add(isSourceRepo ? 'P2' : 'P1', 'WIN-02', '.', null, '未找到已构建的 .exe 产物（源码阶段可接受；交付发布包时请加 --require-exe 复核）。');
  }

  // 烛龙式发布目录：release/ 下应有 exe 或说明
  const releaseDir = site && path.basename(site) === 'site' ? path.dirname(site) : (isDir(path.join(root, 'release')) ? path.join(root, 'release') : null);

  // ---------- WIN-01 打包配置 ----------
  const winScripts = Object.entries(pack.scripts).filter(([k, v]) => /win/i.test(k) || /electron-builder|tauri build|electron-packager|tools\/build\.mjs\s+win/i.test(String(v)));
  const zhulongWin = !!(pack.buildMjs && (/\bwin\b/.test(pack.buildText) && /\.exe/i.test(pack.buildText)));
  let packagingFound = pack.kinds.length > 0 || winScripts.length > 0 || zhulongWin;
  if (!packagingFound && exes.length && !isSourceRepo) {
    notes.push('发布目录中存在 .exe，但没有源码打包配置；按产物完整性审计。');
    packagingFound = true;
  }
  if (!packagingFound) {
    add('P0', 'WIN-01', '.', null, '未发现 Windows 打包配置或脚本（Electron electron-builder / package.json build、Tauri src-tauri/tauri.conf.json、烛龙式 tools/build.mjs win + build/win/*.cs、WebView2/NSIS/Inno/PyInstaller、build-win.* / package-win.*）。');
  }

  // 应用名 / 窗口 / GPU / 图标 / 站点路径
  const cfg = { appName: null, window: null, gpuDisabled: [], icons: [], siteRefs: [] };
  const scanCfgText = (file, text, label) => {
    const lineOf = lineIndex(text);
    const dis = /--disable-gpu\b|appendSwitch\s*\(\s*['\"]disable-gpu|disable-gpu-compositing|disableHardwareAcceleration\s*\(|hardwareAcceleration\s*:\s*false|"hardwareAcceleration"\s*:\s*false|--disable-accelerated-2d-canvas/gi;
    let m;
    while ((m = dis.exec(text))) {
      cfg.gpuDisabled.push(rel(root, file));
      add('P0', 'WIN-01', rel(root, file), lineOf(m.index), `检测到关闭 GPU/硬件加速的配置 ${m[0]}，WebGL2 会退化为软件渲染，无法保证 60 FPS。`);
    }
  };
  for (const s of allShell) scanCfgText(s.file, s.text);

  if (pack.kinds.includes('electron')) {
    const b = (pack.pkg && pack.pkg.build) || {};
    let eb = b;
    if (!pack.pkg?.build && pack.ebConfigs.length) {
      const t = readText(pack.ebConfigs[0]) || '';
      eb = { __text: t };
    }
    const mainField = pack.pkg && pack.pkg.main;
    if (!mainField) add('P1', 'WIN-01', 'package.json', null, 'Electron 项目 package.json 缺少 main 主进程入口。');
    else if (!isFile(path.join(root, mainField))) add('P0', 'WIN-01', 'package.json', null, 'Electron 主进程入口不存在: ' + mainField);
    if (!winScripts.length && !(b.win)) add('P1', 'WIN-01', 'package.json', null, '未发现 Windows 打包脚本（如 build:win / electron-builder --win）或 build.win 配置。');
    cfg.appName = b.productName || (pack.pkg && (pack.pkg.productName || pack.pkg.name)) || null;
    const icon = (b.win && b.win.icon) || b.icon;
    if (icon && typeof icon === 'string') cfg.icons.push({ file: 'package.json', icon });
    const files = b.files || b.extraResources;
    if (files) cfg.siteRefs.push(JSON.stringify(files));
    for (const mt of electronMainTexts) {
      const w = mt.text.match(/width\s*:\s*(\d+)/), h = mt.text.match(/height\s*:\s*(\d+)/);
      if (/fullscreen\s*:\s*true/.test(mt.text)) cfg.window = 'fullscreen';
      else if (w && h) cfg.window = `${w[1]}x${h[1]}`;
      const load = mt.text.match(/loadFile\s*\(\s*(?:path\.join\s*\([^)]*\)|[^)]*)\)/);
      if (load) cfg.siteRefs.push(rel(root, mt.file) + ': ' + load[0].replace(/\s+/g, ' '));
      if (/loadURL\s*\(\s*["'`]https?:\/\/(?:localhost|127\.0\.0\.1)/.test(mt.text) && !/isDev|NODE_ENV|app\.isPackaged|!app\.isPackaged/.test(mt.text)) {
        add('P0', 'PATH-02', rel(root, mt.file), lineIndex(mt.text)(mt.text.search(/loadURL/)), 'Electron 主进程无条件 loadURL 到 localhost 开发服务器，打包后离线无法加载。');
      }
    }
    if (!electronMainTexts.length) add('P1', 'WIN-01', '.', null, '未能定位 Electron 主进程文件，无法核对窗口尺寸与 GPU 开关。');
  }

  if (pack.kinds.includes('tauri') && pack.tauriConf) {
    const tj = readJson(pack.tauriConf);
    const trel = rel(root, pack.tauriConf);
    if (tj && tj.__parseError && pack.tauriConf.endsWith('.json')) add('P0', 'WIN-01', trel, 1, 'tauri.conf.json 解析失败。');
    else if (tj && !tj.__parseError) {
      cfg.appName = tj.productName || tj.package?.productName || cfg.appName;
      const win = tj.app?.windows?.[0] || tj.tauri?.windows?.[0];
      if (win) cfg.window = win.fullscreen ? 'fullscreen' : `${win.width}x${win.height}`;
      const fd = tj.build?.frontendDist || tj.build?.distDir;
      if (typeof fd === 'string') cfg.siteRefs.push(trel + ' frontendDist=' + fd);
      const icons = tj.bundle?.icon || tj.tauri?.bundle?.icon || [];
      for (const ic of icons) cfg.icons.push({ file: trel, icon: ic, base: path.dirname(pack.tauriConf) });
      if (tj.build && !winScripts.length && !Object.values(pack.scripts).some((s) => /tauri/.test(String(s)))) add('P1', 'WIN-01', 'package.json', null, 'Tauri 项目未发现 tauri build 脚本。');
    }
  }

  if (pack.shellSources.length || zhulongWin) {
    const cs = shellTexts.filter((s) => /\.cs$/i.test(s.file));
    if (pack.buildMjs && /build\/win|\.cs/.test(pack.buildText) && !cs.length) add('P0', 'WIN-01', 'tools/build.mjs', null, '构建脚本引用 Windows 壳源码（build/win），但 build/win 下没有 .cs 壳源码。');
    for (const s of cs) {
      const t = s.text;
      const title = t.match(/\.Text\s*=\s*"([^"]+)"/) || t.match(/AssemblyTitle\s*\(\s*"([^"]+)"/);
      if (title) cfg.appName = cfg.appName || title[1];
      if (/WindowState\s*=\s*FormWindowState\.Maximized|FormBorderStyle\s*=\s*FormBorderStyle\.None/.test(t)) cfg.window = cfg.window || 'maximized/borderless';
      const w = t.match(/(?:ClientSize|Size)\s*=\s*new\s+Size\s*\(\s*(\d+)\s*,\s*(\d+)/);
      if (w) cfg.window = cfg.window || `${w[1]}x${w[2]}`;
      if (!/WebView2|CoreWebView2|WebBrowser|CefSharp/i.test(t)) add('P1', 'WIN-01', rel(root, s.file), 1, '壳源码中未发现 WebView2/WebBrowser 控件，无法确认其加载网页游戏。');
      if (/CoreWebView2|WebView2/i.test(t) && !/SetVirtualHostNameToFolderMapping|NavigateToString|WebResourceRequested/i.test(t)) {
        notes.push(rel(root, s.file) + ' 使用 WebView2，但未发现虚拟主机映射；若以 file:// 加载，请确保资源全部为相对路径。');
      }
    }
    if (pack.buildMjs) {
      const iconM = [...pack.buildText.matchAll(/build\/win\/([\w.-]+\.ico)/g)].map((m) => 'build/win/' + m[1]);
      for (const ic of iconM) cfg.icons.push({ file: 'tools/build.mjs', icon: ic });
      if (/site\.zip/.test(pack.buildText)) cfg.siteRefs.push('tools/build.mjs: release/site -> site.zip -> exe resource');
      if (!/win32icon/.test(pack.buildText) && !iconM.length) add('P1', 'WIN-01', 'tools/build.mjs', null, 'Windows 构建未配置图标（/win32icon 或 .ico）。');
    }
    if (!zhulongWin && pack.buildMjs) add('P1', 'WIN-01', 'tools/build.mjs', null, 'tools/build.mjs 未体现 Windows（win）构建分支。');
    const winScriptsNamed = pack.evidence.filter((e) => /build\.mjs$/.test(e));
    void winScriptsNamed;
  }

  if (packagingFound && isSourceRepo) {
    if (!cfg.appName) add('P1', 'WIN-01', '.', null, '未能从打包配置中识别应用名（productName / 窗口标题 / AssemblyTitle）。');
    if (!cfg.window) add('P1', 'WIN-01', '.', null, '未能确认窗口默认 1080p 或全屏策略（width/height 1920x1080、fullscreen、Maximized）。');
    else if (!/fullscreen|maximized/i.test(cfg.window) && !/1920x1080/.test(cfg.window)) add('P2', 'WIN-01', '.', null, '窗口默认尺寸为 ' + cfg.window + '，不是 1920x1080 或全屏；请确认缩放自适应。');
    if (!cfg.icons.length) add('P1', 'WIN-01', '.', null, '未发现应用图标配置（.ico / icon 路径）。');
    for (const ic of cfg.icons) {
      const base = ic.base || root;
      const p = path.isAbsolute(ic.icon) ? ic.icon : path.join(base, ic.icon);
      const alt = path.join(root, ic.icon);
      if (!fs.existsSync(p) && !fs.existsSync(alt)) add('P1', 'WIN-01', ic.file, null, '配置的图标文件不存在: ' + ic.icon);
    }
    // 站点打包路径与实际站点目录是否一致
    if (site && cfg.siteRefs.length) {
      const siteRel = rel(root, site);
      const joined = cfg.siteRefs.join(' ');
      const mentioned = ['release/site', 'dist', 'build', 'public', 'out', 'www'].filter((d) => joined.includes(d));
      if (mentioned.length && !mentioned.some((d) => siteRel === d || siteRel.endsWith('/' + d) || d === siteRel)) {
        add('P1', 'WIN-01', '.', null, `打包配置引用的站点目录（${mentioned.join(', ')}）与审计到的静态包目录（${siteRel}）不一致。`);
      }
    }
    if (site && pack.buildMjs && /release\/site/.test(pack.buildText) && rel(root, site) !== 'release/site' && !opt.siteDir) {
      add('P1', 'WIN-01', 'tools/build.mjs', null, '构建脚本产出 release/site，但实际审计的静态包是 ' + rel(root, site) + '。');
    }
  }

  // 发布目录附属文件（烛龙：说明.txt、第三方许可.txt）
  if (releaseDir && layout.conventions.some((c) => c.startsWith('zhulong') || c.startsWith('release-dir'))) {
    const listing = isDir(releaseDir) ? fs.readdirSync(releaseDir) : [];
    if (!listing.some((n) => /说明|readme/i.test(n))) add('P2', 'DOC-01', rel(root, releaseDir), null, '发布目录缺少 说明.txt / README（烛龙式发布包含 说明.txt）。');
  }

  // ---------- DOC-01 README ----------
  const docs = [];
  for (const d of [root, releaseDir].filter(Boolean)) {
    if (!isDir(d)) continue;
    for (const n of fs.readdirSync(d)) if (/^(readme|说明|构建说明|build)/i.test(n) && /\.(md|txt)$/i.test(n)) docs.push(path.join(d, n));
  }
  if (isSourceRepo) {
    if (!docs.length) add('P1', 'DOC-01', '.', null, '缺少 README / 构建说明，无法核对依赖安装、Web 构建与 Windows 打包命令（D4-04）。');
    else {
      const docText = docs.map((d) => readText(d) || '').join('\n');
      const mentionsWeb = /npm run build|pnpm build|yarn build|tools\/build\.mjs|vite build|build:web/i.test(docText);
      const mentionsWin = /\.exe|build:win|build\.mjs win|tauri build|electron-builder|windows/i.test(docText);
      if (!mentionsWeb) add('P1', 'DOC-01', rel(root, docs[0]), null, '构建说明未写明 Web 构建命令。');
      if (!mentionsWin) add('P1', 'DOC-01', rel(root, docs[0]), null, '构建说明未写明 Windows .exe 打包命令。');
      for (const [k] of webScripts) {
        const cmd = k === 'build' ? /(?:npm run build|npm run build\b|pnpm (?:run )?build|yarn (?:run )?build)/ : new RegExp(k.replace(':', '\\:'));
        if (mentionsWeb && !cmd.test(docText) && k !== 'build') add('P2', 'DOC-01', rel(root, docs[0]), null, `文档未提及 package.json 脚本 ${k}。`);
      }
      const docCmds = [...docText.matchAll(/npm run ([\w:-]+)/g)].map((m) => m[1]);
      for (const c of new Set(docCmds)) if (pack.pkg && !pack.scripts[c]) add('P1', 'DOC-01', rel(root, docs[0]), null, `文档中的 "npm run ${c}" 在 package.json scripts 中不存在。`);
    }
  }

  // ---------- checks table ----------
  setCheck('CDN-01', '离线零外链 CDN 扫描（html/js/css/json/svg/webmanifest）', 'P0', statusOf(['CDN-01']), `扫描 ${scanFiles.length} 个文本文件`);
  setCheck('PATH-01', '无硬编码本机绝对路径（/Users、/home、C:\\、file://）', 'P0', statusOf(['PATH-01']), '');
  setCheck('PATH-02', '生产构建无 localhost / 127.0.0.1 开发服务器地址', 'P0', statusOf(['PATH-02']), '');
  setCheck('PATH-03', '根路径 /assets 引用（file:// 与相对路径壳风险）', 'P1', statusOf(['PATH-03']), rootAbsRefs.length ? `${rootAbsRefs.length} 处` + (rootPathSafe ? `；壳提供本地服务：${rootPathSafe}` : '') : '无根路径引用');
  setCheck('PATH-04', '引用的本地资源文件存在', 'P0', statusOf(['PATH-04']), '');
  setCheck('WEB-01', 'index.html 存在、非空且含画布或脚本入口', 'P0', statusOf(['WEB-01']), site ? `site=${rel(root, site)}（${layout.siteHow}）` : '未找到静态包');
  setCheck('WEB-02', 'Web 构建脚本与 vite base 相对路径', 'P0/P1', statusOf(['WEB-02']), [
    webScripts.length ? 'scripts: ' + webScripts.map(([k, v]) => k + '=' + v).join('; ') : '',
    zhulongWebBuild ? 'tools/build.mjs → release/site' : '',
    viteBaseFile ? `${viteBaseFile} base=${JSON.stringify(viteBase)}` : '',
    isSourceRepo ? '源码仓库' : '发布目录',
  ].filter(Boolean).join(' | '));
  setCheck('WIN-01', 'Windows 打包配置完整性（形态、应用名、窗口、GPU、图标、站点路径）', 'P0/P1', statusOf(['WIN-01']), [
    pack.kinds.length ? '形态: ' + pack.kinds.join(', ') : '形态: 未识别',
    winScripts.length ? 'win scripts: ' + winScripts.map(([k]) => k).join(', ') : '',
    cfg.appName ? '应用名: ' + cfg.appName : '',
    cfg.window ? '窗口: ' + cfg.window : '',
    cfg.icons.length ? '图标: ' + cfg.icons.map((i) => i.icon).join(', ') : '',
  ].filter(Boolean).join(' | '));
  setCheck('WIN-02', 'Windows .exe 产物（MZ/PE 头、体积、内嵌站点/运行时文件）', 'P0/P1', statusOf(['WIN-02']), exeReports.length ? exeReports.map((e) => `${e.file} ${e.size}B MZ=${e.mz} PE=${e.pe}${e.machine ? ' ' + e.machine : ''}${e.embeddedZip ? ` zip=${e.embeddedZip.entries}` : ''}`).join('; ') : '未发现 .exe');
  setCheck('DOC-01', '构建与运行文档（D4-04）', 'P1', statusOf(['DOC-01']), docs.length ? docs.map((d) => rel(root, d)).join(', ') : '未发现文档');

  const counts = { P0: 0, P1: 0, P2: 0 };
  for (const f of findings) counts[f.severity]++;
  const verdict = counts.P0 > 0 ? 'REJECT' : 'PASS';
  const order = { P0: 0, P1: 1, P2: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity] || a.check.localeCompare(b.check) || String(a.file).localeCompare(String(b.file)) || (a.line || 0) - (b.line || 0));
  for (const f of findings) delete f._k;

  return {
    tool: 'xiyou-exe-audit', version: VERSION, generatedAt: new Date().toString(),
    verdict, counts,
    target: { root, siteDir: site, siteDetection: layout.siteHow, conventions: layout.conventions, sourceRepo: isSourceRepo, releaseDir },
    options: { requireExe: opt.requireExe, strictExit: opt.strictExit },
    packaging: { kinds: pack.kinds, evidence: pack.evidence, appName: cfg.appName, window: cfg.window, icons: cfg.icons.map((i) => i.icon), siteRefs: cfg.siteRefs, rootPathSafeShell: rootPathSafe },
    executables: exeReports,
    scannedFiles: scanFiles.map((f) => rel(root, f)),
    checks, findings, notes,
    verdictRule: 'P0 = 0 → PASS；任一 P0 → REJECT。P1/P2 不单独导致 REJECT，但 P1 需在正式验收中整改或说明。',
  };
}

function mdEscape(s) { return String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' '); }

function toMarkdown(r) {
  const L = [];
  L.push('# 《西游之刃》Web 静态包与 Windows .exe 静态审计报告', '');
  L.push(`- **审查结论**：\`${r.verdict === 'PASS' ? 'PASS' : 'REJECT（打回返工）'}\``);
  L.push(`- **缺陷统计**：P0 = ${r.counts.P0} | P1 = ${r.counts.P1} | P2 = ${r.counts.P2}`);
  L.push(`- **审计对象**：\`${r.target.root}\``);
  L.push(`- **静态包目录**：${r.target.siteDir ? '`' + r.target.siteDir + '`（' + r.target.siteDetection + '）' : '未找到'}`);
  L.push(`- **识别形态**：${r.target.conventions.join(', ') || '未识别'}；打包：${r.packaging.kinds.join(', ') || '未识别'}`);
  L.push(`- **选项**：--require-exe=${r.options.requireExe}，--strict-exit=${r.options.strictExit}`);
  L.push(`- **生成时间**：${r.generatedAt}`);
  L.push(`- **判定规则**：${r.verdictRule}`, '');
  L.push('## 逐项检查', '', '| 编号 | 检查项 | 级别 | 结果 | 说明 |', '| --- | --- | :---: | :---: | --- |');
  for (const c of r.checks) L.push(`| ${c.id} | ${mdEscape(c.title)} | ${c.level} | ${c.status} | ${mdEscape(c.note)} |`);
  L.push('', '## .exe 产物', '');
  if (!r.executables.length) L.push('未发现 .exe。');
  else {
    L.push('| 文件 | 大小(B) | MZ | PE | 架构 | 内嵌 ZIP |', '| --- | ---: | :---: | :---: | --- | --- |');
    for (const e of r.executables) L.push(`| ${mdEscape(e.file)} | ${e.size} | ${e.mz ? '是' : '否'} | ${e.pe ? '是' : '否'} | ${e.machine || '-'} | ${e.embeddedZip ? e.embeddedZip.entries + ' 条目' + (e.embeddedZip.hasIndex ? '，含 index.html' : '，无 index.html') : '-'} |`);
  }
  L.push('', '## 修改清单（按优先级）', '');
  if (!r.findings.length) L.push('无缺陷。');
  r.findings.forEach((f, i) => {
    const loc = f.file + (f.line ? ':' + f.line : '');
    L.push(`${i + 1}. **[${f.severity}][${f.check}]** \`${loc}\` ${f.message}`);
  });
  if (r.notes.length) {
    L.push('', '## 备注', '');
    for (const n of r.notes) L.push('- ' + n);
  }
  L.push('');
  return L.join('\n');
}

async function main() {
  let opt;
  try { opt = parseArgs(process.argv.slice(2)); }
  catch (e) { console.error('参数错误: ' + e.message + '\n'); console.error(usage()); process.exit(2); }
  if (opt.help) { console.log(usage()); process.exit(0); }
  let report;
  try { report = audit(opt); }
  catch (e) {
    if (e && e.badArgs) { console.error('参数错误: ' + e.message); process.exit(2); }
    console.error('审计内部错误: ' + (e && e.stack || e));
    process.exit(1);
  }
  const outDir = path.resolve(opt.outDir || path.join('/workspace/qa-reports', 'exe-audit-' + stamp()));
  fs.mkdirSync(outDir, { recursive: true });
  const jsonPath = path.join(outDir, 'exe-audit-report.json');
  const mdPath = path.join(outDir, 'exe-audit-report.md');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(mdPath, toMarkdown(report));
  console.log(`结论: ${report.verdict} | P0=${report.counts.P0} P1=${report.counts.P1} P2=${report.counts.P2}`);
  console.log('静态包: ' + (report.target.siteDir || '未找到') + ' | 打包形态: ' + (report.packaging.kinds.join(', ') || '未识别'));
  for (const f of report.findings) console.log(`  [${f.severity}][${f.check}] ${f.file}${f.line ? ':' + f.line : ''} ${f.message}`);
  console.log('报告: ' + jsonPath);
  console.log('报告: ' + mdPath);
  if (opt.strictExit && report.verdict === 'REJECT') process.exit(3);
  process.exit(0);
}

main();
