#!/usr/bin/env node
/**
 * 《西游之刃》一键联合验收总控 xiyou-qa-all.mjs
 * 串联 xiyou-qa-runner.mjs（运行时：报错/FPS/重开/截图/像素体检/虚拟手柄）、
 * xiyou-exe-audit.mjs（Web + Windows .exe 离线零外链静态审计）、
 * xiyou-qa-visual-gamepad.mjs --images-dir（研发提交截图的像素体检）、
 * xiyou-code-audit.mjs（传 --root 时的源码静态红线审计：GLSL 版本 / 注入点 / sampler3D / 音频反馈环与限幅 / QA 钩子 / 清理），
 * 并把结果映射到 /workspace/qa-reports/m1-must-check.md 的 27 条必查项与 12 条 3A 红线。
 * 仅使用 Node.js 内置模块。总控永不自动给出最终 PASS：自动化全过后仍为 PENDING_MANUAL_REVIEW。
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const VERSION = "1.1.0";
const TOOLS = {
  runner: "/workspace/xiyou-qa-runner.mjs",
  exe: "/workspace/xiyou-exe-audit.mjs",
  vg: "/workspace/xiyou-qa-visual-gamepad.mjs",
  code: "/workspace/xiyou-code-audit.mjs",
};
const M1_FILE = "/workspace/qa-reports/m1-must-check.md";
const EXPECTED_IDS = [
  "P0-1", "P0-2", "P0-3", "P0-4", "P0-5", "M1-FAV-01",
  ...Array.from({ length: 13 }, (_, i) => "M1-P1-" + String(i + 1).padStart(2, "0")),
  ...Array.from({ length: 8 }, (_, i) => "M1-P2-" + String(i + 1).padStart(2, "0")),
];

const USAGE = [
  "《西游之刃》一键联合验收总控 v" + VERSION,
  "",
  "用法:",
  "  node /workspace/xiyou-qa-all.mjs [--url <URL>] [--root <dir>] [--artifacts-dir <dir>] [选项]",
  "  （--url / --root / --artifacts-dir 至少提供一个）",
  "",
  "选项:",
  "  --url <URL>             可玩 URL，传给 xiyou-qa-runner.mjs（输出到 <out-dir>/runtime/）",
  "  --root <dir>            仓库或发布目录，传给 xiyou-exe-audit.mjs（输出到 <out-dir>/exe-audit/）",
  "  --artifacts-dir <dir>   研发提交的截图目录，运行 xiyou-qa-visual-gamepad.mjs --images-dir（输出到 <out-dir>/artifacts-visual/）",
  "  --out-dir <dir>         总报告目录（默认 /workspace/qa-reports/master-<YYYYmmdd-HHMMSS>，太平洋时间）",
  "  --require-exe           转发给 xiyou-exe-audit.mjs",
  "  --strict-exit           总结论 REJECT 时退出码 3",
  "  --fps-seconds <n>       转发给 runner（1–60）",
  "  --restarts <n>          转发给 runner（1–20）",
  "  --site-dir <dir>        转发给 exe-audit",
  "  --skip-gamepad          转发给 runner：跳过虚拟手柄回归",
  "  --skip-visual           转发给 runner：跳过关键帧像素体检",
  "  --skip-code-audit       传 --root 时不运行 xiyou-code-audit.mjs 源码静态审计",
  "  -h, --help              显示帮助",
  "",
  "退出码: 0 完成 | 2 参数错误 | 3 REJECT（仅 --strict-exit）| 1 总控内部错误",
  "",
  "输出:",
  "  <out-dir>/qa-master-report.md / qa-master-report.json",
  "  <out-dir>/runtime/  <out-dir>/exe-audit/  <out-dir>/artifacts-visual/  <out-dir>/code-audit/",
  "  <out-dir>/logs/*.stdout.log / *.stderr.log / code-audit.log",
  "",
].join("\n");

// ---------------------------------------------------------------- time (Pacific)
function pacificStamp(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZoneName: "short",
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { compact: p.year + p.month + p.day + "-" + p.hour + p.minute + p.second, human: p.year + "-" + p.month + "-" + p.day + " " + p.hour + ":" + p.minute + ":" + p.second + " " + p.timeZoneName + "（America/Los_Angeles）" };
}

// ---------------------------------------------------------------- CLI
function parseArgs(argv) {
  const o = { url: null, root: null, artifactsDir: null, outDir: null, requireExe: false, strictExit: false, fpsSeconds: null, restarts: null, siteDir: null, skipGamepad: false, skipVisual: false, skipCodeAudit: false, help: false };
  const errors = [];
  const valueFlags = { "--url": "url", "--root": "root", "--artifacts-dir": "artifactsDir", "--out-dir": "outDir", "--fps-seconds": "fpsSeconds", "--restarts": "restarts", "--site-dir": "siteDir" };
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    let inline = null;
    if (a.startsWith("--") && a.includes("=")) { const k = a.indexOf("="); inline = a.slice(k + 1); a = a.slice(0, k); }
    if (a === "-h" || a === "--help") { o.help = true; continue; }
    if (a === "--require-exe") { o.requireExe = true; continue; }
    if (a === "--strict-exit") { o.strictExit = true; continue; }
    if (a === "--skip-gamepad") { o.skipGamepad = true; continue; }
    if (a === "--skip-visual") { o.skipVisual = true; continue; }
    if (a === "--skip-code-audit") { o.skipCodeAudit = true; continue; }
    if (valueFlags[a]) {
      let v = inline;
      if (v === null) { v = argv[i + 1]; if (v !== undefined) i++; }
      if (v === undefined || v === "" || (v.startsWith("--") && v.length > 2)) { errors.push(a + " 需要一个参数"); continue; }
      o[valueFlags[a]] = v;
      continue;
    }
    errors.push("未知参数: " + argv[i]);
  }
  if (o.fpsSeconds !== null) { const n = Number(o.fpsSeconds); if (!Number.isFinite(n) || n < 1 || n > 60) errors.push("--fps-seconds 需为 1–60 的数字"); }
  if (o.restarts !== null) { const n = Number(o.restarts); if (!Number.isInteger(n) || n < 1 || n > 20) errors.push("--restarts 需为 1–20 的整数"); }
  if (!o.help && !o.url && !o.root && !o.artifactsDir) errors.push("至少需要提供 --url、--root、--artifacts-dir 之一");
  for (const [k, label] of [["root", "--root"], ["artifactsDir", "--artifacts-dir"], ["siteDir", "--site-dir"]]) {
    if (o[k] && (!fs.existsSync(o[k]) || !fs.statSync(o[k]).isDirectory())) errors.push(label + " 不是目录: " + o[k]);
  }
  if (o.siteDir && !o.root) errors.push("--site-dir 需要同时提供 --root");
  if (o.requireExe && !o.root) errors.push("--require-exe 需要同时提供 --root");
  return { o, errors };
}

// ---------------------------------------------------------------- sub-tools
function runTool(name, script, args, logsDir) {
  const started = Date.now();
  const res = { name, script, command: ["node", script, ...args].map((s) => (/\s/.test(s) ? JSON.stringify(s) : s)).join(" "), exitCode: null, signal: null, durationSec: 0, stdoutLog: path.join(logsDir, name + ".stdout.log"), stderrLog: path.join(logsDir, name + ".stderr.log"), jsonPath: null, json: null, toolError: null };
  if (!fs.existsSync(script)) {
    res.toolError = "子工具脚本不存在: " + script;
    fs.writeFileSync(res.stderrLog, res.toolError + "\n");
    return res;
  }
  let r;
  try {
    r = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, timeout: 45 * 60 * 1000 });
  } catch (e) {
    r = { error: e, status: null, stdout: "", stderr: String((e && e.stack) || e) };
  }
  fs.writeFileSync(res.stdoutLog, r.stdout || "");
  fs.writeFileSync(res.stderrLog, (r.stderr || "") + (r.error ? "\n[spawn error] " + String(r.error.message || r.error) + "\n" : ""));
  res.exitCode = r.status;
  res.signal = r.signal || null;
  res.durationSec = Math.round((Date.now() - started) / 100) / 10;
  if (r.error) res.toolError = "子进程启动/执行失败: " + String(r.error.message || r.error);
  else if (r.signal) res.toolError = "子进程被信号终止: " + r.signal;
  else if (r.status !== 0 && r.status !== 3) res.toolError = "子进程异常退出码 " + r.status + "（正常为 0，REJECT 为 3）";
  return res;
}

function loadJson(res, jsonPath) {
  res.jsonPath = jsonPath;
  if (!fs.existsSync(jsonPath)) { res.toolError = (res.toolError ? res.toolError + "；" : "") + "缺少报告 JSON: " + jsonPath; return null; }
  try { res.json = JSON.parse(fs.readFileSync(jsonPath, "utf8")); }
  catch (e) { res.toolError = (res.toolError ? res.toolError + "；" : "") + "报告 JSON 解析失败: " + String(e.message || e); return null; }
  return res.json;
}

// ---------------------------------------------------------------- M1 parse
function cleanTitle(s) {
  return String(s || "").replace(/\x60/g, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
}
function parseM1(file) {
  const text = fs.readFileSync(file, "utf8");
  const lines = text.split(/\r?\n/);
  const found = new Map();
  let section = "";
  for (const line of lines) {
    const h2 = line.match(/^##\s+(.*)$/);
    if (h2) { section = cleanTitle(h2[1]); continue; }
    const h3 = line.match(/^###\s+(M1-[A-Z0-9]+-\d+|P0-\d)\s+(.*)$/);
    if (h3 && !found.has(h3[1])) { found.set(h3[1], { id: h3[1], title: cleanTitle(h3[2]), section }); continue; }
    const row = line.match(/^\|\s*(P0-\d)\s*\|\s*([^|]+?)\s*\|/);
    if (row && !found.has(row[1])) found.set(row[1], { id: row[1], title: cleanTitle(row[2]), section: section + " / P0-1 ~ P0-5 复核速查表" });
  }
  const sev = (id) => (id.startsWith("P0-") || id === "M1-FAV-01" ? "P0" : id.startsWith("M1-P1-") ? "P1" : "P2");
  const items = EXPECTED_IDS.map((id) => ({ id, severity: sev(id), title: found.get(id)?.title || "（未在 m1-must-check.md 中找到标题）", section: found.get(id)?.section || "", parsed: found.has(id) }));
  const extra = [...found.keys()].filter((k) => !EXPECTED_IDS.includes(k));
  return { items, missing: items.filter((x) => !x.parsed).map((x) => x.id), extra };
}

// ---------------------------------------------------------------- helpers
const AUTO_PASS = "AUTO_PASS", AUTO_REJECT = "AUTO_REJECT", PENDING = "PENDING_MANUAL_REVIEW";
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
function walkFiles(dir, depth = 0, out = []) {
  if (depth > 6 || !isDir(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git"].includes(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(f, depth + 1, out);
    else out.push(f);
  }
  return out;
}
function pngInfo(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.length < 26 || b.readUInt32BE(0) !== 0x89504e47) return { ok: false, reason: "不是 PNG" };
    return { ok: true, width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  } catch (e) { return { ok: false, reason: String(e.message || e) }; }
}
function frameIssues(visual) {
  const out = [];
  for (const f of (visual && visual.frames) || []) for (const it of [...(f.issues || []), ...(f.warnings || [])]) out.push({ file: f.file, ...it });
  return out;
}
const fmtFinding = (f) => "[" + f.severity + "][" + f.check + "] " + f.file + (f.line ? ":" + f.line : "") + " " + f.message;

// ---------------------------------------------------------------- favicon static check (M1-FAV-01)
function faviconStatic(exe, root) {
  const res = { checked: false, siteDir: null, problems: [], notes: [], declared: [] };
  if (!exe) return res;
  let site = exe.target && exe.target.siteDir;
  if (site && !path.isAbsolute(site)) site = path.resolve(root, site);
  if (!site || !isDir(site)) { res.notes.push("exe-audit 未定位到静态包目录，无法静态核对 favicon 声明"); return res; }
  const index = path.join(site, "index.html");
  if (!isFile(index)) { res.notes.push("静态包缺少 index.html"); return res; }
  res.checked = true;
  res.siteDir = site;
  const html = fs.readFileSync(index, "utf8");
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).filter((t) => /\brel\s*=\s*["']?[^"'>]*\bicon\b/i.test(t));
  if (!links.length) res.problems.push("index.html 未声明 <link rel=\"icon\">（浏览器会请求 /favicon.ico，易产生 404）");
  for (const t of links) {
    const hm = t.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const href = hm ? (hm[1] ?? hm[2] ?? hm[3] ?? "").trim() : "";
    res.declared.push(href);
    if (!href) { res.problems.push("图标 link 缺少 href: " + t); continue; }
    if (/^(?:https?:)?\/\//i.test(href)) { res.problems.push("图标引用外链: " + href); continue; }
    if (/^data:/i.test(href)) { res.notes.push("图标使用 data: 内联"); continue; }
    if (href.startsWith("/")) { res.problems.push("图标使用站点根绝对路径（子路径部署 / file:// / 本地协议下可能 404）: " + href); continue; }
    if (/^(?:file:|[A-Za-z]:[\\/])/.test(href)) { res.problems.push("图标使用绝对磁盘路径: " + href); continue; }
    const clean = href.split(/[?#]/)[0];
    const p = path.resolve(site, clean);
    if (!isFile(p)) { res.problems.push("声明的图标文件不在静态包内: " + href); continue; }
    if (/\.png$/i.test(clean)) {
      const info = pngInfo(p);
      if (!info.ok) res.problems.push("图标 PNG 损坏: " + href + "（" + info.reason + "）");
      else if (fs.statSync(p).size < 100) res.problems.push("图标疑似占位空文件: " + href);
    } else if (fs.statSync(p).size === 0) res.problems.push("图标文件为空: " + href);
  }
  const hasIco = walkFiles(site).some((f) => path.basename(f).toLowerCase() === "favicon.ico");
  res.hasFaviconIco = hasIco;
  if (!hasIco) res.notes.push("静态包内没有 favicon.ico：若浏览器仍请求 /favicon.ico，以运行时 HTTP 记录为准");
  return res;
}

// ---------------------------------------------------------------- main
function main() {
  const { o, errors } = parseArgs(process.argv.slice(2));
  if (o.help) { process.stdout.write(USAGE); return 0; }
  if (errors.length) { process.stderr.write(errors.join("\n") + "\n\n" + USAGE); return 2; }

  const startedAt = new Date();
  const stamp = pacificStamp(startedAt);
  const outDir = path.resolve(o.outDir || path.join("/workspace/qa-reports", "master-" + stamp.compact));
  const logsDir = path.join(outDir, "logs");
  fs.mkdirSync(logsDir, { recursive: true });

  const tools = {};
  if (o.url) {
    const dir = path.join(outDir, "runtime");
    fs.mkdirSync(dir, { recursive: true });
    const args = ["--url", o.url, "--out-dir", dir, "--strict-exit"];
    if (o.fpsSeconds !== null) args.push("--fps-seconds", String(o.fpsSeconds));
    if (o.restarts !== null) args.push("--restarts", String(o.restarts));
    if (o.skipGamepad) args.push("--skip-gamepad");
    if (o.skipVisual) args.push("--skip-visual");
    console.log("[qa-all] 运行时验收 runner: " + o.url);
    tools.runner = runTool("runtime-runner", TOOLS.runner, args, logsDir);
    loadJson(tools.runner, path.join(dir, "qa-report.json"));
    console.log("[qa-all] runner 退出码 " + tools.runner.exitCode + (tools.runner.toolError ? " TOOL_ERROR: " + tools.runner.toolError : "") + (tools.runner.json ? " 自动化结论 " + tools.runner.json.automatedVerdict : ""));
  }
  if (o.root) {
    const dir = path.join(outDir, "exe-audit");
    fs.mkdirSync(dir, { recursive: true });
    const args = ["--root", path.resolve(o.root), "--out-dir", dir, "--strict-exit"];
    if (o.siteDir) args.push("--site-dir", path.resolve(o.siteDir));
    if (o.requireExe) args.push("--require-exe");
    console.log("[qa-all] 离线/exe 静态审计: " + o.root);
    tools.exe = runTool("exe-audit", TOOLS.exe, args, logsDir);
    loadJson(tools.exe, path.join(dir, "exe-audit-report.json"));
    console.log("[qa-all] exe-audit 退出码 " + tools.exe.exitCode + (tools.exe.toolError ? " TOOL_ERROR: " + tools.exe.toolError : "") + (tools.exe.json ? " 结论 " + tools.exe.json.verdict : ""));
  }
  if (o.artifactsDir) {
    const dir = path.join(outDir, "artifacts-visual");
    fs.mkdirSync(dir, { recursive: true });
    console.log("[qa-all] 研发截图像素体检: " + o.artifactsDir);
    tools.artifacts = runTool("artifacts-visual", TOOLS.vg, ["--images-dir", path.resolve(o.artifactsDir), "--out-dir", dir, "--strict-exit"], logsDir);
    loadJson(tools.artifacts, path.join(dir, "visual-gamepad-report.json"));
    console.log("[qa-all] artifacts 视觉退出码 " + tools.artifacts.exitCode + (tools.artifacts.toolError ? " TOOL_ERROR: " + tools.artifacts.toolError : "") + (tools.artifacts.json?.visualAudit ? " 视觉结论 " + tools.artifacts.json.visualAudit.verdict : ""));
  }

  if (o.root && !o.skipCodeAudit) {
    const dir = path.join(outDir, "code-audit");
    fs.mkdirSync(dir, { recursive: true });
    console.log("[qa-all] 源码静态红线审计 code-audit: " + o.root);
    tools.codeAudit = runTool("code-audit", TOOLS.code, ["--root", path.resolve(o.root), "--out-dir", dir, "--strict-exit"], logsDir);
    loadJson(tools.codeAudit, path.join(dir, "code-audit-report.json"));
    try {
      const so = fs.readFileSync(tools.codeAudit.stdoutLog, "utf8");
      const se = fs.readFileSync(tools.codeAudit.stderrLog, "utf8");
      fs.writeFileSync(path.join(logsDir, "code-audit.log"), "$ " + tools.codeAudit.command + "\n" + so + (se ? "\n[stderr]\n" + se : "") + "\n[exit] " + tools.codeAudit.exitCode + "\n");
    } catch {}
    console.log("[qa-all] code-audit 退出码 " + tools.codeAudit.exitCode + (tools.codeAudit.toolError ? " TOOL_ERROR: " + tools.codeAudit.toolError : "") + (tools.codeAudit.json ? " 结论 " + tools.codeAudit.json.verdict : ""));
  }

  const R = tools.runner?.json || null;
  const E = tools.exe?.json || null;
  const A = tools.artifacts?.json || null;
  const runnerOk = !!(R && !tools.runner.toolError);
  const exeOk = !!(E && !tools.exe.toolError);
  const artOk = !!(A && !tools.artifacts.toolError);
  const C = tools.codeAudit?.json || null;
  const codeOk = !!(C && !tools.codeAudit.toolError);
  const codeFindings = codeOk ? (C.findings || []) : [];
  const fmtCode = (f) => "[" + f.severity + "][" + f.check + "] " + f.location + " " + f.message + (f.fix ? "（修改：" + f.fix + "）" : "");

  // ---------------- automated suite
  const suite = [];
  const addS = (source, id, name, status, detail, extra = {}) => suite.push({ source, id, name, status, detail, ...extra });
  for (const [key, label] of [["runner", "runtime runner"], ["exe", "exe-audit"], ["artifacts", "artifacts visual"], ["codeAudit", "code-audit 源码静态审计"]]) {
    const t = tools[key];
    if (!t) { addS("orchestrator", "TOOL-" + key, label + " 子工具", "SKIPPED", key === "codeAudit" && o.root && o.skipCodeAudit ? "已跳过（--skip-code-audit）" : "未提供对应输入，未运行"); continue; }
    if (t.toolError) addS("orchestrator", "TOOL-" + key, label + " 子工具执行", AUTO_REJECT, "TOOL_ERROR: " + t.toolError + "（日志 " + t.stderrLog + "）", { toolError: true });
    else addS("orchestrator", "TOOL-" + key, label + " 子工具执行", AUTO_PASS, "退出码 " + t.exitCode + "，报告 " + t.jsonPath);
  }
  if (runnerOk) {
    for (const c of R.checks || []) addS("runtime", c.id, c.name, c.verdict === "REJECT" ? AUTO_REJECT : c.verdict === "PASS" ? AUTO_PASS : PENDING, c.detail || "", { redline: c.redline, severity: c.severity });
    if (R.fatal) addS("runtime", "RUNNER-FATAL", "runner 运行中断", AUTO_REJECT, String(R.fatal));
    if (R.visualAudit && R.visualAudit.verdict === "SKIPPED") addS("runtime", "VIS-PIX", "关键帧像素体检", PENDING, "已跳过（--skip-visual）");
    if (R.gamepadAudit && R.gamepadAudit.verdict === "SKIPPED") addS("runtime", "D3-07", "虚拟手柄回归", PENDING, "已跳过（--skip-gamepad）");
  } else if (o.url) addS("runtime", "RUNTIME-MISSING", "运行时检查结果", AUTO_REJECT, "runner 未产出可解析的 qa-report.json（TOOL_ERROR）");
  else addS("runtime", "RUNTIME-SKIPPED", "运行时报错 / FPS / 重开 / 手柄", PENDING, "未提供 --url，运行时项全部待测");
  if (exeOk) {
    for (const c of E.checks || []) {
      const st = c.status === "FAIL" ? AUTO_REJECT : c.status === "PASS" ? AUTO_PASS : PENDING;
      const rel = (E.findings || []).filter((f) => f.check === c.id && f.severity !== "P2");
      addS("exe-audit", c.id, c.title, st, (c.note ? c.note + "；" : "") + "status=" + c.status + (rel.length ? "；" + rel.map(fmtFinding).join(" | ") : ""), { level: c.level });
    }
    const p2 = (E.findings || []).filter((f) => f.severity === "P2");
    if (p2.length) addS("exe-audit", "EXE-P2", "exe-audit P2 提示", PENDING, p2.map(fmtFinding).join(" | "));
  } else if (o.root) addS("exe-audit", "EXE-MISSING", "离线/exe 审计结果", AUTO_REJECT, "exe-audit 未产出可解析的 exe-audit-report.json（TOOL_ERROR）");
  else addS("exe-audit", "EXE-SKIPPED", "Web + Windows .exe 离线审计", PENDING, "未提供 --root，打包/离线项待测");
  if (artOk) {
    const v = A.visualAudit;
    if (!v) addS("artifacts-visual", "ART-VIS-PIX", "研发截图像素体检", AUTO_REJECT, "visual-gamepad-report.json 中没有 visualAudit");
    else {
      const st = v.verdict === "REJECT" ? AUTO_REJECT : v.verdict === "PASS" ? AUTO_PASS : PENDING;
      addS("artifacts-visual", "ART-VIS-PIX", "研发提交截图像素体检（" + v.frameCount + " 帧）", st, "视觉 " + v.verdict + "；REJECT 帧: " + ((v.rejectedFrames || []).join(", ") || "无") + "；WARN 帧: " + ((v.warnFrames || []).join(", ") || "无") + (v.frameCount === 0 ? "；目录中没有 PNG" : ""));
    }
  } else if (o.artifactsDir) addS("artifacts-visual", "ART-MISSING", "研发截图体检结果", AUTO_REJECT, "visual-gamepad 未产出可解析报告（TOOL_ERROR）");
  else addS("artifacts-visual", "ART-SKIPPED", "研发提交截图像素体检", PENDING, "未提供 --artifacts-dir");

  if (codeOk) {
    for (const c of C.checks || []) {
      const rel = codeFindings.filter((f) => f.check === c.id);
      const st = rel.length ? AUTO_REJECT : AUTO_PASS;
      addS("code-audit", c.id, c.title, st, "映射 " + c.mappedM1Id + "；" + (rel.length ? rel.map(fmtCode).join(" | ") : "源码静态零违规" + (["P0-2", "P0-3", "P0-4", "P0-5"].includes(c.mappedM1Id) ? "，仍需实机 WebGL/听感复核" : "")), { mappedM1Id: c.mappedM1Id });
    }
    if (C.scannedFileCount === 0) addS("code-audit", "CODE-NO-SOURCE", "源码静态审计扫描范围", AUTO_REJECT, "--root 下未扫描到合格源码文件，静态审计不能视为通过");
  } else if (o.root && !o.skipCodeAudit) addS("code-audit", "CODE-MISSING", "源码静态审计结果", AUTO_REJECT, "code-audit 未产出可解析的 code-audit-report.json（TOOL_ERROR）");
  else if (o.root) addS("code-audit", "CODE-SKIPPED", "源码静态红线审计", PENDING, "已跳过（--skip-code-audit），P0-2~P0-5 源码隐患需人工查源码");
  else addS("code-audit", "CODE-SKIPPED", "源码静态红线审计", PENDING, "未提供 --root，源码静态审计未运行");

  // ---------------- evidence
  const httpErrors = runnerOk ? (R.errors?.httpErrors || []) : [];
  const webglWarnings = runnerOk ? (R.errors?.webglWarnings || []) : [];
  const consoleErrors = runnerOk ? [...(R.errors?.consoleErrors || []), ...(R.errors?.uncaughtErrors || [])] : [];
  const faviconHttp = httpErrors.filter((e) => /favicon|apple-touch-icon/i.test(String(e.url || "")));
  const favStatic = exeOk ? faviconStatic(E, path.resolve(o.root)) : { checked: false, problems: [], notes: [], declared: [] };
  const exeFindings = exeOk ? (E.findings || []) : [];
  const favFindings = exeFindings.filter((f) => /favicon/i.test(String(f.message) + " " + String(f.ref || "")) && /PATH-04|CDN-01|PATH-03|PATH-01/.test(f.check));
  const runtimeVisualIssues = runnerOk ? frameIssues(R.visualAudit) : [];
  const artVisualIssues = artOk ? frameIssues(A.visualAudit) : [];
  const blackFrames = [...runtimeVisualIssues.map((x) => ({ src: "runtime", ...x })), ...artVisualIssues.map((x) => ({ src: "artifacts", ...x }))].filter((x) => x.id === "VIS-BLACK" || x.id === "VIS-DECODE");
  const shaderText = /shader|glsl|#version|sampler3D|THREE\.WebGLProgram|undeclared|precision|program link/i;
  const shaderMsgs = [...webglWarnings.map((e) => String(e.text || "")), ...consoleErrors.map((e) => String(e.text || e.message || ""))].filter((t) => shaderText.test(t));
  const chk = (id) => (runnerOk ? (R.checks || []).find((c) => c.id === id) : null);

  // ---------------- 27 M1 items
  const m1 = parseM1(M1_FILE);
  const items = m1.items.map((it) => ({ ...it, status: PENDING, evidence: [], rule: "自动化无法验证该项的全部口径，需人工按 m1-must-check.md 实机复核" }));
  const byId = Object.fromEntries(items.map((x) => [x.id, x]));
  const setItem = (id, status, ev, rule) => {
    const x = byId[id];
    if (!x) return;
    if (x.status === AUTO_REJECT && status !== AUTO_REJECT) { if (ev) x.evidence.push(ev); return; }
    x.status = status;
    if (ev) x.evidence.push(ev);
    if (rule) x.rule = rule;
  };

  // M1-FAV-01
  {
    const ev = [];
    let reject = false;
    if (runnerOk) {
      if (faviconHttp.length) { reject = true; ev.push("runtime favicon 相关 HTTP 错误 " + faviconHttp.length + " 条: " + faviconHttp.map((e) => (e.status || e.error || e.kind) + " " + e.url).join("; ")); }
      else ev.push("runtime 未捕获 favicon 相关 HTTP 错误");
      if (httpErrors.length && !faviconHttp.length) ev.push("runtime 存在其他 HTTP ≥400/请求失败 " + httpErrors.length + " 条（归 D3-08）");
    }
    if (exeOk) {
      if (favFindings.length) { reject = true; ev.push("exe-audit favicon 相关问题: " + favFindings.map(fmtFinding).join(" | ")); }
      if (favStatic.checked) {
        if (favStatic.problems.length) { reject = true; ev.push("静态核对: " + favStatic.problems.join("；")); }
        else ev.push("静态核对: index.html 声明图标 " + (favStatic.declared.join(", ") || "无") + "，均为包内相对路径且文件存在");
      }
      ev.push(...favStatic.notes);
    }
    if (reject) setItem("M1-FAV-01", AUTO_REJECT, ev.join("；"), "favicon 404 / 未声明 / 外链 / 根路径 / 文件缺失 → AUTO_REJECT");
    else if (runnerOk && httpErrors.length === 0 && (!o.root || (exeOk && favStatic.checked && !favFindings.length))) setItem("M1-FAV-01", AUTO_PASS, ev.join("；") + "；仍需人工在 DevTools Network 过滤 favicon 复核，并断网启动 .exe 复核", "runtime 0 HTTP 错误且静态图标声明合规");
    else setItem("M1-FAV-01", PENDING, ev.join("；") || "runtime 未运行，无法确认 favicon 404", "需要 runtime 证据才能 AUTO_PASS");
  }

  // P0-2 / P0-3 / P0-4 shader
  for (const id of ["P0-2", "P0-3", "P0-4"]) {
    const ev = [];
    let reject = false;
    if (runnerOk) {
      if (webglWarnings.length) { reject = true; ev.push("runtime WebGL 警告/错误 " + webglWarnings.length + " 条: " + webglWarnings.slice(0, 5).map((e) => String(e.text || "").slice(0, 160)).join(" | ")); }
      if (shaderMsgs.length) { reject = true; ev.push("疑似着色器编译/链接错误: " + [...new Set(shaderMsgs)].slice(0, 5).map((t) => t.slice(0, 160)).join(" | ")); }
      if (!webglWarnings.length && !shaderMsgs.length) ev.push("runtime 0 WebGL warnings");
    }
    if (blackFrames.length) { reject = true; ev.push("黑屏/死画面/解码失败帧: " + blackFrames.map((x) => x.src + ":" + x.file + "(" + x.id + ")").join(", ")); }
    if (reject) setItem(id, AUTO_REJECT, ev.join("；"), "WebGL/shader 报错或黑屏死画面 → AUTO_REJECT");
    else setItem(id, PENDING, (ev.join("；") || "runtime 未运行") + (runnerOk ? "；confirm shader features visually（源码 #version / RawShaderMaterial / 注入点 / sampler3D 精度与画面效果需人工核对）" : ""), "无报错不等于着色器特性正确，保持待人工终审");
  }

  // code-audit → P0-2 / P0-3 / P0-4 / P0-5（静态违规可打回；静态零违规不得替代实机复核）
  {
    const map = { "P0-2": ["CODE-GLSL-VER"], "P0-3": ["CODE-INJECT"], "P0-4": ["CODE-SAMPLER3D"], "P0-5": ["CODE-AUDIO-KS", "CODE-AUDIO-LIMITER"] };
    for (const [id, checks] of Object.entries(map)) {
      const x = byId[id];
      if (!x) continue;
      if (!codeOk) {
        x.evidence.push(o.root && o.skipCodeAudit ? "code-audit 已跳过（--skip-code-audit）" : o.root ? "code-audit TOOL_ERROR，源码静态审计无结果" : "未提供 --root，code-audit 未运行");
        if (o.root && !o.skipCodeAudit && x.status !== AUTO_REJECT) setItem(id, AUTO_REJECT, "", "code-audit 子工具异常 → AUTO_REJECT");
        continue;
      }
      const rel = codeFindings.filter((f) => checks.includes(f.check));
      const p0 = rel.filter((f) => f.severity === "P0");
      if (p0.length) setItem(id, AUTO_REJECT, "code-audit 源码静态违规: " + rel.map(fmtCode).join(" | "), "code-audit " + checks.join("/") + " 源码静态 P0 违规 → AUTO_REJECT");
      else if (rel.length) { x.evidence.push("code-audit 源码静态提示（非 P0）: " + rel.map(fmtCode).join(" | ")); }
      else x.evidence.push("code-audit " + checks.join("/") + " 源码静态零违规，仍需实机 WebGL/听感复核");
      if (x.status !== AUTO_REJECT && !x.rule.includes("源码静态")) x.rule = (x.rule ? x.rule + "；" : "") + "源码静态零违规仍保持待人工终审";
    }
  }

  // code-audit → M1-P1-09 清理
  if (codeOk) {
    const rel = codeFindings.filter((f) => f.check === "CODE-CLEANUP");
    if (rel.length) setItem("M1-P1-09", AUTO_REJECT, "code-audit 源码缺少清理: " + rel.map(fmtCode).join(" | "), "code-audit CODE-CLEANUP 缺少 dispose / 音频清理 → AUTO_REJECT");
    else byId["M1-P1-09"].evidence.push("code-audit CODE-CLEANUP 源码静态零违规（dispose / 音频 stop·disconnect·close 存在），重开后循环音残留仍需人工听测");
  }

  // M1-P1-11 performance budget (checklist meaning): FPS reject only
  {
    const fpsChecks = ["D3-01", "D3-02", "D3-03"].map(chk).filter(Boolean);
    const bad = fpsChecks.filter((c) => c.verdict === "REJECT");
    if (bad.length) setItem("M1-P1-11", AUTO_REJECT, "runtime FPS 不达标: " + bad.map((c) => c.id + " " + c.detail).join("；") + (R.fps?.softwareRenderer ? "（软件渲染环境，需硬件 GPU 复测确认归因）" : ""), "1080p Avg FPS < 60 / 1% Low < 45 / 卡顿尖刺 → AUTO_REJECT");
    else setItem("M1-P1-11", PENDING, (fpsChecks.length ? "runtime FPS: " + fpsChecks.map((c) => c.id + " " + c.detail).join("；") + (R.fps && !R.fps.stressStandardMet ? "；采样 " + R.fps.requestedSeconds + "s 未达 60s 满载口径" : "") : "runtime 未运行") + "；降级顺序 5 步与 DPR=1.5 对照数据需人工核对", "性能预算项：FPS 失败可自动打回，通过仍需人工核对降级顺序");
  }

  // M1-P1-12 offline packaging / relative paths / exe
  {
    if (!o.root) setItem("M1-P1-12", PENDING, "未提供 --root，exe-audit 未运行", "exe-audit 跳过 → 待人工");
    else if (!exeOk) setItem("M1-P1-12", AUTO_REJECT, "exe-audit TOOL_ERROR: " + tools.exe.toolError, "子工具异常 → REJECT");
    else {
      const scope = ["CDN-01", "PATH-01", "PATH-02", "PATH-03", "PATH-04", "WEB-01", "WEB-02", "WIN-01", "WIN-02"];
      const bad = exeFindings.filter((f) => scope.includes(f.check) && (f.severity === "P0" || f.severity === "P1"));
      const runtimeExternal = runnerOk ? httpErrors.filter((e) => /^https?:/i.test(String(e.url || "")) && !/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/i.test(String(e.url || ""))) : [];
      if (bad.length || E.verdict === "REJECT" || runtimeExternal.length) setItem("M1-P1-12", AUTO_REJECT, "exe-audit 结论 " + E.verdict + "（P0=" + E.counts?.P0 + " P1=" + E.counts?.P1 + " P2=" + E.counts?.P2 + "）" + (bad.length ? "；离线/路径/打包 P0/P1: " + bad.map(fmtFinding).join(" | ") : "") + (runtimeExternal.length ? "；runtime 外部请求失败: " + runtimeExternal.map((e) => e.url).join(", ") : ""), "exe-audit 存在离线/路径/exe 的 P0/P1 → AUTO_REJECT");
      else if (!o.requireExe) setItem("M1-P1-12", PENDING, "exe-audit 结论 " + E.verdict + "，离线/路径/打包项 0 个 P0/P1，但未加 --require-exe，缺少 .exe 不会被判 P0，故不自动通过", "");
      else setItem("M1-P1-12", AUTO_PASS, "exe-audit 结论 " + E.verdict + "，离线/路径/打包项 0 个 P0/P1（--require-exe=true）；断网启动 .exe 与构建复制清单仍需人工复核", "exe-audit 通过且 0 P0/P1 离线问题");
    }
  }

  // M1-P2-04 / M1-P2-05 fonts
  {
    const fontRe = /font|woff2?|\.ttf|\.otf|\.eot|fonts\.googleapis|fonts\.gstatic|字体/i;
    const fontBad = exeFindings.filter((f) => ["CDN-01", "PATH-04", "PATH-03", "PATH-01"].includes(f.check) && f.severity !== "P2" && fontRe.test(String(f.message) + " " + String(f.ref || "") + " " + String(f.file || "")));
    const fontHttp = httpErrors.filter((e) => fontRe.test(String(e.url || "")));
    const fontCdn = fontBad.filter((f) => f.check === "CDN-01");
    if (fontBad.length || fontHttp.length) {
      setItem("M1-P2-04", AUTO_REJECT, [...fontBad.map(fmtFinding), ...fontHttp.map((e) => "runtime 字体请求失败 " + (e.status || e.error) + " " + e.url)].join(" | "), "外链字体 CDN / 字体文件缺失 → AUTO_REJECT");
      if (fontCdn.length) setItem("M1-P2-05", AUTO_REJECT, "字体走了网络: " + fontCdn.map(fmtFinding).join(" | "), "兜底不得改成联网字体 → AUTO_REJECT");
      else setItem("M1-P2-05", PENDING, "字体文件缺失会影响加载，但 font-display 超时兜底需人工在副本中阻断字体验证", "");
    } else {
      setItem("M1-P2-04", PENDING, (exeOk ? "exe-audit 未发现字体 CDN / 字体缺失" : "exe-audit 未运行") + "；4 个 woff2 构建校验、OFL 许可证、实际渲染字体是否为随包字体需人工核对", "");
      setItem("M1-P2-05", PENDING, "font-display 超时兜底需在副本中延迟/阻断字体文件人工验证；标题帧文字可见性需人工看图", "");
    }
  }

  // M1-P1-09 restart audio / leak
  {
    const c = chk("D3-09");
    if (c && c.verdict === "REJECT") setItem("M1-P1-09", AUTO_REJECT, "runtime D3-09 重开泄漏失败: " + c.detail, "D3-09 内存/监听器泄漏 → AUTO_REJECT");
    else setItem("M1-P1-09", PENDING, (c ? "runtime D3-09 " + c.verdict + ": " + c.detail : "runtime 未运行") + "；headless 静音，循环音（蓄力/激光/环境）残留必须人工听测", "内存无泄漏不等于音频无残留");
  }

  // ---------------- 12 redlines
  const redlines = [];
  const rl = (id, name, status, basis) => redlines.push({ id, name, status, basis });
  const visPix = runnerOk ? chk("VIS-PIX") : null;
  const artVis = artOk ? A.visualAudit : null;
  const visReject = !!((visPix && visPix.verdict === "REJECT") || (artVis && artVis.verdict === "REJECT") || blackFrames.length > 0);
  const visBasis = [visPix ? "runtime VIS-PIX " + visPix.verdict + "（" + visPix.detail + "）" : (runnerOk && R.visualAudit?.verdict === "SKIPPED" ? "runtime 像素体检已跳过" : "runtime 未运行"), artVis ? "研发截图视觉 " + artVis.verdict + "（REJECT 帧: " + ((artVis.rejectedFrames || []).join(", ") || "无") + "）" : "未提供研发截图"].join("；");
  const manualNames = {
    1: "零白模/塑料感、PBR/Rim Light、动态飘带拖尾",
    2: "火焰山四层体积云与景深、色彩基调、三段地标",
    3: "弹幕高对比可读性、敌我弹道隔离",
    4: "四主角 8 维差异化",
    6: "输入延迟 <16ms、受击闪白、35–50ms 顿帧",
    7: "0.38m 判定箱、擦弹、撞怪降级不死、P 升级+使魔、旋转金币、B 保险",
    9: "牛魔王三阶段变形、部位破坏、≥0.7s 预警",
    10: "国风鎏金水墨 UI、HUD 不遮挡",
    11: "BGM/音效/音量控制（headless 静音）",
  };
  for (let n = 1; n <= 12; n++) {
    if (n === 5) {
      const cs = ["D3-01", "D3-02", "D3-03"].map(chk).filter(Boolean);
      const name = "60 FPS 流畅度（Avg ≥60，1% Low ≥45，无 >50ms 尖刺）";
      if (!cs.length) rl("#5", name, PENDING, "runtime 未运行");
      else if (cs.some((c) => c.verdict === "REJECT")) rl("#5", name, AUTO_REJECT, cs.map((c) => c.id + " " + c.verdict + " " + c.detail).join("；") + (R.fps?.softwareRenderer ? "；软件渲染环境" : ""));
      else rl("#5", name, R.fps?.stressStandardMet ? AUTO_PASS : PENDING, cs.map((c) => c.id + " " + c.detail).join("；") + (R.fps?.stressStandardMet ? "" : "；采样 " + R.fps?.requestedSeconds + "s < 60s 满载口径，终判需 60s Boss 满载"));
      continue;
    }
    if (n === 8) {
      const c = chk("D3-07");
      if (c && c.verdict === "REJECT") rl("#8", "键盘 + 手柄支持", AUTO_REJECT, c.detail);
      else rl("#8", "键盘 + 手柄支持", PENDING, (c ? "虚拟手柄回归 " + c.verdict + "（" + c.detail + "）" : runnerOk ? "虚拟手柄回归已跳过" : "runtime 未运行") + "；菜单/选人/结算手柄流程、实体手柄与键盘手感需人工");
      continue;
    }
    if (n === 12) {
      const parts = [];
      let rej = false, allRan = true;
      const e8 = chk("D3-08"), e9 = chk("D3-09");
      if (e8) { parts.push("D3-08 " + e8.verdict + "（" + e8.detail + "）"); if (e8.verdict === "REJECT") rej = true; } else { parts.push("D3-08 未运行"); allRan = false; }
      if (e9) { parts.push("D3-09 " + e9.verdict + "（" + e9.detail + "）"); if (e9.verdict === "REJECT") rej = true; if (R.options && R.options.restarts < 3) { parts.push("重开 " + R.options.restarts + " 次 < 3 次，未覆盖 3 次重开口径"); allRan = false; } } else { parts.push("D3-09 未运行"); allRan = false; }
      if (exeOk) { parts.push("exe-audit " + E.verdict + "（P0=" + E.counts?.P0 + " P1=" + E.counts?.P1 + "）"); if (E.verdict === "REJECT" || exeFindings.some((f) => f.severity === "P1" && f.check !== "DOC-01")) rej = true; if (!o.requireExe) { parts.push("未加 --require-exe"); allRan = false; } } else { parts.push(o.root ? "exe-audit TOOL_ERROR" : "exe-audit 未运行"); if (o.root) rej = true; allRan = false; }
      if (byId["M1-FAV-01"].status === AUTO_REJECT) { rej = true; parts.push("M1-FAV-01 favicon AUTO_REJECT"); }
      if (tools.runner?.toolError) rej = true;
      rl("#12", "零报错 + 3 次重开无泄漏 + Web/exe 离线打包", rej ? AUTO_REJECT : allRan && byId["M1-FAV-01"].status === AUTO_PASS ? AUTO_PASS : PENDING, parts.join("；") + (rej ? "" : "；断网启动 .exe 需人工复核"));
      continue;
    }
    const nm = manualNames[n];
    if ((n === 3 || n === 10) && visReject) rl("#" + n, nm, AUTO_REJECT, "像素体检发现异常：" + visBasis + "；建模/风格仍需人工");
    else rl("#" + n, nm, PENDING, ((n === 3 || n === 10) ? visBasis + "；" : "") + "需人工审阅 contact-sheet.png 与实机试玩");
  }
  const visSources = [visPix ? visPix.verdict : null, artVis ? artVis.verdict : null].filter(Boolean);
  const visPixStatus = visReject ? AUTO_REJECT : visSources.length && visSources.every((v) => v === "PASS") ? AUTO_PASS : PENDING;
  redlines.push({ id: "VIS-PIX", name: "关键帧/研发截图像素体检（黑屏、过暗过曝、中心 62%×68% 遮挡、弹幕对比）", status: visPixStatus, basis: visBasis + "；像素体检仅为初筛" });

  // ---------------- counts & verdict
  const count = (arr) => ({ AUTO_PASS: arr.filter((x) => x.status === AUTO_PASS).length, AUTO_REJECT: arr.filter((x) => x.status === AUTO_REJECT).length, PENDING_MANUAL_REVIEW: arr.filter((x) => x.status === PENDING).length, SKIPPED: arr.filter((x) => x.status === "SKIPPED").length, total: arr.length });
  const suiteCounts = count(suite);
  const m1Counts = count(items);
  const rlCounts = count(redlines);
  const anyReject = suite.some((x) => x.status === AUTO_REJECT) || items.some((x) => x.status === AUTO_REJECT) || redlines.some((x) => x.status === AUTO_REJECT);
  const overall = anyReject ? "REJECT" : PENDING;
  const toolErrors = Object.values(tools).filter((t) => t.toolError).map((t) => ({ tool: t.name, error: t.toolError, exitCode: t.exitCode, stderrLog: t.stderrLog }));

  const finishedAt = new Date();
  const report = {
    tool: "xiyou-qa-all", version: VERSION,
    generatedAt: pacificStamp(finishedAt).human, startedAt: stamp.human, timezone: "America/Los_Angeles",
    outDir,
    inputs: { url: o.url, root: o.root ? path.resolve(o.root) : null, artifactsDir: o.artifactsDir ? path.resolve(o.artifactsDir) : null, requireExe: o.requireExe, strictExit: o.strictExit, fpsSeconds: o.fpsSeconds, restarts: o.restarts, siteDir: o.siteDir, skipGamepad: o.skipGamepad, skipVisual: o.skipVisual, skipCodeAudit: o.skipCodeAudit },
    overallVerdict: overall,
    verdictRule: "任一自动化检查、子工具（TOOL_ERROR）或映射 M1 条目为 AUTO_REJECT → REJECT；否则 PENDING_MANUAL_REVIEW。总控永不自动给出最终 PASS，最终 PASS 须人工审阅 contact-sheet.png、研发截图并实机试玩，且 27 条全部闭环。",
    counts: { automatedSuite: suiteCounts, m1MustCheck: m1Counts, redlines: rlCounts },
    toolErrors,
    subTools: Object.fromEntries(Object.entries(tools).map(([k, t]) => [k, { name: t.name, command: t.command, exitCode: t.exitCode, signal: t.signal, durationSec: t.durationSec, jsonPath: t.jsonPath, jsonLoaded: !!t.json, toolError: t.toolError, stdoutLog: t.stdoutLog, stderrLog: t.stderrLog, verdict: k === "runner" ? t.json?.automatedVerdict ?? null : t.json?.verdict ?? null }])),
    m1Source: { file: M1_FILE, parsedCount: items.filter((x) => x.parsed).length, missingIds: m1.missing, extraIds: m1.extra },
    mappingNotes: [
      "编号以 m1-must-check.md 原文为准：M1-P1-11 = 性能预算叠加与降级顺序（FPS 失败可自动打回）；M1-P1-12 = 双端打包与离线零外链（直接映射 exe-audit）。",
      "M1-P2-04 = 字体回退链含系统字体（字体 CDN / 字体缺失可自动打回）；M1-P2-05 = font-display: block（仅在字体走网络时自动打回）。",
      "自动化只能打回或给出局部通过证据；视觉质感、机制手感、音频项一律保留 PENDING_MANUAL_REVIEW。",
      "code-audit（--root 时自动运行）：CODE-GLSL-VER→P0-2，CODE-INJECT→P0-3，CODE-SAMPLER3D→P0-4，CODE-AUDIO-KS/CODE-AUDIO-LIMITER→P0-5，CODE-CLEANUP→M1-P1-09；源码静态零违规时 P0-2~P0-5 仍为 PENDING_MANUAL_REVIEW。CODE-QA-HOOKS 进入自动化套件。",
    ],
    automatedSuite: suite,
    m1MustCheck: items,
    redlines,
    evidence: {
      runtime: runnerOk ? { automatedVerdict: R.automatedVerdict, errorCounts: R.errors?.counts, fps: R.fps ? { avgFps: R.fps.avgFps, onePercentLowFps: R.fps.onePercentLowFps, stutterSpikesOver50ms: R.fps.stutterSpikesOver50ms, requestedSeconds: R.fps.requestedSeconds, softwareRenderer: R.fps.softwareRenderer, renderer: R.fps.webgl?.renderer } : null, contactSheet: R.contactSheet?.path || null, screenshots: (R.screenshots || []).map((s) => s.path || s.file), visualVerdict: R.visualAudit?.verdict || null, gamepadVerdict: R.gamepadAudit?.verdict || null, debugHooks: R.debugHooks } : null,
      exeAudit: exeOk ? { verdict: E.verdict, counts: E.counts, target: E.target, findings: exeFindings, faviconStatic: favStatic } : null,
      codeAudit: codeOk ? { verdict: C.verdict, counts: C.counts, discovery: C.discovery, scannedFileCount: C.scannedFileCount, scannedFiles: C.scannedFiles, checks: C.checks, findings: codeFindings, mappedM1Ids: C.mappedM1Ids, hooks: C.hooks, cleanup: C.cleanup, notes: C.notes, reportJson: tools.codeAudit.jsonPath, log: path.join(logsDir, "code-audit.log") } : null,
      artifactsVisual: artOk ? { verdict: A.visualAudit?.verdict || null, frameCount: A.visualAudit?.frameCount ?? null, rejectedFrames: A.visualAudit?.rejectedFrames || [], warnFrames: A.visualAudit?.warnFrames || [], frames: (A.visualAudit?.frames || []).map((f) => ({ file: f.file, role: f.role, verdict: f.verdict, issues: (f.issues || []).map((i) => i.id + ": " + i.message), warnings: (f.warnings || []).map((i) => i.id + ": " + i.message) })) } : null,
    },
    manualReviewRequired: [
      ...items.filter((x) => x.status === PENDING).map((x) => x.id + " " + x.title),
      "12 条红线中的视觉/机制/音频项：人工审阅 " + (runnerOk && R.contactSheet?.path ? R.contactSheet.path : "contact-sheet.png") + " 并实机试玩（键盘 + 实体手柄）",
    ],
  };
  fs.writeFileSync(path.join(outDir, "qa-master-report.json"), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(outDir, "qa-master-report.md"), renderMd(report));
  console.log("[qa-all] 总结论 " + overall + " | 自动化套件 PASS=" + suiteCounts.AUTO_PASS + " REJECT=" + suiteCounts.AUTO_REJECT + " PENDING=" + suiteCounts.PENDING_MANUAL_REVIEW + " | M1 27 条 PASS=" + m1Counts.AUTO_PASS + " REJECT=" + m1Counts.AUTO_REJECT + " PENDING=" + m1Counts.PENDING_MANUAL_REVIEW);
  console.log("[qa-all] 报告 " + path.join(outDir, "qa-master-report.md"));
  if (o.strictExit && overall === "REJECT") return 3;
  return 0;
}

function esc(s) { return String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " "); }
function mark(s) { return s === AUTO_REJECT ? "**AUTO_REJECT**" : s === AUTO_PASS ? "AUTO_PASS" : s === "SKIPPED" ? "SKIPPED" : "PENDING_MANUAL_REVIEW"; }

function renderMd(r) {
  const L = [];
  L.push("# 《西游之刃》一键联合验收总报告（qa-master-report）", "");
  L.push("- 生成时间：" + r.generatedAt);
  L.push("- 总结论：**" + r.overallVerdict + "**" + (r.overallVerdict === "REJECT" ? "（打回返工）" : "（自动化未发现打回项，仍须人工终审，不等于 PASS）"));
  L.push("- 判定规则：" + r.verdictRule);
  L.push("- 输入：--url=" + (r.inputs.url || "（无）") + "，--root=" + (r.inputs.root || "（无）") + "，--artifacts-dir=" + (r.inputs.artifactsDir || "（无）") + "，--require-exe=" + r.inputs.requireExe + "，--strict-exit=" + r.inputs.strictExit);
  L.push("");
  L.push("## 一、计数汇总", "");
  L.push("| 范围 | AUTO_PASS | AUTO_REJECT | PENDING_MANUAL_REVIEW | SKIPPED | 合计 |", "| --- | ---: | ---: | ---: | ---: | ---: |");
  for (const [k, label] of [["automatedSuite", "自动化检查套件（含子工具执行状态）"], ["m1MustCheck", "M1 首版必查 27 条"], ["redlines", "12 条 3A 红线 + VIS-PIX"]]) {
    const c = r.counts[k];
    L.push("| " + label + " | " + c.AUTO_PASS + " | " + c.AUTO_REJECT + " | " + c.PENDING_MANUAL_REVIEW + " | " + c.SKIPPED + " | " + c.total + " |");
  }
  L.push("");
  const rejects = [
    ...r.automatedSuite.filter((x) => x.status === AUTO_REJECT).map((x) => "[自动化][" + x.source + "][" + x.id + "] " + x.name + " → " + x.detail),
    ...r.m1MustCheck.filter((x) => x.status === AUTO_REJECT).map((x) => "[M1][" + x.id + "][" + x.severity + "] " + x.title + " → " + x.evidence.join("；")),
    ...r.redlines.filter((x) => x.status === AUTO_REJECT).map((x) => "[红线][" + x.id + "] " + x.name + " → " + x.basis),
  ];
  L.push("## 二、AUTO_REJECT 打回项（" + rejects.length + "）", "");
  if (!rejects.length) L.push("无。");
  rejects.forEach((x, i) => L.push((i + 1) + ". ❌ " + x));
  L.push("");
  if (r.toolErrors.length) {
    L.push("### 子工具异常（TOOL_ERROR）", "");
    for (const t of r.toolErrors) L.push("- **" + t.tool + "**：TOOL_ERROR " + t.error + "（退出码 " + t.exitCode + "，日志 " + t.stderrLog + "）");
    L.push("");
  }
  L.push("## 三、子工具执行", "");
  L.push("| 子工具 | 命令 | 退出码 | 耗时(s) | 子结论 | JSON | TOOL_ERROR |", "| --- | --- | ---: | ---: | --- | --- | --- |");
  for (const t of Object.values(r.subTools)) L.push("| " + t.name + " | " + esc(t.command) + " | " + t.exitCode + " | " + t.durationSec + " | " + (t.verdict ?? "—") + " | " + (t.jsonLoaded ? t.jsonPath : "缺失") + " | " + (t.toolError ? esc(t.toolError) : "无") + " |");
  L.push("");
  L.push("## 四、自动化检查套件", "");
  L.push("| 来源 | 编号 | 项目 | 状态 | 证据 |", "| --- | --- | --- | --- | --- |");
  for (const x of r.automatedSuite) L.push("| " + x.source + " | " + x.id + " | " + esc(x.name) + " | " + mark(x.status) + " | " + esc(x.detail) + " |");
  L.push("");
  L.push("## 五、M1 首版必查 27 条", "");
  L.push("来源：" + r.m1Source.file + "，解析到 " + r.m1Source.parsedCount + "/27 条" + (r.m1Source.missingIds.length ? "，缺失编号：" + r.m1Source.missingIds.join(", ") : "") + "。用户要求：27 条必须逐条改到 PASS，不得跳过。", "");
  for (const n of r.mappingNotes) L.push("- " + n);
  L.push("");
  L.push("| 编号 | 级别 | 章节 | 标题 | 状态 | 证据 / 待人工内容 |", "| --- | --- | --- | --- | --- | --- |");
  for (const x of r.m1MustCheck) L.push("| " + x.id + " | " + x.severity + " | " + esc(x.section) + " | " + esc(x.title) + " | " + mark(x.status) + " | " + esc(x.evidence.join("；") || x.rule) + " |");
  L.push("");
  L.push("## 六、12 条 3A 红线", "");
  L.push("| 红线 | 项目 | 自动化状态 | 依据 |", "| --- | --- | --- | --- |");
  for (const x of r.redlines) L.push("| " + x.id + " | " + esc(x.name) + " | " + mark(x.status) + " | " + esc(x.basis) + " |");
  L.push("");
  L.push("## 七、待人工终审清单", "");
  for (const x of r.manualReviewRequired) L.push("- " + x);
  L.push("");
  L.push("## 八、证据路径", "");
  if (r.evidence.runtime) {
    const e = r.evidence.runtime;
    L.push("- runtime：自动化结论 " + e.automatedVerdict + "；FPS avg=" + (e.fps?.avgFps ?? "N/A") + " 1%Low=" + (e.fps?.onePercentLowFps ?? "N/A") + "；拼图 " + (e.contactSheet || "缺失") + "；视觉 " + (e.visualVerdict || "—") + "；手柄 " + (e.gamepadVerdict || "—"));
  }
  if (r.evidence.exeAudit) L.push("- exe-audit：结论 " + r.evidence.exeAudit.verdict + "，findings " + r.evidence.exeAudit.findings.length + " 条；静态包 " + (r.evidence.exeAudit.faviconStatic?.siteDir || "—"));
  if (r.evidence.codeAudit) {
    const c = r.evidence.codeAudit;
    L.push("- code-audit：结论 " + c.verdict + "，P0=" + c.counts?.P0 + " P1=" + c.counts?.P1 + " P2=" + c.counts?.P2 + "，扫描 " + c.scannedFileCount + " 个文件；报告 " + c.reportJson + "；日志 " + c.log);
    for (const f of c.findings) L.push("  - [" + f.severity + "][" + f.check + " → " + f.mappedM1Id + "] " + f.location + " " + f.message);
  } else if (r.inputs.root) L.push("- code-audit：" + (r.inputs.skipCodeAudit ? "已跳过（--skip-code-audit）" : "未产出结果（TOOL_ERROR）"));
  if (r.evidence.artifactsVisual) {
    const a = r.evidence.artifactsVisual;
    L.push("- 研发截图：视觉 " + a.verdict + "，" + a.frameCount + " 帧");
    for (const f of a.frames) L.push("  - " + f.file + "（" + f.role + "）" + f.verdict + (f.issues.length ? "：" + f.issues.join("；") : "") + (f.warnings.length ? "；警告：" + f.warnings.join("；") : ""));
  }
  L.push("");
  return L.join("\n");
}

try { process.exitCode = main(); }
catch (e) { console.error("[qa-all] 内部错误:", e && e.stack ? e.stack : e); process.exitCode = 1; }
