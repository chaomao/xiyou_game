#!/usr/bin/env node
/**
 * 《西游之刃》源码静态红线审计 xiyou-code-audit.mjs
 * 针对前置规范交叉审计抓到的必挂 P0 隐患做源码静态扫描：
 *   CODE-GLSL-VER      → P0-2  着色器内手写 #version 300 es / fragColor 未配 glslVersion: GLSL3
 *   CODE-INJECT        → P0-3  onBeforeCompile 在 lights_fragment_end 处引用 outgoingLight / vWorldPos 未声明
 *   CODE-SAMPLER3D     → P0-4  sampler3D 缺少 precision 声明
 *   CODE-AUDIO-KS      → P0-5  Karplus-Strong 反馈环 biquad lowpass + 反馈 ≥0.95
 *   CODE-AUDIO-LIMITER → P0-5  使用 AudioContext 但主总线无 DynamicsCompressor
 *   CODE-QA-HOOKS      → M1-HOOKS  window.__XIYOU_QA__ 五个方法
 *   CODE-CLEANUP       → M1-P1-09  dispose / 音频 stop·disconnect·close 清理
 * 仅使用 Node.js 内置模块。静态零违规 ≠ 实机通过：着色器编译与听感仍需运行时/人工复核。
 */
import fs from "node:fs";
import path from "node:path";

const VERSION = "1.0.0";
const SRC_EXT = new Set([".js", ".ts", ".mjs", ".cjs", ".jsx", ".tsx", ".glsl", ".vert", ".frag"]);
const SHADER_EXT = new Set([".glsl", ".vert", ".frag"]);
const EXCLUDE_DIRS = new Set(["node_modules", ".git", "dist", "build", "out", "release", "coverage", "qa-reports", "qa-spec-audit", "cw-research"]);
const OWN_QA = /^xiyou-(qa|exe|code)-.*\.mjs$/i;
const REQUIRED_HOOKS = ["getState", "selectHero", "gotoBoss", "triggerBomb", "restart"];

const USAGE = [
  "《西游之刃》源码静态红线审计 v" + VERSION,
  "",
  "用法:",
  "  node /workspace/xiyou-code-audit.mjs --root <dir> [--out-dir <dir>] [--strict-exit]",
  "  node /workspace/xiyou-code-audit.mjs <dir> [--out-dir <dir>] [--strict-exit]",
  "",
  "选项:",
  "  --root <dir>      研发仓库、源码目录或发布目录（release/site 等）",
  "  --out-dir <dir>   报告目录（默认 /workspace/qa-reports/code-audit-<YYYYmmdd-HHMMSS>，太平洋时间）",
  "  --strict-exit     结论 REJECT 时退出码 3",
  "  -h, --help        显示帮助",
  "",
  "扫描范围: 存在 src/ 时扫描 src/ 递归 + 根目录直属源码文件；否则递归扫描 --root 下全部合格源码。",
  "排除: node_modules/ .git/ dist/ build/ out/ release/ coverage/ qa-reports/ qa-spec-audit/ cw-research/ 及质检自身 xiyou-*.mjs 脚本",
  "扩展名: .js .ts .mjs .cjs .jsx .tsx .glsl .vert .frag",
  "",
  "退出码: 0 完成（含 REJECT 但未加 --strict-exit）| 2 参数错误 / 目录不存在 | 3 REJECT（仅 --strict-exit）| 1 内部错误",
  "输出: <out-dir>/code-audit-report.json  <out-dir>/code-audit-report.md",
  "",
].join("\n");

function pacificStamp(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZoneName: "short",
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { compact: p.year + p.month + p.day + "-" + p.hour + p.minute + p.second, human: p.year + "-" + p.month + "-" + p.day + " " + p.hour + ":" + p.minute + ":" + p.second + " " + p.timeZoneName + "（America/Los_Angeles）" };
}

function parseArgs(argv) {
  const o = { root: null, outDir: null, strictExit: false, help: false };
  const errors = [];
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    let inline = null;
    if (a.startsWith("--") && a.includes("=")) { const k = a.indexOf("="); inline = a.slice(k + 1); a = a.slice(0, k); }
    if (a === "-h" || a === "--help") { o.help = true; continue; }
    if (a === "--strict-exit") { o.strictExit = true; continue; }
    if (a === "--root" || a === "--out-dir") {
      let v = inline;
      if (v === null) { v = argv[i + 1]; if (v !== undefined) i++; }
      if (v === undefined || v === "" || (v.startsWith("--") && v.length > 2)) { errors.push(a + " 需要一个参数"); continue; }
      if (a === "--root") { if (o.root) errors.push("--root 重复指定"); o.root = v; } else o.outDir = v;
      continue;
    }
    if (a.startsWith("-") && a !== "-") { errors.push("未知参数: " + argv[i]); continue; }
    positional.push(argv[i]);
  }
  if (positional.length) {
    if (o.root && path.resolve(o.root) !== path.resolve(positional[0])) errors.push("位置参数目录与 --root 不一致");
    else if (!o.root) o.root = positional[0];
    if (positional.length > 1) errors.push("多余的位置参数: " + positional.slice(1).join(" "));
  }
  if (!o.help) {
    if (!o.root) errors.push("缺少 --root <dir>（或位置参数 <dir>）");
    else {
      let st = null;
      try { st = fs.statSync(o.root); } catch {}
      if (!st) errors.push("--root 目录不存在: " + o.root);
      else if (!st.isDirectory()) errors.push("--root 不是目录: " + o.root);
    }
  }
  return { o, errors };
}

// ---------------------------------------------------------------- discovery
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
function eligible(name) {
  return SRC_EXT.has(path.extname(name).toLowerCase()) && !OWN_QA.test(name);
}
function walk(dir, out, depth = 0) {
  if (depth > 24) return;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { if (!EXCLUDE_DIRS.has(e.name)) walk(f, out, depth + 1); }
    else if (e.isFile() && eligible(e.name)) out.push(f);
    else if (e.isSymbolicLink()) { try { if (fs.statSync(f).isFile() && eligible(e.name)) out.push(f); } catch {} }
  }
}
function discover(root) {
  const files = [];
  const srcDir = path.join(root, "src");
  let mode;
  if (isDir(srcDir)) {
    mode = "src/ 递归 + 根目录直属源码文件";
    walk(srcDir, files);
    for (const e of fs.readdirSync(root, { withFileTypes: true })) {
      if (e.isFile() && eligible(e.name)) files.push(path.join(root, e.name));
    }
  } else {
    mode = "无 src/，递归扫描 --root 下全部合格源码";
    walk(root, files);
  }
  const uniq = [...new Set(files.map((f) => path.resolve(f)))].sort();
  return { mode, files: uniq };
}

// ---------------------------------------------------------------- comment masking (keeps offsets & newlines)
function maskComments(text, ext) {
  const out = text.split("");
  const n = text.length;
  const js = !SHADER_EXT.has(ext);
  let i = 0;
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== "\n" && out[k] !== "\r") out[k] = " "; };
  while (i < n) {
    const c = text[i], d = text[i + 1];
    if (c === "/" && d === "*") { const e = text.indexOf("*/", i + 2); const end = e < 0 ? n : e + 2; blank(i, end); i = end; continue; }
    if (c === "/" && d === "/") { let e = text.indexOf("\n", i); if (e < 0) e = n; blank(i, e); i = e; continue; }
    if (js && (c === '"' || c === "'" || c === "\x60")) {
      const q = c; i++;
      while (i < n) {
        if (text[i] === "\\") { i += 2; continue; }
        if (text[i] === q) { i++; break; }
        if (q !== "\x60" && text[i] === "\n") break;
        i++;
      }
      continue;
    }
    i++;
  }
  return out.join("");
}

function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  return (idx) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= idx) lo = m; else hi = m - 1; } return lo + 1; };
}
function lineText(rawLines, line) { return String(rawLines[line - 1] ?? "").trim().slice(0, 220); }
function allMatches(text, re) { const r = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"); return [...text.matchAll(r)]; }

// ---------------------------------------------------------------- checks
const CHECKS = [
  { id: "CODE-GLSL-VER", title: "GLSL 版本写法（禁止手写 #version 300 es；fragColor 必须配 glslVersion: GLSL3）", mappedM1Id: "P0-2", defaultSeverity: "P0" },
  { id: "CODE-INJECT", title: "onBeforeCompile 注入点（lights_fragment_end 后引用 outgoingLight / vWorldPos 未声明）", mappedM1Id: "P0-3", defaultSeverity: "P0" },
  { id: "CODE-SAMPLER3D", title: "sampler3D 精度声明", mappedM1Id: "P0-4", defaultSeverity: "P0" },
  { id: "CODE-AUDIO-KS", title: "Karplus-Strong 反馈环（biquad lowpass + 反馈 ≥0.95 自激发散）", mappedM1Id: "P0-5", defaultSeverity: "P0" },
  { id: "CODE-AUDIO-LIMITER", title: "主总线 Limiter / DynamicsCompressor", mappedM1Id: "P0-5", defaultSeverity: "P1" },
  { id: "CODE-QA-HOOKS", title: "window.__XIYOU_QA__ 调试钩子（getState / selectHero / gotoBoss / triggerBomb / restart）", mappedM1Id: "M1-HOOKS", defaultSeverity: "P1" },
  { id: "CODE-CLEANUP", title: "重开清理（Three.js dispose / 音频 stop·disconnect·close）", mappedM1Id: "M1-P1-09", defaultSeverity: "P1" },
];

function audit(root) {
  const { mode, files } = discover(root);
  const F = [];
  for (const abs of files) {
    let raw;
    try { raw = fs.readFileSync(abs, "utf8"); } catch (e) { continue; }
    const ext = path.extname(abs).toLowerCase();
    // 字符串里的 \n \t \r 转义会让 "n" 紧贴标识符，破坏 \b 边界；替换为等长空白（保留偏移与行号）
    const code = maskComments(raw, ext).replace(/\\[nrt]/g, "  ");
    F.push({ abs, rel: path.relative(root, abs).split(path.sep).join("/"), ext, raw, rawLines: raw.split(/\r?\n/), code, lineOf: lineIndex(raw), shader: SHADER_EXT.has(ext) });
  }
  const findings = [];
  const notes = [];
  const add = (check, severity, f, line, message, fix, extra = {}) => {
    const def = CHECKS.find((c) => c.id === check);
    findings.push({ check, severity, mappedM1Id: def.mappedM1Id, file: f ? f.rel : "(项目级)", line: line || null, location: f ? f.rel + (line ? ":" + line : "") : "(项目级)", snippet: f && line ? lineText(f.rawLines, line) : "", message, fix, ...extra });
  };
  const projectHas = (re) => F.some((f) => re.test(f.code));

  // 1. GLSL version
  const glsl3Anywhere = projectHas(/glslVersion\s*:\s*(?:THREE\s*\.\s*)?GLSL3\b/);
  for (const f of F) {
    for (const m of allMatches(f.code, /#version\s+300\s+es\b/g)) {
      add("CODE-GLSL-VER", "P0", f, f.lineOf(m.index), "着色器源码中手写 #version 300 es：Three.js 会在用户源码前注入前缀/#version，编译报 “#version directive must occur before anything else”", "删除源码中的 #version；自定义材质统一使用 ShaderMaterial 并设置 glslVersion: THREE.GLSL3");
    }
    const fragOuts = allMatches(f.code, /\bout\s+vec4\s+fragColor\b/g);
    if (!fragOuts.length) continue;
    const mats = allMatches(f.code, /\b(?:THREE\s*\.\s*)?(ShaderMaterial|RawShaderMaterial)\b/g);
    const line = f.lineOf(fragOuts[0].index);
    if (mats.length) {
      const g3 = allMatches(f.code, /glslVersion\s*:\s*(?:THREE\s*\.\s*)?GLSL3\b/g).length;
      if (g3 === 0) {
        add("CODE-GLSL-VER", "P0", f, line, "声明 out vec4 fragColor，但本文件创建 " + mats[0][1] + " 时未设置 glslVersion: THREE.GLSL3：Three 注入的 pc_fragColor 与 fragColor 形成多个片元输出，编译失败并黑屏", "为该材质设置 glslVersion: THREE.GLSL3（或改用 Three 内置输出变量，不自行声明 fragColor）");
      } else if (g3 < mats.length) {
        add("CODE-GLSL-VER", "P1", f, line, "声明 out vec4 fragColor；本文件有 " + mats.length + " 处 ShaderMaterial/RawShaderMaterial，但只有 " + g3 + " 处 glslVersion: GLSL3，可能存在未配置的材质", "逐个确认使用 fragColor 的材质都设置了 glslVersion: THREE.GLSL3");
      }
      for (const m of mats.filter((x) => x[1] === "RawShaderMaterial")) {
        if (!findings.some((x) => x.check === "CODE-GLSL-VER" && x.file === f.rel && x.severity === "P1" && /RawShaderMaterial/.test(x.message))) {
          add("CODE-GLSL-VER", "P1", f, f.lineOf(m.index), "使用 RawShaderMaterial（前置裁决要求统一 ShaderMaterial + glslVersion: THREE.GLSL3）", "改为 ShaderMaterial 并设置 glslVersion: THREE.GLSL3");
        }
      }
    } else if (!glsl3Anywhere) {
      add("CODE-GLSL-VER", "P0", f, line, "着色器声明 out vec4 fragColor，但整个扫描范围内没有任何 glslVersion: THREE.GLSL3 设置：材质默认 GLSL1 输出，编译失败", "在加载该着色器的 ShaderMaterial 上设置 glslVersion: THREE.GLSL3");
    } else {
      notes.push(f.rel + ":" + line + " 声明 out vec4 fragColor，本文件未创建材质；项目其他位置存在 glslVersion: GLSL3，需人工确认该着色器对应材质已设置 GLSL3");
    }
  }

  // 2. sampler3D
  const precRe = /precision\s+(?:highp|mediump|lowp)\s+sampler3D\s*;/;
  const precAnywhere = F.filter((f) => precRe.test(f.code));
  for (const f of F) {
    const uses = allMatches(f.code, /\bsampler3D\b/g).filter((m) => !/precision\s+(?:highp|mediump|lowp)\s+$/.test(f.code.slice(Math.max(0, m.index - 30), m.index)));
    if (!uses.length) continue;
    if (precRe.test(f.code)) continue;
    const line = f.lineOf(uses[0].index);
    if (precAnywhere.length) {
      add("CODE-SAMPLER3D", "P1", f, line, "使用 sampler3D 但本文件没有 precision highp sampler3D;（其他文件 " + precAnywhere.map((x) => x.rel).join(", ") + " 有声明，需确认拼接后的片元着色器包含该行）", "在使用 sampler3D 的片元着色器顶部（或 onBeforeCompile 的 shader.fragmentShader 顶部）加入 precision highp sampler3D;");
    } else {
      add("CODE-SAMPLER3D", "P0", f, line, "使用 sampler3D 但缺少 precision highp sampler3D;：片元着色器编译报 “'sampler3D' : No precision specified”", "在片元着色器顶部加入 precision highp sampler3D;（onBeforeCompile 则在 shader.fragmentShader 顶部拼接）");
    }
  }

  // 3. injection
  const declRe = /\b(?:varying|out|in)\s+(?:(?:highp|mediump|lowp)\s+)?vec3\s+vWorldPos\b/;
  const declaredAnywhere = F.filter((f) => declRe.test(f.code));
  for (const f of F) {
    for (const m of allMatches(f.code, /#include\s*<\s*lights_fragment_end\s*>/g)) {
      // window: enclosing replace(...) call if found, else ±
      let start = Math.max(0, m.index - 400), end = Math.min(f.code.length, m.index + 1600);
      const rep = f.code.lastIndexOf(".replace", m.index);
      if (rep >= 0 && m.index - rep < 400) {
        start = rep;
        // find matching close paren
        let depth = 0, j = f.code.indexOf("(", rep);
        if (j >= 0) { for (; j < f.code.length && j < rep + 6000; j++) { const ch = f.code[j]; if (ch === "(") depth++; else if (ch === ")") { depth--; if (depth === 0) { j++; break; } } } end = j; }
      }
      const win = f.code.slice(start, end);
      if (/\boutgoingLight\b/.test(win)) {
        add("CODE-INJECT", "P0", f, f.lineOf(m.index), "onBeforeCompile 在 #include <lights_fragment_end> 处注入并引用 outgoingLight：outgoingLight 在 lights_fragment_end 之后才声明，编译报 “'outgoingLight' : undeclared identifier”", "改为在 #include <opaque_fragment> 之前注入（此处 outgoingLight 已声明且在色调映射之前）");
      } else if (/\bonBeforeCompile\b/.test(f.code)) {
        notes.push(f.rel + ":" + f.lineOf(m.index) + " onBeforeCompile 使用了 lights_fragment_end 注入点，但注入片段未引用 outgoingLight；请人工确认注入内容不依赖其后声明的变量");
      }
    }
    const uses = allMatches(f.code, /\bvWorldPos\b/g).filter((m) => {
      const before = f.code.slice(Math.max(0, m.index - 40), m.index);
      return !/\b(?:varying|out|in)\s+(?:(?:highp|mediump|lowp)\s+)?vec3\s+$/.test(before);
    });
    if (!uses.length || declRe.test(f.code)) continue;
    const line = f.lineOf(uses[0].index);
    if (declaredAnywhere.length) {
      add("CODE-INJECT", "P1", f, line, "使用 vWorldPos 但本文件没有 varying/in/out vec3 vWorldPos 声明（声明出现在 " + declaredAnywhere.map((x) => x.rel).join(", ") + "，需确认顶点/片元着色器配对）", "确认该片元着色器与声明 vWorldPos 的顶点着色器配对，并在片元侧声明同名 varying");
    } else {
      add("CODE-INJECT", "P0", f, line, "使用 vWorldPos 但扫描范围内没有任何 varying/in/out vec3 vWorldPos 声明：编译报 “'vWorldPos' : undeclared identifier”（Three 内置名为 vWorldPosition 且仅 transmission 时声明）", "顶点着色器声明 varying vec3 vWorldPos 并写 vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz（InstancedMesh 再乘 instanceMatrix），片元着色器声明同名 varying");
    }
  }

  // 4. audio KS + limiter
  const ksFindingsBefore = findings.length;
  for (const f of F) {
    const hasDelay = /\bcreateDelay\s*\(/.test(f.code);
    const hasBq = /\bcreateBiquadFilter\s*\(/.test(f.code) || /\.\s*type\s*=\s*['"\x60]lowpass['"\x60]/.test(f.code) || /\blowpass\b/.test(f.code);
    if (!hasDelay || !hasBq) continue;
    const seen = new Set();
    const pats = [
      /\b\w*(?:feedback|fb|decay|loop)\w*\s*[:=]\s*(\d*\.?\d+)/gi,
      /\bgain\s*\.\s*value\s*=\s*(\d*\.?\d+)/g,
      /\.\s*(?:setValueAtTime|linearRampToValueAtTime|exponentialRampToValueAtTime|setTargetAtTime)\s*\(\s*(\d*\.?\d+)/g,
    ];
    for (const re of pats) for (const m of allMatches(f.code, re)) {
      const v = Number(m[1]);
      if (!(v >= 0.95 && v <= 1.5)) continue;
      const line = f.lineOf(m.index);
      if (seen.has(line)) continue;
      seen.add(line);
      add("CODE-AUDIO-KS", "P0", f, line, "Karplus-Strong / 延迟反馈环同时使用 createBiquadFilter/lowpass，且反馈增益 " + m[1] + " ≥ 0.95：biquad lowpass 默认 Q=1 谐振峰增益 >1，环路增益超过 1 自激发散（实测 0.9s 峰值可达 1e15 量级爆音）", "反馈环内低通改为两点平均（AudioWorklet 或固定系数平均滤波），保证环路增益 < 1；每个拨弦 voice 输出加安全增益上限，并接主总线 DynamicsCompressor");
    }
  }
  const ksCount = findings.length - ksFindingsBefore;
  const audioFiles = F.filter((f) => /\b(?:webkit)?AudioContext\b/.test(f.code));
  const hasCompressor = projectHas(/\bcreateDynamicsCompressor\s*\(/);
  if (audioFiles.length && !hasCompressor) {
    const f = audioFiles[0];
    const m = /\b(?:webkit)?AudioContext\b/.exec(f.code);
    add("CODE-AUDIO-LIMITER", ksCount ? "P0" : "P1", f, f.lineOf(m.index), "使用 AudioContext 但整个扫描范围内没有 createDynamicsCompressor()：主总线缺少 Limiter/压缩器，峰值可能削波爆音" + (ksCount ? "（且已检出 Karplus-Strong 发散隐患，升级为 P0）" : ""), "在主输出前串接 DynamicsCompressorNode 作为 limiter（如 threshold -3dB、ratio 20、attack 0.003、release 0.1）再接 destination");
  }

  // 5. hooks
  const hookFiles = F.filter((f) => /\b(?:window|globalThis|self|global)\s*(?:\.\s*__XIYOU_QA__|\[\s*['"\x60]__XIYOU_QA__['"\x60]\s*\])\s*=(?!=)/.test(f.code) || /\b__XIYOU_QA__\s*=(?!=)/.test(f.code));
  const hookInfo = { defined: hookFiles.length > 0, definedIn: hookFiles.map((f) => f.rel), required: REQUIRED_HOOKS, present: [], missing: [] };
  if (!hookFiles.length) {
    hookInfo.missing = [...REQUIRED_HOOKS];
    add("CODE-QA-HOOKS", "P1", null, null, "未找到 window.__XIYOU_QA__ / globalThis.__XIYOU_QA__ 定义；缺少全部方法: " + REQUIRED_HOOKS.join(", "), "暴露 window.__XIYOU_QA__ = { getState, selectHero, gotoBoss, triggerBomb, restart }，供黑盒自动化验收调用");
  } else {
    const scope = F.map((f) => f.code).join("\n");
    for (const name of REQUIRED_HOOKS) {
      const re = new RegExp("(?:\\b" + name + "\\s*(?:\\(|:|=(?!=))|\\[\\s*['\"\\x60]" + name + "['\"\\x60]\\s*\\]\\s*(?:=(?!=)|\\()|(?:^|[,{]\\s*)(?:async\\s+)?" + name + "\\s*(?=[,}]))", "m");
      if (re.test(scope)) hookInfo.present.push(name); else hookInfo.missing.push(name);
    }
    if (hookInfo.missing.length) {
      const f = hookFiles[0];
      const m = /__XIYOU_QA__/.exec(f.code);
      add("CODE-QA-HOOKS", "P1", f, f.lineOf(m.index), "window.__XIYOU_QA__ 已定义，但缺少方法: " + hookInfo.missing.join(", ") + "（已有: " + (hookInfo.present.join(", ") || "无") + "）", "补齐缺失方法: " + hookInfo.missing.join(", "));
    }
  }

  // 6. cleanup
  const threeFiles = F.filter((f) => /from\s*['"\x60]three(?:\/[^'"\x60]*)?['"\x60]|require\s*\(\s*['"\x60]three['"\x60]\s*\)|\bTHREE\s*\.|\bthree(?:\.module)?\.js\b/.test(f.code));
  const hasDispose = projectHas(/\.\s*dispose\s*\(/);
  const hasAudioCleanup = projectHas(/\.\s*(?:stop|disconnect|close)\s*\(/);
  const cleanupInfo = { threeUsed: threeFiles.length > 0, disposeFound: hasDispose, audioUsed: audioFiles.length > 0, audioCleanupFound: hasAudioCleanup };
  if (threeFiles.length && !hasDispose) {
    const f = threeFiles[0];
    const m = /from\s*['"\x60]three(?:\/[^'"\x60]*)?['"\x60]|require\s*\(\s*['"\x60]three['"\x60]\s*\)|\bTHREE\s*\.|\bthree(?:\.module)?\.js\b/.exec(f.code);
    add("CODE-CLEANUP", "P1", f, f.lineOf(m.index), "使用 Three.js 但扫描范围内没有任何 .dispose() 调用：重开/切场景时几何体、材质、纹理、渲染目标可能泄漏（红线 #12）", "在重开/销毁流程中对 geometry / material / texture / renderTarget / renderer 调用 dispose()，并移除事件监听");
  }
  if (audioFiles.length && !hasAudioCleanup) {
    const f = audioFiles[0];
    const m = /\b(?:webkit)?AudioContext\b/.exec(f.code);
    add("CODE-CLEANUP", "P1", f, f.lineOf(m.index), "使用 Web Audio 但扫描范围内没有 .stop( / .disconnect( / .close( 清理调用：重开后循环音（蓄力/激光/环境）可能残留", "重开、切角、返回标题时对所有循环 voice 调用 stop() 并 disconnect()，清空前瞻调度队列");
  }

  // 同一行同一检查的重复命中（如 replace 的查找串与替换串各含一次 include）只保留一条
  const seenKey = new Set();
  for (let i = findings.length - 1; i >= 0; i--) {
    const x = findings[i];
    const k = x.check + "|" + x.file + "|" + x.line + "|" + x.message;
    if (seenKey.has(k)) findings.splice(i, 1); else seenKey.add(k);
  }

  const counts = { P0: findings.filter((x) => x.severity === "P0").length, P1: findings.filter((x) => x.severity === "P1").length, P2: findings.filter((x) => x.severity === "P2").length };
  if (!F.length) notes.push("未扫描到任何合格源码文件，结论不可视为通过");
  const checks = CHECKS.map((c) => {
    const fs_ = findings.filter((x) => x.check === c.id);
    return { id: c.id, title: c.title, mappedM1Id: c.mappedM1Id, status: fs_.length ? "FAIL" : "PASS", findings: fs_.length, severities: [...new Set(fs_.map((x) => x.severity))], locations: fs_.map((x) => x.location) };
  });
  const verdict = counts.P0 + counts.P1 > 0 || !F.length ? "REJECT" : "PASS";
  return { mode, files: F.map((f) => f.rel), findings, notes, counts, checks, verdict, hookInfo, cleanupInfo };
}

function esc(s) { return String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " "); }

function renderMd(r) {
  const L = [];
  L.push("# 《西游之刃》源码静态红线审计报告（code-audit-report）", "");
  L.push("- 生成时间：" + r.generatedAt);
  L.push("- 审计根目录：" + r.root);
  L.push("- 扫描模式：" + r.discovery.mode + "；扫描文件 " + r.scannedFileCount + " 个");
  L.push("- 结论：**" + r.verdict + "**" + (r.verdict === "REJECT" ? "（打回返工）" : "（源码静态零违规；着色器编译、音频听感与重开清理仍需实机/人工复核）"));
  L.push("- 计数：P0=" + r.counts.P0 + "，P1=" + r.counts.P1 + "，P2=" + r.counts.P2);
  L.push("- 判定规则：" + r.verdictRule, "");
  L.push("## 一、检查项汇总", "");
  L.push("| 检查项 | 内容 | 映射 | 状态 | 发现数 | 位置 |", "| --- | --- | --- | --- | ---: | --- |");
  for (const c of r.checks) L.push("| " + c.id + " | " + esc(c.title) + " | " + c.mappedM1Id + " | " + (c.status === "FAIL" ? "**FAIL**" : "PASS") + " | " + c.findings + " | " + esc(c.locations.join(", ") || "—") + " |");
  L.push("");
  L.push("## 二、问题明细（" + r.findings.length + "）", "");
  if (!r.findings.length) L.push("无。");
  r.findings.forEach((f, i) => {
    L.push("### " + (i + 1) + ". [" + f.severity + "] " + f.check + " → " + f.mappedM1Id + " @ " + f.location, "");
    L.push("- 问题：" + f.message);
    if (f.snippet) L.push("- 代码：\x60" + f.snippet.replace(/\x60/g, "'") + "\x60");
    L.push("- 修改要求：" + f.fix, "");
  });
  L.push("## 三、QA 钩子与清理", "");
  L.push("- __XIYOU_QA__：" + (r.hooks.defined ? "已定义（" + r.hooks.definedIn.join(", ") + "）" : "未定义") + "；已有方法 " + (r.hooks.present.join(", ") || "无") + "；缺少方法 " + (r.hooks.missing.join(", ") || "无"));
  L.push("- Three.js：" + (r.cleanup.threeUsed ? "使用" : "未检出") + "；.dispose()：" + (r.cleanup.disposeFound ? "有" : "无"));
  L.push("- Web Audio：" + (r.cleanup.audioUsed ? "使用" : "未检出") + "；stop/disconnect/close：" + (r.cleanup.audioCleanupFound ? "有" : "无"), "");
  L.push("## 四、提示（需人工确认）", "");
  if (!r.notes.length) L.push("无。");
  for (const n of r.notes) L.push("- " + n);
  L.push("");
  L.push("## 五、扫描文件", "");
  for (const f of r.scannedFiles) L.push("- " + f);
  if (!r.scannedFiles.length) L.push("（无）");
  L.push("");
  return L.join("\n");
}

function main() {
  const { o, errors } = parseArgs(process.argv.slice(2));
  if (o.help) { process.stdout.write(USAGE); return 0; }
  if (errors.length) { process.stderr.write(errors.join("\n") + "\n\n" + USAGE); return 2; }
  const started = new Date();
  const stamp = pacificStamp(started);
  const root = path.resolve(o.root);
  const outDir = path.resolve(o.outDir || path.join("/workspace/qa-reports", "code-audit-" + stamp.compact));
  const res = audit(root);
  const report = {
    tool: "xiyou-code-audit", version: VERSION,
    generatedAt: pacificStamp(new Date()).human, timezone: "America/Los_Angeles",
    root, outDir,
    discovery: { mode: res.mode },
    scannedFileCount: res.files.length,
    scannedFiles: res.files,
    verdict: res.verdict,
    verdictRule: "任一 P0 或 P1 发现，或未扫描到源码文件 → REJECT；静态 PASS 只代表源码未命中已知隐患模式，不替代实机 WebGL 编译、听感与重开复核。",
    counts: res.counts,
    checks: res.checks,
    findings: res.findings,
    mappedM1Ids: [...new Set(res.findings.map((f) => f.mappedM1Id))],
    hooks: res.hookInfo,
    cleanup: res.cleanupInfo,
    notes: res.notes,
  };
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "code-audit-report.json"), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(outDir, "code-audit-report.md"), renderMd(report));
  console.log("[code-audit] " + root + " | 扫描 " + res.files.length + " 个文件 | 结论 " + res.verdict + " | P0=" + res.counts.P0 + " P1=" + res.counts.P1 + " P2=" + res.counts.P2);
  for (const f of res.findings) console.log("[code-audit] [" + f.severity + "] " + f.check + " → " + f.mappedM1Id + " @ " + f.location + " " + f.message);
  console.log("[code-audit] 报告 " + path.join(outDir, "code-audit-report.md"));
  if (o.strictExit && res.verdict === "REJECT") return 3;
  return 0;
}

try { process.exitCode = main(); }
catch (e) { console.error("[code-audit] 内部错误:", e && e.stack ? e.stack : e); process.exitCode = 1; }
