#!/usr/bin/env node
/**
 * 《西游之刃·火焰山标杆关》独立 Puppeteer 黑盒验收脚本
 * 对齐 /workspace/xiyou-qa-checklist.md（红线 #5 / #12 运行时自动化 + 关键帧拼图供人工视觉审查）
 *
 * 用法:
 *   node /workspace/xiyou-qa-runner.mjs --url <URL> [options]
 *   node /workspace/xiyou-qa-runner.mjs <URL> [options]
 *
 * 依赖: puppeteer-core（/workspace/node_modules）+ 系统 Chrome/Chromium
 * 拼图: 在 Puppeteer 离屏页面中用 HTML5 Canvas 合成，零原生图像库依赖
 *
 * 退出码: 0 = 运行完成（无论 PASS/REJECT，结论见报告）; 1 = 运行器自身失败; 2 = 参数错误
 *         加 --strict-exit 时，自动化结论为 REJECT 则退出码 3
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runGamepadRegression, analyzeScreenshots, renderVisualGamepadMarkdown } from "./xiyou-qa-visual-gamepad.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VERSION = "1.1.0";

// ---------------------------------------------------------------- CLI
const USAGE = [
  "《西游之刃》独立 Puppeteer 黑盒验收脚本 v" + VERSION,
  "",
  "用法:",
  "  node /workspace/xiyou-qa-runner.mjs --url <URL> [选项]",
  "  node /workspace/xiyou-qa-runner.mjs <URL> [选项]",
  "",
  "选项:",
  "  --url <url>             被测页面 URL（http/https/file），也可用位置参数",
  "  --out-dir <dir>         输出目录（默认 /workspace/qa-reports/<YYYYmmdd-HHMMSS>）",
  "  --fps-seconds <n>       帧率采样时长，1–60 秒（默认 12；满载压测建议 60）",
  "  --restarts <n>          “进入→重开”循环次数（默认 3）",
  "  --headless <true|false> 是否无头（默认 true，使用新版 headless）",
  "  --executable <path>     指定 Chrome/Chromium 可执行文件（默认自动探测）",
  "  --nav-timeout <ms>      页面加载超时（默认 60000）",
  "  --skip-gamepad          跳过虚拟手柄回归（默认启用）",
  "  --skip-visual           跳过 6 张关键帧的像素级视觉体检（默认启用）",
  "  --strict-exit           自动化结论 REJECT 时以退出码 3 结束",
  "  -h, --help              显示本帮助",
  "",
  "输出:",
  "  <out-dir>/01-title.png … 06-boss-stage.png   6 张 1920×1080 关键帧",
  "  <out-dir>/contact-sheet.png                  3×2 标注拼图",
  "  <out-dir>/qa-report.json / qa-report.md      结构化初报",
  "  <out-dir>/console-log.txt                    完整控制台/错误日志",
  "",
].join("\n");

function parseArgs(argv) {
  const opts = {
    url: null,
    outDir: null,
    fpsSeconds: 12,
    restarts: 3,
    headless: true,
    executable: null,
    navTimeout: 60000,
    strictExit: false,
    skipGamepad: false,
    skipVisual: false,
    help: false,
  };
  const errors = [];
  const num = (v, name, min, max, integer = false) => {
    const n = Number(v);
    if (v === "" || !Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
      errors.push(name + " 需要 " + min + "–" + max + " 之间的" + (integer ? "整" : "") + "数，收到: " + v);
      return null;
    }
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    let inline = null;
    if (a.startsWith("--") && a.includes("=")) {
      const k = a.indexOf("=");
      inline = a.slice(k + 1);
      a = a.slice(0, k);
    }
    const next = () => {
      if (inline !== null) return inline;
      if (i + 1 >= argv.length) {
        errors.push(a + " 缺少参数值");
        return null;
      }
      return argv[++i];
    };
    switch (a) {
      case "-h":
      case "--help":
        opts.help = true;
        break;
      case "--url":
        opts.url = next();
        break;
      case "--out-dir":
        opts.outDir = next();
        break;
      case "--fps-seconds": {
        const v = next();
        if (v !== null) opts.fpsSeconds = num(v, "--fps-seconds", 1, 60) ?? opts.fpsSeconds;
        break;
      }
      case "--restarts": {
        const v = next();
        if (v !== null) opts.restarts = num(v, "--restarts", 1, 20, true) ?? opts.restarts;
        break;
      }
      case "--headless": {
        if (inline === null && (i + 1 >= argv.length || argv[i + 1].startsWith("-"))) {
          opts.headless = true;
        } else {
          const v = String(next()).toLowerCase();
          if (["true", "1", "yes", "new"].includes(v)) opts.headless = true;
          else if (["false", "0", "no"].includes(v)) opts.headless = false;
          else errors.push("--headless 只接受 true|false，收到: " + v);
        }
        break;
      }
      case "--executable":
        opts.executable = next();
        break;
      case "--nav-timeout": {
        const v = next();
        if (v !== null) opts.navTimeout = num(v, "--nav-timeout", 1000, 600000) ?? opts.navTimeout;
        break;
      }
      case "--strict-exit":
        opts.strictExit = true;
        break;
      case "--skip-gamepad":
        opts.skipGamepad = true;
        break;
      case "--skip-visual":
        opts.skipVisual = true;
        break;
      default:
        if (a.startsWith("-")) errors.push("未知参数: " + a);
        else if (!opts.url) opts.url = a;
        else errors.push("多余的位置参数: " + a);
    }
  }
  return { opts, errors };
}

function timestampSlug(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

function localTimeString(d = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZoneName: "shortOffset" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  const tz = (parts.timeZoneName || "PT").replace("GMT", "UTC");
  return parts.year + "-" + parts.month + "-" + parts.day + " " + parts.hour + ":" + parts.minute + ":" + parts.second + " (" + tz + ", PT)";
}

function localTimeStringUnused(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const oh = p(Math.floor(Math.abs(off) / 60));
  const om = p(Math.abs(off) % 60);
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds()) + " (UTC" + sign + oh + ":" + om + ")";
}

// ---------------------------------------------------------------- deps / browser
async function loadPuppeteer() {
  const candidates = ["puppeteer-core", "puppeteer"];
  const bases = [path.join(__dirname, "package.json"), path.join(__dirname, "qa-tools", "package.json"), path.join(__dirname, "package.json")];
  const tried = [];
  for (const base of bases) {
    const req = createRequire(base);
    for (const name of candidates) {
      try {
        const resolved = req.resolve(name);
        const mod = await import(new URL("file://" + resolved).href);
        const pptr = mod.default ?? mod;
        if (pptr && typeof pptr.launch === "function") return { puppeteer: pptr, resolved, name };
      } catch (e) {
        tried.push(name + " from " + base + ": " + (e.code || e.message));
      }
    }
  }
  throw new Error("找不到 puppeteer-core / puppeteer。请在 /workspace 执行 npm install puppeteer-core。\n" + tried.join("\n"));
}

function detectExecutable(override) {
  const list = [];
  if (override) return fs.existsSync(override) ? override : null;
  if (process.env.PUPPETEER_EXECUTABLE_PATH) list.push(process.env.PUPPETEER_EXECUTABLE_PATH);
  if (process.env.CHROME_PATH) list.push(process.env.CHROME_PATH);
  list.push(
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/snap/bin/chromium",
    "/opt/google/chrome/chrome",
    "/usr/bin/microsoft-edge",
  );
  const cache = path.join(process.env.HOME || "/root", ".cache", "puppeteer");
  try {
    for (const kind of fs.readdirSync(cache)) {
      const dir = path.join(cache, kind);
      for (const v of fs.readdirSync(dir)) {
        for (const rel of ["chrome-linux64/chrome", "chrome-linux/chrome", "chrome-headless-shell-linux64/chrome-headless-shell"]) {
          list.push(path.join(dir, v, rel));
        }
      }
    }
  } catch {}
  for (const p of list) {
    try {
      fs.accessSync(p, fs.constants.X_OK);
      return p;
    } catch {}
  }
  return null;
}

// ---------------------------------------------------------------- utils
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (n, d = 2) => (n === null || n === undefined || !Number.isFinite(n) ? null : Math.round(n * 10 ** d) / 10 ** d);
const mb = (bytes) => (bytes === null || bytes === undefined ? null : round(bytes / 1048576, 2));
const log = (...a) => console.log("[qa-runner]", ...a);

async function withTimeout(promise, ms, label) {
  let t;
  try {
    return await Promise.race([
      promise,
      new Promise((_, rej) => {
        t = setTimeout(() => rej(new Error(label + " 超时 " + ms + "ms")), ms);
      }),
    ]);
  } finally {
    clearTimeout(t);
  }
}

// ---------------------------------------------------------------- injected page script
const INIT_SCRIPT = () => {
  if (window.__QA_RUNNER_INSTALLED__) return;
  window.__QA_RUNNER_INSTALLED__ = true;
  const S = { frames: [], recording: false, last: null, inputs: [], longTasks: [], contextLost: 0, longTasksStart: 0, inputsStart: 0 };
  window.__QA_RUNNER__ = S;
  const loop = (t) => {
    if (S.recording) {
      if (S.last !== null) S.frames.push(t - S.last);
      S.last = t;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) S.longTasks.push({ start: e.startTime, duration: e.duration });
    }).observe({ type: "longtask", buffered: true });
  } catch {}
  const mark = (type) => (ev) => {
    if (!ev.isTrusted) return;
    const t0 = performance.now();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        S.inputs.push({ type, latencyMs: performance.now() - t0 });
      });
    });
  };
  window.addEventListener("keydown", mark("keydown"), true);
  window.addEventListener("mousedown", mark("mousedown"), true);
  window.addEventListener("webglcontextlost", () => S.contextLost++, true);

  window.__QA_RUNNER_START__ = () => {
    S.frames = [];
    S.last = null;
    S.recording = true;
    S.longTasksStart = S.longTasks.length;
    S.inputsStart = S.inputs.length;
  };
  window.__QA_RUNNER_STOP__ = () => {
    S.recording = false;
    const canvases = [...document.querySelectorAll("canvas")].map((c) => {
      const r = c.getBoundingClientRect();
      return { width: c.width, height: c.height, cssWidth: Math.round(r.width), cssHeight: Math.round(r.height), id: c.id || null };
    });
    let gl = null;
    // 优先读取游戏 canvas 已创建的上下文（同类型 getContext 会返回已有上下文）
    const tryCtx = (c) => {
      for (const type of ["webgl2", "webgl", "experimental-webgl"]) {
        try {
          const ctx = c.getContext(type);
          if (ctx && typeof ctx.getParameter === "function") return ctx;
        } catch {}
      }
      return null;
    };
    try {
      let ctx = null;
      for (const c of document.querySelectorAll("canvas")) {
        ctx = tryCtx(c);
        if (ctx) break;
      }
      if (!ctx) ctx = tryCtx(document.createElement("canvas"));
      if (ctx) {
        const ext = ctx.getExtension("WEBGL_debug_renderer_info");
        gl = {
          version: ctx.getParameter(ctx.VERSION),
          vendor: ext ? ctx.getParameter(ext.UNMASKED_VENDOR_WEBGL) : ctx.getParameter(ctx.VENDOR),
          renderer: ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER),
          webgl2: typeof WebGL2RenderingContext !== "undefined" && ctx instanceof WebGL2RenderingContext,
        };
      } else {
        gl = { error: "no webgl context" };
      }
    } catch (e) {
      gl = { error: String(e) };
    }
    return {
      frames: S.frames.slice(),
      canvases,
      gl,
      longTasks: S.longTasks.slice(S.longTasksStart || 0),
      inputs: S.inputs.slice(S.inputsStart || 0),
      contextLost: S.contextLost,
      dpr: window.devicePixelRatio,
      inner: { w: window.innerWidth, h: window.innerHeight },
    };
  };
};

// ---------------------------------------------------------------- error capture
const WEBGL_RE = /webgl|THREE\.WebGL|GL_INVALID|INVALID_(?:OPERATION|ENUM|VALUE|FRAMEBUFFER)|shader|program (?:not linked|link)|framebuffer|CONTEXT_LOST|gpu stall/i;

function newStore() {
  return { uncaughtErrors: [], consoleErrors: [], consoleWarnings: [], webglWarnings: [], httpErrors: [], consoleOther: [] };
}

function attachCapture(page, store, phaseRef) {
  const push = (arr, item) => {
    if (arr.length < 2000) arr.push({ t: localTimeString(), phase: phaseRef.value, ...item });
  };
  page.on("console", async (msg) => {
    const type = msg.type();
    let text = msg.text();
    try {
      if (text.includes("JSHandle@") || text === "") {
        const args = msg.args();
        const parts = await Promise.all(args.map((a) => a.jsonValue().then((v) => (typeof v === "string" ? v : JSON.stringify(v))).catch(() => "")));
        if (parts.join(" ").trim()) text = parts.join(" ");
      }
    } catch {}
    const loc = msg.location() || {};
    const where = loc.url ? loc.url + ":" + (loc.lineNumber ?? "") : "";
    const isWebgl = WEBGL_RE.test(text);
    if (type === "error") {
      push(store.consoleErrors, { type, text, where });
      if (isWebgl) push(store.webglWarnings, { type, text, where });
    } else if (type === "warn" || type === "warning") {
      push(store.consoleWarnings, { type, text, where });
      if (isWebgl) push(store.webglWarnings, { type, text, where });
    } else {
      push(store.consoleOther, { type, text, where });
      if (isWebgl && /warn|error|invalid|fail/i.test(text)) push(store.webglWarnings, { type, text, where });
    }
  });
  page.on("pageerror", (err) => {
    push(store.uncaughtErrors, { message: err?.message || String(err), stack: err?.stack || null });
  });
  page.on("requestfailed", (req) => {
    const error = req.failure()?.errorText || "unknown";
    if (error === "net::ERR_ABORTED") {
      push(store.consoleOther, { type: "requestaborted", text: req.url() });
      return;
    }
    push(store.httpErrors, { kind: "requestfailed", url: req.url(), method: req.method(), error, resourceType: req.resourceType() });
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      push(store.httpErrors, { kind: "http", status: res.status(), url: res.url(), resourceType: res.request().resourceType() });
    }
  });
  page.on("error", (err) => {
    push(store.uncaughtErrors, { message: "PAGE CRASH: " + (err?.message || String(err)), stack: err?.stack || null });
  });
}

// ---------------------------------------------------------------- navigation helpers
const TEXT = {
  start: [/开始游戏/, /开始/, /进入游戏/, /点击开始/, /按任意键/, /\bstart\b/i, /\bplay\b/i, /\benter\b/i, /press/i, /出击/],
  confirm: [/出战/, /确认出战/, /确认/, /确定/, /开始战斗/, /进入战斗/, /\bconfirm\b/i, /\bdeploy\b/i, /\bfight\b/i],
  character: [/孙悟空/, /悟空/, /猪八戒/, /八戒/, /沙僧/, /沙和尚/, /白龙马/, /wukong/i, /bajie/i],
  select: [/出战/, /确认出战/, /确认/, /确定/, /开始战斗/, /\bconfirm\b/i, /孙悟空/, /悟空/, /猪八戒/, /八戒/, /沙僧/, /沙和尚/, /白龙马/, /wukong/i],
  restart: [/重新开始/, /重开/, /再来一局/, /再战/, /重新挑战/, /\brestart\b/i, /\bretry\b/i, /\bagain\b/i],
};

const SELECTORS = {
  start: ["#start", "#start-btn", "#startBtn", "#btn-start", "[data-action='start']", "[data-qa='start']", ".start-btn", ".btn-start", "button.start"],
  confirm: ["#confirm", "#btn-confirm", "[data-action='confirm']", "[data-action='deploy']", ".confirm-btn", ".btn-confirm"],
  character: ["[data-action='select']", "[data-character]", ".character-card", ".char-card", ".character"],
  select: ["#confirm", "#btn-confirm", "[data-action='confirm']", "[data-character]", ".character-card", ".char-card", ".character"],
  restart: ["#restart", "#restart-btn", "#btn-restart", "[data-action='restart']", ".restart-btn", ".btn-restart", "button.restart"],
};

async function findClickable(page, kind) {
  const patterns = TEXT[kind].map((r) => r.source);
  const flags = TEXT[kind].map((r) => r.flags);
  const selectors = SELECTORS[kind];
  return page
    .evaluate(
      ({ patterns, flags, selectors, kind }) => {
        const visible = (el) => {
          const r = el.getBoundingClientRect();
          if (r.width < 4 || r.height < 4) return false;
          const cs = getComputedStyle(el);
          if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) return false;
          if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
          return true;
        };
        const pack = (el, how) => {
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2, text: (el.innerText || el.textContent || el.value || el.getAttribute("aria-label") || "").trim().slice(0, 40), how };
        };
        for (const sel of selectors) {
          let els = [];
          try {
            els = [...document.querySelectorAll(sel)];
          } catch {}
          const el = els.find(visible);
          if (el) return pack(el, "selector " + sel);
        }
        const res = patterns.map((p, i) => new RegExp(p, flags[i]));
        const els = [...document.querySelectorAll("button, a, [role=button], input[type=button], input[type=submit], [onclick], [class*=btn], [class*=button], [class*=card], [data-character], li, div, span, p, label")].filter((el) => {
          if (el.matches("button, a, [role=button], input, [onclick], [class*=btn], [class*=button], [class*=card], [data-character], li, label")) return true;
          return getComputedStyle(el).cursor === "pointer";
        });
        for (const re of res) {
          for (const el of els) {
            const t = (el.innerText || el.value || el.getAttribute("aria-label") || "").trim();
            if (!t || t.length > 24) continue;
            if (!re.test(t)) continue;
            if (!visible(el)) continue;
            if (el.querySelectorAll("button, a, [role=button]").length > 0) continue;
            // “开始”类匹配不得误点“重新开始/重开”按钮
            if (kind !== "restart" && /重新|重开|restart|retry|again|返回|退出/i.test(t)) continue;
            return pack(el, "text /" + re.source + "/");
          }
        }
        return null;
      },
      { patterns, flags, selectors, kind },
    )
    .catch(() => null);
}

async function callHook(page, names, ...args) {
  return page
    .evaluate(
      async ({ names, args }) => {
        const h = window.__XIYOU_QA__;
        if (!h || typeof h !== "object") return { present: false };
        const keys = Object.keys(h);
        for (const n of names) {
          if (typeof h[n] === "function") {
            try {
              const r = await h[n](...args);
              let result = null;
              try {
                result = r === undefined ? null : JSON.parse(JSON.stringify(r));
              } catch {
                result = String(r);
              }
              return { present: true, called: n, keys, result };
            } catch (e) {
              return { present: true, called: n, keys, error: String(e && e.message ? e.message : e) };
            }
          }
        }
        return { present: true, called: null, keys };
      },
      { names, args },
    )
    .catch((e) => ({ present: false, error: String(e.message || e) }));
}

async function readHookState(page) {
  return page
    .evaluate(() => {
      const h = window.__XIYOU_QA__;
      if (!h) return null;
      for (const n of ["getState", "snapshot", "status"]) {
        try {
          if (typeof h[n] === "function") return JSON.parse(JSON.stringify(h[n]()));
        } catch {}
      }
      try {
        if (h.state !== undefined) return JSON.parse(JSON.stringify(typeof h.state === "function" ? h.state() : h.state));
      } catch {}
      return { keys: Object.keys(h) };
    })
    .catch(() => null);
}

async function clickAt(page, pt) {
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await sleep(40);
  await page.mouse.up();
}

async function pressKey(page, key, holdMs = 50) {
  try {
    await page.keyboard.down(key);
    await sleep(holdMs);
    await page.keyboard.up(key);
  } catch {}
}

/** 尝试从当前界面推进到下一界面。返回采取的动作描述。 */
async function advance(page, kinds, keyFallback = ["Enter"]) {
  const actions = [];
  for (const kind of kinds) {
    const pt = await findClickable(page, kind);
    if (pt) {
      await clickAt(page, pt);
      actions.push('click ' + kind + ': "' + pt.text + '" (' + pt.how + ") @" + Math.round(pt.x) + "," + Math.round(pt.y));
      await sleep(700);
      return actions;
    }
  }
  for (const k of keyFallback) {
    await pressKey(page, k);
    actions.push("key " + k);
    await sleep(250);
  }
  await sleep(500);
  return actions;
}

async function focusGame(page) {
  // 点击画面左下角边缘以获取键盘焦点，尽量不触发中央按钮
  try {
    await page.mouse.click(8, 1072);
  } catch {}
}

// ---------------------------------------------------------------- gameplay input driver
async function driveGameplay(page, durationMs, { gentle = false } = {}) {
  const end = Date.now() + durationMs;
  const moves = ["KeyW", "KeyD", "KeyS", "KeyA", "KeyW", "KeyA", "KeyS", "KeyD"];
  let i = 0;
  const cx = 960;
  const cy = 540;
  try {
    await page.mouse.move(cx, cy);
  } catch {}
  while (Date.now() < end) {
    const key = moves[i % moves.length];
    try {
      await page.keyboard.down(key);
      const ang = (i / 6) * Math.PI * 2;
      await page.mouse.move(cx + Math.cos(ang) * 420, cy + Math.sin(ang) * 240, { steps: 6 });
      if (!gentle && i % 4 === 1) {
        // 长按蓄力 ≥1.2s
        await page.mouse.down({ button: "left" });
        const until = Math.min(end, Date.now() + 1250);
        while (Date.now() < until) await sleep(50);
        await page.mouse.up({ button: "left" });
      } else {
        for (let k = 0; k < 3 && Date.now() < end; k++) {
          await page.mouse.down({ button: "left" });
          await sleep(60);
          await page.mouse.up({ button: "left" });
          await sleep(70);
        }
      }
      if (i % 3 === 2) {
        await page.mouse.down({ button: "right" });
        await sleep(50);
        await page.mouse.up({ button: "right" });
      }
      if (i % 3 === 0) await pressKey(page, "ShiftLeft", 60);
      if (!gentle && i % 5 === 4) await pressKey(page, i % 2 ? "KeyQ" : "KeyE", 60);
      const until = Math.min(end, Date.now() + 180);
      while (Date.now() < until) await sleep(30);
      await page.keyboard.up(key);
    } catch {
      await sleep(200);
    }
    i++;
  }
  for (const k of moves) {
    try {
      await page.keyboard.up(k);
    } catch {}
  }
  try {
    await page.mouse.up({ button: "left" });
  } catch {}
  try {
    await page.mouse.up({ button: "right" });
  } catch {}
  return i;
}

// ---------------------------------------------------------------- FPS stats
function percentile(sortedAsc, p) {
  if (!sortedAsc.length) return null;
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1));
  return sortedAsc[idx];
}

function computeFpsStats(rawFrames) {
  const frames = rawFrames.filter((d) => Number.isFinite(d) && d > 0);
  const n = frames.length;
  if (!n) return { totalFrames: 0 };
  const sum = frames.reduce((a, b) => a + b, 0);
  const asc = [...frames].sort((a, b) => a - b);
  const desc = [...asc].reverse();
  const k = Math.max(1, Math.ceil(n * 0.01));
  const top = desc.slice(0, k);
  const topAvg = top.reduce((a, b) => a + b, 0) / top.length;
  const mean = sum / n;
  const variance = frames.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  return {
    totalFrames: n,
    sampledDurationSec: round(sum / 1000, 3),
    avgFrameMs: round(mean, 3),
    avgFps: round(1000 / mean, 2),
    medianFrameMs: round(percentile(asc, 50), 3),
    onePercentLowFps: round(1000 / topAvg, 2),
    onePercentLowSampleCount: k,
    onePercentLowAvgFrameMs: round(topAvg, 3),
    p95FrameMs: round(percentile(asc, 95), 3),
    p99FrameMs: round(percentile(asc, 99), 3),
    maxFrameMs: round(desc[0], 3),
    minFrameMs: round(asc[0], 3),
    frameMsStdDev: round(Math.sqrt(variance), 3),
    stutterSpikesOver50ms: frames.filter((d) => d > 50).length,
    framesOver33ms: frames.filter((d) => d > 33.34).length,
    framesOver16_7ms: frames.filter((d) => d > 16.9).length,
  };
}

function isSoftwareRenderer(gl) {
  const r = (gl?.renderer || "") + " " + (gl?.vendor || "");
  return /swiftshader|llvmpipe|softpipe|software|swangle|microsoft basic render/i.test(r);
}

// ---------------------------------------------------------------- screenshots
async function shoot(page, outDir, name, label, meta) {
  const file = path.join(outDir, name);
  let error = null;
  try {
    await page.screenshot({ path: file, type: "png", clip: { x: 0, y: 0, width: 1920, height: 1080 } });
  } catch (e) {
    try {
      await page.screenshot({ path: file, type: "png" });
    } catch (e2) {
      error = String(e2.message || e2);
    }
  }
  let dims = null;
  let bytes = 0;
  if (fs.existsSync(file)) {
    const buf = fs.readFileSync(file);
    bytes = buf.length;
    if (buf.length > 24 && buf.toString("ascii", 1, 4) === "PNG") dims = { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  const state = await readHookState(page);
  const entry = { file: name, path: file, label, capturedAt: localTimeString(), url: page.url(), hookState: state, dimensions: dims, bytes, error, ...meta };
  log("截图 " + name + " " + (dims ? dims.width + "x" + dims.height : "FAILED") + " " + bytes + "B");
  return entry;
}

async function buildContactSheet(browser, outDir, shots, summary) {
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
    const images = shots.map((s) => ({
      label: s.label,
      file: s.file,
      data: fs.existsSync(s.path) ? "data:image/png;base64," + fs.readFileSync(s.path).toString("base64") : null,
      note: s.reached === false ? "FALLBACK 未确认到达" : "",
    }));
    await page.setContent("<!doctype html><html><body style='margin:0;background:#0b0a0c'></body></html>");
    const result = await page.evaluate(
      async ({ images, summary }) => {
        const load = (src) =>
          new Promise((res) => {
            if (!src) return res(null);
            const im = new Image();
            im.onload = () => res(im);
            im.onerror = () => res(null);
            im.src = src;
          });
        const cols = 3;
        const rows = 2;
        const TW = 960;
        const TH = 540;
        const PAD = 28;
        const LABEL_H = 54;
        const HEADER = 170;
        const FOOTER = 56;
        const W = PAD + cols * (TW + PAD);
        const H = HEADER + rows * (TH + LABEL_H + PAD) + FOOTER;
        const c = document.createElement("canvas");
        c.width = W;
        c.height = H;
        const g = c.getContext("2d");
        const font = '"Noto Sans CJK SC", "Noto Serif CJK SC", sans-serif';
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#141013");
        bg.addColorStop(1, "#0a0809");
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        const hg = g.createLinearGradient(0, 0, W, HEADER);
        hg.addColorStop(0, "#0d0b0d");
        hg.addColorStop(0.5, "#1c1517");
        hg.addColorStop(1, "#0d0b0d");
        g.fillStyle = hg;
        g.fillRect(0, 0, W, HEADER);
        g.fillStyle = "#c89b3c";
        g.fillRect(0, HEADER - 4, W, 4);
        g.fillStyle = "#ffb703";
        g.fillRect(0, 0, W, 3);
        g.textBaseline = "middle";
        g.fillStyle = "#f2d38a";
        g.font = "bold 52px " + font;
        g.fillText("《西游之刃》独立质检 · 关键帧拼图 Contact Sheet", PAD, 58);
        g.fillStyle = "#cfc3a6";
        g.font = "26px " + font;
        const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
        g.fillText("URL: " + clip(summary.url, 90), PAD, 112);
        g.fillText("时间: " + summary.time + "    渲染器: " + clip(summary.renderer, 60), PAD, 146);

        const badge = summary.badge;
        g.font = "bold 28px " + font;
        const bw = Math.max(...badge.map((b) => g.measureText(b.text).width)) + 48;
        const bh = badge.length * 38 + 20;
        const bx = W - PAD - bw;
        const by = (HEADER - bh) / 2;
        g.fillStyle = "rgba(0,0,0,0.55)";
        g.fillRect(bx, by, bw, bh);
        g.strokeStyle = "#c89b3c";
        g.lineWidth = 2;
        g.strokeRect(bx, by, bw, bh);
        badge.forEach((b, i) => {
          g.fillStyle = b.color;
          g.fillText(b.text, bx + 24, by + 30 + i * 38);
        });

        const stats = [];
        for (let i = 0; i < cols * rows; i++) {
          const img = images[i];
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = PAD + col * (TW + PAD);
          const y = HEADER + PAD + row * (TH + LABEL_H + PAD);
          g.fillStyle = "#1b1517";
          g.fillRect(x, y, TW, LABEL_H);
          g.fillStyle = "#c89b3c";
          g.fillRect(x, y + LABEL_H - 2, TW, 2);
          g.fillStyle = "#f2d38a";
          g.font = "bold 28px " + font;
          g.fillText(img ? img.label : "", x + 16, y + LABEL_H / 2);
          if (img && img.note) {
            g.fillStyle = "#ff8c2b";
            g.font = "22px " + font;
            const nw = g.measureText(img.note).width;
            g.fillText(img.note, x + TW - nw - 16, y + LABEL_H / 2);
          }
          const iy = y + LABEL_H;
          const im = img ? await load(img.data) : null;
          if (im) {
            g.drawImage(im, x, iy, TW, TH);
            const s = document.createElement("canvas");
            s.width = 96;
            s.height = 54;
            const sg = s.getContext("2d");
            sg.drawImage(im, 0, 0, 96, 54);
            const d = sg.getImageData(0, 0, 96, 54).data;
            let sum = 0;
            let sum2 = 0;
            const n = d.length / 4;
            for (let p = 0; p < d.length; p += 4) {
              const l = 0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2];
              sum += l;
              sum2 += l * l;
            }
            const mean = sum / n;
            const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
            stats.push({ file: img.file, meanLuma: Math.round(mean * 10) / 10, lumaStdDev: Math.round(std * 10) / 10, nearBlank: std < 3 });
          } else {
            g.fillStyle = "#2a1a1a";
            g.fillRect(x, iy, TW, TH);
            g.fillStyle = "#ff6b6b";
            g.font = "32px " + font;
            g.fillText("截图缺失", x + TW / 2 - 64, iy + TH / 2);
            stats.push({ file: img ? img.file : null, missing: true });
          }
          g.strokeStyle = "#5a4520";
          g.lineWidth = 2;
          g.strokeRect(x, iy, TW, TH);
        }
        g.fillStyle = "#8f8368";
        g.font = "22px " + font;
        g.fillText("视觉红线 #1/#2/#3/#4/#9/#10 需质检官人工审阅本拼图与 1080p 原图；FALLBACK 表示该状态未能确认到达，仅为定时兜底截图。", PAD, H - FOOTER / 2);
        return { dataUrl: c.toDataURL("image/png"), width: W, height: H, stats };
      },
      { images, summary },
    );
    const out = path.join(outDir, "contact-sheet.png");
    fs.writeFileSync(out, Buffer.from(result.dataUrl.split(",")[1], "base64"));
    return { path: out, width: result.width, height: result.height, frameStats: result.stats };
  } finally {
    await page.close().catch(() => {});
  }
}

// ---------------------------------------------------------------- memory
async function collectMemory(page, cdp) {
  try {
    await cdp.send("HeapProfiler.enable");
  } catch {}
  for (let i = 0; i < 2; i++) {
    try {
      await cdp.send("HeapProfiler.collectGarbage");
    } catch {}
    await sleep(250);
  }
  let metrics = {};
  try {
    const m = await cdp.send("Performance.getMetrics");
    for (const { name, value } of m.metrics) metrics[name] = value;
  } catch (e) {
    metrics = { error: String(e.message || e) };
  }
  const pm = await page
    .evaluate(() => {
      const m = performance.memory;
      return m ? { usedJSHeapSize: m.usedJSHeapSize, totalJSHeapSize: m.totalJSHeapSize, jsHeapSizeLimit: m.jsHeapSizeLimit } : null;
    })
    .catch(() => null);
  const dom = await page
    .evaluate(() => ({
      domElements: document.getElementsByTagName("*").length,
      canvases: document.querySelectorAll("canvas").length,
      audioVideo: document.querySelectorAll("audio,video").length,
    }))
    .catch(() => null);
  const heapBytes = metrics.JSHeapUsedSize ?? pm?.usedJSHeapSize ?? null;
  return {
    at: localTimeString(),
    heapUsedBytes: heapBytes,
    heapUsedMB: mb(heapBytes),
    performanceMemoryUsedMB: pm ? mb(pm.usedJSHeapSize) : null,
    nodes: metrics.Nodes ?? null,
    jsEventListeners: metrics.JSEventListeners ?? null,
    documents: metrics.Documents ?? null,
    frames: metrics.Frames ?? null,
    domElements: dom?.domElements ?? null,
    canvases: dom?.canvases ?? null,
    mediaElements: dom?.audioVideo ?? null,
  };
}

async function triggerRestart(page, navTimeout) {
  const hook = await callHook(page, ["restart", "restartGame", "reset", "resetGame"]);
  if (hook.present && hook.called && !hook.error) {
    await sleep(800);
    return { method: "hook __XIYOU_QA__." + hook.called + "()" };
  }
  const pt = await findClickable(page, "restart");
  if (pt) {
    await clickAt(page, pt);
    await sleep(800);
    return { method: 'button "' + pt.text + '" (' + pt.how + ")" };
  }
  await page.reload({ waitUntil: "load", timeout: navTimeout });
  await sleep(800);
  return { method: "page.reload()" };
}

async function screenOf(page) {
  const st = await readHookState(page);
  if (st && typeof st === "object") {
    for (const k of ["screen", "scene", "phase", "state", "mode"]) {
      if (typeof st[k] === "string") return st[k].toLowerCase();
    }
  }
  return null;
}

const isPlayScreen = (scr) => !!scr && /play|game|combat|battle|boss|stage|level/.test(scr) && !/gameover|over/.test(scr);

/**
 * 从标题/选人推进到实战。顺序：调试钩子 → “出战/确认”按钮 → “开始”按钮 → 主角卡片 → Enter。
 * 若页面暴露状态钩子，则在确认进入实战后提前结束；最多 maxSteps 步。
 */
async function enterGameplay(page, trace, tag, maxSteps = 4) {
  const hook = await callHook(page, ["startGameplay", "startGame", "gotoGameplay", "play"]);
  if (hook.present && hook.called && !hook.error) {
    trace.push({ tag, action: "hook __XIYOU_QA__." + hook.called + "()" });
    await sleep(800);
    await focusGame(page);
    return;
  }
  for (let step = 1; step <= maxSteps; step++) {
    const scr = await screenOf(page);
    if (isPlayScreen(scr)) {
      trace.push({ tag, action: "state=" + scr + " 已在实战，停止推进" });
      break;
    }
    if (!scr) {
      // 无状态钩子时：出现“重新开始”按钮且开始/出战按钮均不可见，视为已在实战/结算，停止推进
      const rb = await findClickable(page, "restart");
      const sb = (await findClickable(page, "start")) || (await findClickable(page, "confirm"));
      if (rb && !sb) {
        trace.push({ tag, action: '检测到重开按钮 "' + rb.text + '" 且无开始/出战按钮，视为已在实战，停止推进' });
        break;
      }
    }
    let acted = null;
    for (const kind of ["confirm", "start", "character"]) {
      const pt = await findClickable(page, kind);
      if (pt) {
        await clickAt(page, pt);
        acted = 'click ' + kind + ': "' + pt.text + '" (' + pt.how + ") @" + Math.round(pt.x) + "," + Math.round(pt.y);
        break;
      }
    }
    if (!acted) {
      await pressKey(page, "Enter");
      acted = "key Enter";
    }
    trace.push({ tag, action: "step" + step + " " + acted + (scr ? " (state=" + scr + ")" : "") });
    await sleep(800);
    if (acted.startsWith("click character")) {
      // 选中主角后通常还需确认出战
      const cf = await findClickable(page, "confirm");
      if (cf) {
        await clickAt(page, cf);
        trace.push({ tag, action: 'step' + step + 'b click confirm: "' + cf.text + '" (' + cf.how + ")" });
        await sleep(800);
      }
    }
  }
  await focusGame(page);
}

// ---------------------------------------------------------------- main
async function main() {
  const { opts, errors } = parseArgs(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (!opts.url) errors.push("缺少被测 URL（--url <url> 或位置参数）");
  if (opts.url && !/^(https?|file):\/\//i.test(opts.url)) {
    if (fs.existsSync(opts.url)) opts.url = "file://" + path.resolve(opts.url);
    else errors.push("URL 必须以 http://、https:// 或 file:// 开头: " + opts.url);
  }
  if (errors.length) {
    console.error(errors.map((e) => "错误: " + e).join("\n") + "\n\n" + USAGE);
    return 2;
  }

  const startedAt = new Date();
  const outDir = path.resolve(opts.outDir || path.join("/workspace/qa-reports", timestampSlug(startedAt)));
  fs.mkdirSync(outDir, { recursive: true });

  const { puppeteer, resolved: pptrPath, name: pptrName } = await loadPuppeteer();
  const executable = detectExecutable(opts.executable);
  if (!executable) throw new Error("未找到 Chrome/Chromium 可执行文件" + (opts.executable ? "（--executable " + opts.executable + " 不存在）" : "") + "。请用 --executable <path> 指定。");

  const launchArgs = [
    "--use-gl=angle",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--enable-gpu-rasterization",
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--window-size=1920,1080",
    "--enable-precise-memory-info",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    "--autoplay-policy=no-user-gesture-required",
    "--mute-audio",
  ];
  log("启动浏览器: " + executable + " (headless=" + opts.headless + ")");
  const browser = await puppeteer.launch({
    executablePath: executable,
    headless: opts.headless ? true : false,
    args: launchArgs,
    defaultViewport: null,
  });
  const browserVersion = await browser.version().catch(() => "unknown");

  const store = newStore();
  const phaseRef = { value: "launch" };
  const shots = [];
  const navTrace = [];
  const runnerNotes = [];
  let page;
  let fps = null;
  let memory = null;
  let contact = null;
  let fatal = null;
  let hooksAvailable = null;

  try {
    page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    page.setDefaultTimeout(opts.navTimeout);
    page.setDefaultNavigationTimeout(opts.navTimeout);
    attachCapture(page, store, phaseRef);
    await page.evaluateOnNewDocument(INIT_SCRIPT);
    page.on("dialog", (d) => d.dismiss().catch(() => {}));

    // ---- 1. Title
    phaseRef.value = "title";
    log("打开 " + opts.url);
    const resp = await page.goto(opts.url, { waitUntil: "load", timeout: opts.navTimeout });
    if (resp && resp.status() >= 400) runnerNotes.push("主文档 HTTP 状态 " + resp.status());
    try {
      await page.waitForNetworkIdle({ idleTime: 800, timeout: 15000 });
    } catch {}
    await sleep(1500);
    hooksAvailable = await page.evaluate(() => (window.__XIYOU_QA__ ? Object.keys(window.__XIYOU_QA__) : null)).catch(() => null);
    shots.push(await shoot(page, outDir, "01-title.png", "01 标题页 / Initial Load", { reached: true, actions: [] }));

    // ---- 2. Character select
    phaseRef.value = "character-select";
    let selActions = [];
    const hSel = await callHook(page, ["gotoCharacterSelect", "showCharacterSelect", "characterSelect", "gotoSelect", "openSelect"]);
    if (hSel.present && hSel.called && !hSel.error) {
      selActions.push("hook __XIYOU_QA__." + hSel.called + "()");
      await sleep(900);
    } else {
      selActions = await advance(page, ["start"], ["Enter", "Space"]);
    }
    navTrace.push({ phase: "character-select", actions: selActions });
    await sleep(800);
    shots.push(await shoot(page, outDir, "02-character-select.png", "02 选人页 / Character Select", { reached: null, actions: selActions }));

    // ---- 3. Gameplay
    phaseRef.value = "gameplay";
    const gpTrace = [];
    await enterGameplay(page, gpTrace, "gameplay");
    const gpActions = gpTrace.map((x) => x.action);
    navTrace.push({ phase: "gameplay", actions: gpActions });
    await driveGameplay(page, 1500, { gentle: true });
    shots.push(await shoot(page, outDir, "03-gameplay.png", "03 实战巡航 / Active Combat", { reached: null, actions: gpActions }));

    // ---- FPS sampling under load
    phaseRef.value = "fps-sampling";
    log("帧率采样 " + opts.fpsSeconds + "s（同步模拟 WASD/鼠标扫动/左键连射/长按蓄力/右键近战/Shift/Q/E）");
    await page.evaluate(() => window.__QA_RUNNER_START__ && window.__QA_RUNNER_START__());
    const driverPromise = driveGameplay(page, opts.fpsSeconds * 1000);
    await sleep(opts.fpsSeconds * 1000);
    await withTimeout(driverPromise, 15000, "输入驱动收尾").catch((e) => runnerNotes.push(String(e.message)));
    const raw = await page.evaluate(() => (window.__QA_RUNNER_STOP__ ? window.__QA_RUNNER_STOP__() : null));
    if (!raw) throw new Error("帧率采样器未注入成功（页面可能禁用了脚本或发生了跨域隔离）");
    const stats = computeFpsStats(raw.frames);
    const software = isSoftwareRenderer(raw.gl);
    const inputLat = raw.inputs.map((x) => x.latencyMs).sort((a, b) => a - b);
    fps = {
      requestedSeconds: opts.fpsSeconds,
      viewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
      windowInner: raw.inner,
      devicePixelRatio: raw.dpr,
      ...stats,
      webgl: raw.gl,
      softwareRenderer: software,
      canvases: raw.canvases,
      mainCanvas: raw.canvases.slice().sort((a, b) => b.width * b.height - a.width * a.height)[0] || null,
      webglContextLostEvents: raw.contextLost,
      longTasksDuringSampling: raw.longTasks.length,
      longTasksOver50ms: raw.longTasks.filter((t) => t.duration > 50).length,
      maxLongTaskMs: raw.longTasks.length ? round(Math.max(...raw.longTasks.map((t) => t.duration)), 2) : 0,
      inputToNextFrameMs: inputLat.length
        ? {
            samples: inputLat.length,
            median: round(percentile(inputLat, 50), 2),
            p95: round(percentile(inputLat, 95), 2),
            max: round(inputLat[inputLat.length - 1], 2),
            note: "近似值：事件派发→随后第二个 rAF 回调，不含系统/显示延迟，不能等同红线 #6 的 <16ms 端到端延迟",
          }
        : null,
      frameDeltasMs: raw.frames.map((d) => round(d, 2)),
      thresholds: { avgFps: 60, onePercentLowFps: 45, stutterSpikesOver50ms: 0 },
    };
    const fullStress = opts.fpsSeconds >= 60;
    fps.checks = {
      avg: stats.totalFrames > 0 && stats.avgFps >= 60,
      low: stats.totalFrames > 0 && stats.onePercentLowFps >= 45,
      spikes: stats.totalFrames > 0 && stats.stutterSpikesOver50ms === 0,
    };
    fps.verdict = fps.checks.avg && fps.checks.low && fps.checks.spikes ? "PASS" : "REJECT";
    fps.stressStandardMet = fullStress;
    fps.caveat = software
      ? "检测到软件渲染器（" + raw.gl?.renderer + "）：本机无 GPU 硬件加速，帧率为软件光栅结果。" +
        (fps.verdict === "REJECT"
          ? "帧率不达标不能直接归咎于游戏，需在硬件 GPU 的 1080p 环境复测后才能作为红线 #5 的最终 P0 判定；但也不能据此判定通过。"
          : "软件渲染下仍达标，硬件 GPU 上预期更好。")
      : null;
    if (!fullStress) runnerNotes.push("帧率采样仅 " + opts.fpsSeconds + "s，未达到清单规定的 60s 满载压测口径；红线 #5 终判需 --fps-seconds 60 且处于 Boss 阶段二/三满载场景。");
    log("FPS avg=" + stats.avgFps + " 1%low=" + stats.onePercentLowFps + " spikes>50ms=" + stats.stutterSpikesOver50ms + " frames=" + stats.totalFrames + " renderer=" + raw.gl?.renderer);

    // ---- 4. Charge & melee
    phaseRef.value = "charge-melee";
    try {
      await page.mouse.move(960, 540);
      await page.mouse.down({ button: "left" });
      await sleep(1300);
    } catch {}
    shots.push(await shoot(page, outDir, "04-charge-melee.png", "04 蓄力与近战 / Charge (hold ≥1.2s) & Melee", { reached: null, actions: ["hold left mouse 1300ms", "then release + right click melee"] }));
    try {
      await page.mouse.up({ button: "left" });
      await page.mouse.down({ button: "right" });
      await sleep(50);
      await page.mouse.up({ button: "right" });
    } catch {}
    await sleep(200);

    // ---- 5. Bomb ult
    phaseRef.value = "bomb-ult";
    const hBomb = await callHook(page, ["triggerBomb", "useBomb", "bomb"]);
    await pressKey(page, "KeyQ", 60);
    await sleep(120);
    await pressKey(page, "KeyE", 60);
    await sleep(450);
    shots.push(await shoot(page, outDir, "05-bomb-ult.png", "05 保险大招 / Bomb Ult (Q/E)", { reached: null, actions: [hBomb.called ? "hook " + hBomb.called : null, "key Q", "key E"].filter(Boolean) }));
    await sleep(1200);

    // ---- 6. Boss stage
    phaseRef.value = "boss-stage";
    const bossActions = [];
    let bossReached = false;
    const hBoss = await callHook(page, ["gotoBoss", "jumpToBoss", "startBoss", "skipToBoss", "gotoBossPhase", "setBossPhase"], 1);
    if (hBoss.present && hBoss.called && !hBoss.error) {
      bossActions.push("hook __XIYOU_QA__." + hBoss.called + "(1)");
      bossReached = true;
      await sleep(2500);
      await driveGameplay(page, 2500, { gentle: true });
    } else {
      bossActions.push(hBoss.present ? "hook present but no boss jump function (keys: " + (hBoss.keys || []).join(",") + ")" : "no window.__XIYOU_QA__ hook");
      bossActions.push("fallback: 继续模拟战斗并定时截图（未确认已进入 Boss 战）");
      await driveGameplay(page, 6000);
    }
    shots.push(await shoot(page, outDir, "06-boss-stage.png", "06 Boss 战 / Late Combat", { reached: bossReached, actions: bossActions }));

    // ---- Memory & restart cycles
    phaseRef.value = "memory-restart";
    const cdp = await page.createCDPSession();
    try {
      await cdp.send("Performance.enable");
    } catch {}
    const cycles = [];
    const restartsTrace = [];
    const r0 = await triggerRestart(page, opts.navTimeout);
    restartsTrace.push({ cycle: "baseline-setup", method: r0.method });
    await enterGameplay(page, navTrace, "baseline");
    await driveGameplay(page, 3000, { gentle: true });
    const baseline = await collectMemory(page, cdp);
    baseline.label = "baseline";
    log("内存基线 heap=" + baseline.heapUsedMB + "MB listeners=" + baseline.jsEventListeners + " nodes=" + baseline.nodes);
    for (let i = 1; i <= opts.restarts; i++) {
      phaseRef.value = "restart-" + i;
      const r = await triggerRestart(page, opts.navTimeout);
      restartsTrace.push({ cycle: i, method: r.method });
      await enterGameplay(page, navTrace, "restart-" + i);
      await driveGameplay(page, 3000, { gentle: true });
      const m = await collectMemory(page, cdp);
      m.label = "restart-" + i;
      m.restartMethod = r.method;
      const base = baseline.heapUsedBytes;
      m.heapGrowthMB = base !== null && m.heapUsedBytes !== null ? round((m.heapUsedBytes - base) / 1048576, 2) : null;
      m.heapGrowthPct = base ? round(((m.heapUsedBytes - base) / base) * 100, 2) : null;
      m.listenerDrift = baseline.jsEventListeners !== null && m.jsEventListeners !== null ? m.jsEventListeners - baseline.jsEventListeners : null;
      m.nodeDrift = baseline.nodes !== null && m.nodes !== null ? m.nodes - baseline.nodes : null;
      m.domElementDrift = baseline.domElements !== null && m.domElements !== null ? m.domElements - baseline.domElements : null;
      cycles.push(m);
      log("重开 #" + i + " (" + r.method + ") heap=" + m.heapUsedMB + "MB (" + m.heapGrowthPct + "%) listeners=" + m.jsEventListeners + " nodes=" + m.nodes);
    }
    await cdp.detach().catch(() => {});
    const heapLeak = cycles.some((c) => c.heapGrowthPct !== null && c.heapGrowthPct > 30);
    const ls = cycles.map((c) => c.jsEventListeners);
    const listenersMonotonic = ls.length >= 3 && ls.every((v) => v !== null) && ls.every((v, i) => i === 0 || v > ls[i - 1]) && ls[ls.length - 1] > (baseline.jsEventListeners ?? Infinity);
    const ns = cycles.map((c) => c.nodes);
    const nodesMonotonic = ns.length >= 3 && ns.every((v) => v !== null) && ns.every((v, i) => i === 0 || v > ns[i - 1]) && ns[ns.length - 1] > (baseline.nodes ?? Infinity);
    const allReload = restartsTrace.every((x) => x.method === "page.reload()");
    memory = {
      restarts: opts.restarts,
      baselineSetup: r0.method,
      baseline,
      cycles,
      restartsTrace,
      heapLeakSuspected: heapLeak,
      listenersMonotonicGrowth: listenersMonotonic,
      nodesMonotonicGrowth: nodesMonotonic,
      allReloadsWerePageReload: allReload,
      verdict: heapLeak || listenersMonotonic ? "REJECT" : "PASS",
      note:
        "重开优先使用 window.__XIYOU_QA__ 重开钩子或页面“重开”按钮，否则使用 page.reload()。page.reload() 会重建 JS 上下文，对 SPA 内部泄漏不敏感" +
        (allReload ? "；本次全部使用 page.reload()" : "") +
        "。状态残留（旧弹幕、Boss 血条、BGM 叠加）需人工结合截图/听感复核。",
    };
    if (opts.restarts < 3) runnerNotes.push("--restarts=" + opts.restarts + " < 3，监听器单调增长判定需要 3 轮，未完全覆盖清单 D3-09。");
  } catch (e) {
    fatal = { message: String(e && e.message ? e.message : e), stack: e && e.stack ? e.stack : null };
    log("运行异常: " + fatal.message);
  }

  // ---- contact sheet
  try {
    if (shots.length) {
      const errTotal = store.uncaughtErrors.length + store.consoleErrors.length + store.webglWarnings.length + store.httpErrors.length;
      contact = await buildContactSheet(browser, outDir, shots, {
        url: opts.url,
        time: localTimeString(startedAt),
        renderer: fps?.webgl?.renderer ? String(fps.webgl.renderer) : "unknown",
        badge: [
          { text: "Avg FPS: " + (fps?.avgFps ?? "N/A") + "  |  1% Low: " + (fps?.onePercentLowFps ?? "N/A"), color: fps?.verdict === "PASS" ? "#7CFC98" : "#ff6b6b" },
          { text: ">50ms spikes: " + (fps?.stutterSpikesOver50ms ?? "N/A") + "  |  Frames: " + (fps?.totalFrames ?? "N/A"), color: "#f2d38a" },
          {
            text: "Errors: " + errTotal + " (uncaught " + store.uncaughtErrors.length + " / console " + store.consoleErrors.length + " / WebGL " + store.webglWarnings.length + " / HTTP " + store.httpErrors.length + ")",
            color: errTotal === 0 ? "#7CFC98" : "#ff6b6b",
          },
        ],
      });
      log("拼图 " + contact.path + " " + contact.width + "x" + contact.height);
    }
  } catch (e) {
    runnerNotes.push("拼图生成失败: " + String(e.message || e));
  }

  // ---- 像素级视觉体检（6 张关键帧）+ 虚拟手柄黑盒回归（默认启用）
  let visualAudit = null;
  let gamepadAudit = null;
  if (!opts.skipVisual) {
    phaseRef.value = "visual-audit";
    try {
      const files = shots.filter((s) => s.path && fs.existsSync(s.path)).map((s) => s.path);
      visualAudit = analyzeScreenshots(files);
      visualAudit.expectedFrames = 6;
      if (files.length < 6) {
        visualAudit.verdict = "REJECT";
        visualAudit.note = (visualAudit.note || "") + "；关键帧不足 6 张（实际 " + files.length + "）";
      }
      log("视觉像素体检 " + visualAudit.verdict + " REJECT=" + (visualAudit.rejectedFrames || []).join(",") + " WARN=" + (visualAudit.warnFrames || []).join(","));
    } catch (e) {
      visualAudit = { verdict: "REJECT", error: String(e && e.message ? e.message : e), frames: [], rejectedFrames: [], warnFrames: [], frameCount: 0 };
    }
  } else {
    visualAudit = { verdict: "SKIPPED", reason: "--skip-visual" };
  }
  if (!opts.skipGamepad) {
    phaseRef.value = "gamepad-regression";
    try {
      log("虚拟手柄回归（独立页面，注入标准 16 键 / 4 轴手柄）");
      gamepadAudit = await runGamepadRegression({ browser, url: opts.url, outDir, executablePath: executable, headless: opts.headless, navTimeout: opts.navTimeout });
      log("手柄结论 " + gamepadAudit.verdict + " " + JSON.stringify(gamepadAudit.summary));
    } catch (e) {
      gamepadAudit = { verdict: "REJECT", fatal: String(e && e.message ? e.message : e), actions: {}, summary: {}, failedChecks: ["runner"] };
    }
  } else {
    gamepadAudit = { verdict: "SKIPPED", reason: "--skip-gamepad" };
  }

  await browser.close().catch(() => {});

  // ---- verdicts
  const counts = {
    uncaughtErrors: store.uncaughtErrors.length,
    consoleErrors: store.consoleErrors.length,
    consoleWarnings: store.consoleWarnings.length,
    webglWarnings: store.webglWarnings.length,
    httpErrors: store.httpErrors.length,
  };
  const errorVerdict = counts.uncaughtErrors === 0 && counts.consoleErrors === 0 && counts.webglWarnings === 0 && counts.httpErrors === 0 ? "PASS" : "REJECT";
  const shotsOk = shots.length === 6 && shots.every((s) => s.dimensions && s.dimensions.width === 1920 && s.dimensions.height === 1080);
  const checks = [
    { id: "D3-08", redline: 12, name: "Console 零 Uncaught Error / console.error / WebGL Warning / 资源 404", severity: "P0", verdict: fatal ? "REJECT" : errorVerdict, detail: "uncaught=" + counts.uncaughtErrors + ", console.error=" + counts.consoleErrors + ", webgl=" + counts.webglWarnings + ", http>=400/failed=" + counts.httpErrors + ", console.warn(非WebGL)=" + counts.consoleWarnings },
    { id: "D3-01", redline: 5, name: "Avg FPS ≥ 60（1080p）", severity: "P0", verdict: fps && fps.checks.avg ? "PASS" : "REJECT", detail: fps ? "Avg FPS = " + fps.avgFps : "未采样" },
    { id: "D3-02", redline: 5, name: "1% Low FPS ≥ 45", severity: "P0", verdict: fps && fps.checks.low ? "PASS" : "REJECT", detail: fps ? "1% Low = " + fps.onePercentLowFps : "未采样" },
    { id: "D3-03", redline: 5, name: ">50ms 卡顿尖刺 = 0", severity: "P0", verdict: fps && fps.checks.spikes ? "PASS" : "REJECT", detail: fps ? ">50ms 帧数 = " + fps.stutterSpikesOver50ms + "，max frame = " + fps.maxFrameMs + "ms" : "未采样" },
    { id: "D3-09", redline: 12, name: opts.restarts + " 次重开无内存泄漏（Heap 增长 ≤30%，监听器非单调增长）", severity: "P0", verdict: memory ? memory.verdict : "REJECT", detail: memory ? "heapLeak=" + memory.heapLeakSuspected + ", listenersMonotonic=" + memory.listenersMonotonicGrowth + ", nodesMonotonic=" + memory.nodesMonotonicGrowth : "未执行" },
    { id: "ART-01", redline: "1/2/3/4/9/10", name: "6 张 1920×1080 关键帧 + 拼图已生成", severity: "P0", verdict: shotsOk && contact ? "PASS" : "REJECT", detail: shots.length + "/6 张；拼图 " + (contact ? "已生成" : "缺失") },
  ];
  if (visualAudit && visualAudit.verdict !== "SKIPPED") {
    checks.push({ id: "VIS-PIX", redline: "3/10", name: "关键帧像素体检（黑屏/曝光/中心 62%×68% 遮挡/弹幕对比）", severity: "P0/P1", verdict: visualAudit.verdict === "REJECT" ? "REJECT" : "PASS", detail: "视觉 " + visualAudit.verdict + "；REJECT 帧: " + ((visualAudit.rejectedFrames || []).join(", ") || "无") + "；WARN 帧: " + ((visualAudit.warnFrames || []).join(", ") || "无") + (visualAudit.error ? "；" + visualAudit.error : "") });
  }
  if (gamepadAudit && gamepadAudit.verdict !== "SKIPPED") {
    checks.push({ id: "D3-07", redline: 8, name: "虚拟手柄回归（连接/左摇杆/RT·X 开火蓄力/RB·Y 近战/LB·A 闪避/B·LT 保险/Start 暂停/提示切换）", severity: "P0", verdict: gamepadAudit.verdict === "PASS" ? "PASS" : "REJECT", detail: "手柄 " + gamepadAudit.verdict + (gamepadAudit.failedChecks && gamepadAudit.failedChecks.length ? "；未通过: " + gamepadAudit.failedChecks.join(", ") : "") + (gamepadAudit.fatal ? "；" + gamepadAudit.fatal : "") });
  }
  const autoReject = checks.some((c) => c.verdict === "REJECT");
  const automatedVerdict = autoReject ? "REJECT" : "PASS";
  const overallVerdict = autoReject
    ? "REJECT（自动化检查已发现不达标项；其余项目仍需人工审查）"
    : "PENDING_MANUAL_REVIEW（自动化检查通过，但视觉/机制/手柄/打包项需人工审查后才能给出最终 PASS）";

  const manualItems = [
    { redline: 1, item: "零白模/塑料感、PBR/Rim Light、动态飘带拖尾", evidence: "contact-sheet.png, 02/03 原图" },
    { redline: 2, item: "火焰山四层体积云与景深、色彩基调、三段地标", evidence: "03/06 原图" },
    { redline: 3, item: "弹幕高对比可读性、敌我弹道隔离", evidence: "03/04/05 原图" },
    { redline: 4, item: "四主角 8 维差异化（需逐一选角）", evidence: "02 原图 + 人工逐角试玩" },
    { redline: 6, item: "输入延迟 <16ms、受击闪白、35–50ms 顿帧", evidence: "人工试玩（脚本仅给出输入→下一帧近似值）" },
    { redline: 7, item: "0.38m 判定箱、擦弹、撞怪降级不死、P 升级", evidence: "人工试玩" },
    { redline: 8, item: "键鼠 + 手柄全流程（虚拟手柄回归覆盖战斗内主要动作；菜单/选人/结算的手柄操作与实体手柄手感仍需人工）", evidence: "gamepadAudit + 人工试玩" },
    { redline: 9, item: "牛魔王三阶段变形、部位破坏、≥0.7s 预警", evidence: "06 原图 + 人工试玩" },
    { redline: 10, item: "国风鎏金水墨 UI、HUD 不遮挡", evidence: "全部关键帧" },
    { redline: 11, item: "BGM/音效/音量控制（本次运行静音 --mute-audio）", evidence: "人工试玩" },
    { redline: 12, item: "Web 静态包构建与 Windows .exe 打包配置（需检查代码仓库）", evidence: "仓库审查" },
  ];

  const finishedAt = new Date();
  const report = {
    tool: "xiyou-qa-runner",
    version: VERSION,
    checklist: "/workspace/xiyou-qa-checklist.md",
    url: opts.url,
    startedAt: localTimeString(startedAt),
    finishedAt: localTimeString(finishedAt),
    durationSec: round((finishedAt - startedAt) / 1000, 1),
    outDir,
    options: opts,
    environment: { node: process.version, puppeteer: { package: pptrName, resolved: pptrPath }, browserExecutable: executable, browserVersion, headless: opts.headless, launchArgs, platform: process.platform },
    debugHooks: hooksAvailable,
    fatal,
    automatedVerdict,
    overallVerdict,
    checks,
    errors: { counts, ...store },
    fps,
    screenshots: shots,
    contactSheet: contact,
    memory,
    visualAudit,
    gamepadAudit,
    navigationTrace: navTrace,
    runnerNotes,
    manualReviewRequired: manualItems,
  };

  fs.writeFileSync(path.join(outDir, "qa-report.json"), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(outDir, "qa-report.md"), renderMarkdown(report));
  const logLines = [];
  for (const [k, arr] of Object.entries(store)) {
    for (const e of arr) logLines.push("[" + e.t + "] [" + e.phase + "] [" + k + "] " + (e.type || e.kind || "") + " " + (e.status || "") + " " + (e.text || e.message || "") + " " + (e.url || "") + " " + (e.where || "") + (e.stack ? "\n" + e.stack : ""));
  }
  fs.writeFileSync(path.join(outDir, "console-log.txt"), logLines.join("\n") + "\n");

  log("报告: " + path.join(outDir, "qa-report.md"));
  log("自动化结论: " + automatedVerdict + " | 总结论: " + overallVerdict);
  if (fatal) return 1;
  if (opts.strictExit && autoReject) return 3;
  return 0;
}

// ---------------------------------------------------------------- markdown
function renderMarkdown(r) {
  const L = [];
  const f = (v, suffix = "") => (v === null || v === undefined ? "N/A" : v + suffix);
  const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
  const bt = String.fromCharCode(96);
  const code = (s) => bt + s + bt;
  L.push("# 《西游之刃》独立质检自动化初报（Puppeteer 黑盒）");
  L.push("");
  L.push("- **自动化检查结论**：" + code(r.automatedVerdict));
  L.push("- **总结论**：" + code(r.overallVerdict));
  L.push("- **综合得分**：" + code("待人工评分 / 100") + "（D1: _/30 | D2: _/35 | D3: _/20 | D4: _/15）— 自动化脚本不代替人工评分");
  L.push("- **审查对象**：" + r.url);
  L.push("- **开始/结束**：" + r.startedAt + " → " + r.finishedAt + "（" + r.durationSec + "s）");
  L.push("- **输出目录**：" + code(r.outDir));
  L.push("- **环境**：Node " + r.environment.node + "，" + r.environment.browserVersion + "（" + code(r.environment.browserExecutable) + "），headless=" + r.environment.headless + "，" + r.environment.puppeteer.package);
  L.push("- **调试钩子 window.__XIYOU_QA__**：" + (r.debugHooks ? "已暴露（" + r.debugHooks.join(", ") + "）" : "未暴露（使用按钮/按键启发式）"));
  if (r.fatal) L.push("- **运行器异常**：" + code(esc(r.fatal.message)));
  L.push("");
  L.push("## 一、自动化检查结果");
  L.push("");
  L.push("| 编号 | 红线 | 检查项 | 级别 | 判定 | 实测 |");
  L.push("| --- | :---: | --- | :---: | :---: | --- |");
  for (const c of r.checks) L.push("| " + c.id + " | #" + c.redline + " | " + c.name + " | " + c.severity + " | " + c.verdict + " | " + esc(c.detail) + " |");
  L.push("");
  L.push("## 二、12 条硬性 3A 红线逐条判定表");
  L.push("");
  L.push("| 红线 | 项目 | 判定 | 实测依据/问题简述 |");
  L.push("| :---: | --- | :---: | --- |");
  const redlines = [
    [1, "零白模/塑料感"],
    [2, "四层体积云与景深"],
    [3, "弹幕高对比可读性"],
    [4, "四主角 8 维差异化"],
    [5, "60 FPS 硬性能底线"],
    [6, "街机级响应与打击感"],
    [7, "公平精准判定箱"],
    [8, "键鼠 + 手柄全流程无缝"],
    [9, "Boss 三阶段变形完整"],
    [10, "国风鎏金水墨 UI"],
    [11, "完整音画反馈"],
    [12, "零报错与双端打包就绪"],
  ];
  const chk = (id) => r.checks.find((c) => c.id === id)?.verdict;
  for (const [n, name] of redlines) {
    let verdict = "MANUAL（需人工审阅拼图/试玩）";
    let basis = "见 contact-sheet.png 与 1080p 原图";
    if (n === 5) {
      const vs = ["D3-01", "D3-02", "D3-03"].map(chk);
      verdict = vs.every((v) => v === "PASS") ? "PASS（自动化）" : "REJECT（自动化）";
      basis = r.fps
        ? "Avg " + f(r.fps.avgFps) + " / 1% Low " + f(r.fps.onePercentLowFps) + " / >50ms 尖刺 " + f(r.fps.stutterSpikesOver50ms) + "；采样 " + r.fps.requestedSeconds + "s" + (r.fps.stressStandardMet ? "" : "（<60s，非满载标准口径）") + (r.fps.softwareRenderer ? "；软件渲染器，见注意事项" : "")
        : "未采样";
    } else if (n === 12) {
      const e = chk("D3-08");
      const m = chk("D3-09");
      verdict = e === "PASS" && m === "PASS" ? "运行时 PASS（自动化）；打包项 MANUAL" : "REJECT（自动化运行时）";
      basis = r.checks[0].detail + "；重开检查 " + m + "；Web/exe 打包配置需审查仓库";
    } else if (n === 8) {
      if (r.gamepadAudit && r.gamepadAudit.verdict !== "SKIPPED") {
        verdict = r.gamepadAudit.verdict === "PASS" ? "战斗内手柄 PASS（自动化）；全流程 MANUAL" : "REJECT（虚拟手柄回归）";
        basis = "虚拟手柄 " + r.gamepadAudit.verdict + (r.gamepadAudit.failedChecks && r.gamepadAudit.failedChecks.length ? "，未通过: " + r.gamepadAudit.failedChecks.join(", ") : "") + "；标题/选人/结算手柄流程需人工";
      } else basis = "脚本已模拟键鼠输入；手柄回归已跳过，需人工专项测试";
    } else if (n === 3 || n === 10) {
      if (r.visualAudit && r.visualAudit.verdict === "REJECT") {
        verdict = "REJECT（像素体检发现异常）；其余 MANUAL";
        basis = "像素体检 REJECT 帧: " + ((r.visualAudit.rejectedFrames || []).join(", ") || "无") + "；风格与建模仍需人工审阅";
      }
    }
    L.push("| #" + n + " | " + name + " | " + verdict + " | " + esc(basis) + " |");
  }
  L.push("");
  L.push("## 三、1080p 帧率与帧时间（红线 #5）");
  L.push("");
  if (r.fps) {
    const p = r.fps;
    L.push("| 指标 | 实测 | 合格线 | 判定 |");
    L.push("| --- | --- | --- | :---: |");
    L.push("| Avg FPS | " + f(p.avgFps) + " | ≥ 60 | " + (p.checks.avg ? "PASS" : "REJECT") + " |");
    L.push("| 1% Low FPS | " + f(p.onePercentLowFps) + " | ≥ 45 | " + (p.checks.low ? "PASS" : "REJECT") + " |");
    L.push("| >50ms 尖刺帧数 | " + f(p.stutterSpikesOver50ms) + " | 0 | " + (p.checks.spikes ? "PASS" : "REJECT") + " |");
    L.push("| P95 / P99 帧时间 | " + f(p.p95FrameMs, "ms") + " / " + f(p.p99FrameMs, "ms") + " | — | — |");
    L.push("| 最大帧时间 | " + f(p.maxFrameMs, "ms") + " | ≤ 50ms | " + (p.maxFrameMs <= 50 ? "PASS" : "REJECT") + " |");
    L.push("| >33.3ms 帧数 | " + f(p.framesOver33ms) + " | — | — |");
    L.push("| 采样帧数 / 时长 | " + f(p.totalFrames) + " / " + f(p.sampledDurationSec, "s") + " | 请求 " + p.requestedSeconds + "s | — |");
    L.push("| Long Tasks >50ms | " + f(p.longTasksOver50ms) + "（最大 " + f(p.maxLongTaskMs, "ms") + "） | — | — |");
    L.push("| WebGL 渲染器 | " + esc(p.webgl?.renderer || "N/A") + " | 硬件 GPU | " + (p.softwareRenderer ? "软件渲染" : "硬件/未知") + " |");
    L.push("| WebGL 版本 | " + esc(p.webgl?.version || "N/A") + " | WebGL2 | " + (p.webgl?.webgl2 ? "PASS" : "检查") + " |");
    L.push("| 主 Canvas 尺寸 | " + (p.mainCanvas ? p.mainCanvas.width + "×" + p.mainCanvas.height + "（CSS " + p.mainCanvas.cssWidth + "×" + p.mainCanvas.cssHeight + "）" : "未发现 canvas") + " | — | — |");
    L.push("| 视口 / DPR | " + p.windowInner?.w + "×" + p.windowInner?.h + " / " + p.devicePixelRatio + " | 1920×1080 / 1 | " + (p.windowInner?.w === 1920 && p.windowInner?.h === 1080 ? "PASS" : "检查") + " |");
    if (p.inputToNextFrameMs) L.push("| 输入→下一帧（近似） | 中位 " + p.inputToNextFrameMs.median + "ms / P95 " + p.inputToNextFrameMs.p95 + "ms | 参考 | — |");
    L.push("");
    if (p.caveat) L.push("> ⚠️ " + p.caveat);
  } else {
    L.push("未完成帧率采样。");
  }
  L.push("");
  L.push("## 四、错误与警告（红线 #12）");
  L.push("");
  const c = r.errors.counts;
  L.push("| 类别 | 数量 |");
  L.push("| --- | ---: |");
  L.push("| Uncaught (pageerror / crash) | " + c.uncaughtErrors + " |");
  L.push("| console.error | " + c.consoleErrors + " |");
  L.push("| WebGL / shader 警告 | " + c.webglWarnings + " |");
  L.push("| HTTP ≥400 / 请求失败 | " + c.httpErrors + " |");
  L.push("| console.warn（非 WebGL） | " + c.consoleWarnings + " |");
  L.push("");
  const fence = bt + bt + bt;
  const excerpt = (title, arr, fmt) => {
    if (!arr.length) return;
    L.push("**" + title + "**（前 " + Math.min(arr.length, 15) + " / " + arr.length + " 条）");
    L.push("");
    L.push(fence);
    for (const e of arr.slice(0, 15)) L.push(fmt(e).slice(0, 500));
    L.push(fence);
    L.push("");
  };
  excerpt("Uncaught", r.errors.uncaughtErrors, (e) => "[" + e.phase + "] " + e.message);
  excerpt("console.error", r.errors.consoleErrors, (e) => "[" + e.phase + "] " + e.text + " " + (e.where || ""));
  excerpt("WebGL warnings", r.errors.webglWarnings, (e) => "[" + e.phase + "] (" + e.type + ") " + e.text);
  excerpt("HTTP errors", r.errors.httpErrors, (e) => "[" + e.phase + "] " + e.kind + " " + (e.status || e.error || "") + " " + e.url);
  excerpt("console.warn", r.errors.consoleWarnings, (e) => "[" + e.phase + "] " + e.text);
  L.push("完整日志：" + code("console-log.txt"));
  L.push("");
  L.push("## 五、重开内存与状态残留（D3-09）");
  L.push("");
  if (r.memory) {
    const m = r.memory;
    L.push("| 轮次 | 重开方式 | JS Heap (MB) | Heap 增长 | 增长 % | JSEventListeners | 监听器漂移 | Nodes | 节点漂移 | DOM 元素 | Documents |");
    L.push("| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
    L.push("| baseline | " + esc(m.baselineSetup) + " | " + f(m.baseline.heapUsedMB) + " | — | — | " + f(m.baseline.jsEventListeners) + " | — | " + f(m.baseline.nodes) + " | — | " + f(m.baseline.domElements) + " | " + f(m.baseline.documents) + " |");
    for (const x of m.cycles) L.push("| " + x.label + " | " + esc(x.restartMethod) + " | " + f(x.heapUsedMB) + " | " + f(x.heapGrowthMB, " MB") + " | " + f(x.heapGrowthPct, "%") + " | " + f(x.jsEventListeners) + " | " + f(x.listenerDrift) + " | " + f(x.nodes) + " | " + f(x.nodeDrift) + " | " + f(x.domElements) + " | " + f(x.documents) + " |");
    L.push("");
    L.push("- 判定：**" + m.verdict + "**（Heap 增长 >30%：" + (m.heapLeakSuspected ? "是" : "否") + "；监听器连续 " + m.cycles.length + " 轮单调增长：" + (m.listenersMonotonicGrowth ? "是" : "否") + "；节点单调增长：" + (m.nodesMonotonicGrowth ? "是" : "否") + "）");
    L.push("- 说明：" + m.note);
  } else {
    L.push("未执行。");
  }
  L.push("");
  L.push("## 六、关键帧与拼图");
  L.push("");
  if (r.contactSheet) L.push("拼图：" + code(r.contactSheet.path) + "（" + r.contactSheet.width + "×" + r.contactSheet.height + "）");
  L.push("");
  L.push("| 文件 | 标签 | 尺寸 | 到达方式 | 亮度均值/方差 |");
  L.push("| --- | --- | --- | --- | --- |");
  for (const s of r.screenshots) {
    const st = r.contactSheet?.frameStats?.find((x) => x.file === s.file);
    L.push("| " + s.file + " | " + s.label + " | " + (s.dimensions ? s.dimensions.width + "×" + s.dimensions.height : "缺失") + " | " + esc((s.actions || []).join("; ") || "初始加载") + (s.reached === false ? " ⚠️FALLBACK" : "") + " | " + (st ? f(st.meanLuma) + " / " + f(st.lumaStdDev) + (st.nearBlank ? " ⚠️疑似空白/纯色" : "") : "—") + " |");
  }
  L.push("");
  L.push("## 六-B、像素级视觉体检与虚拟手柄回归");
  L.push("");
  if ((!r.visualAudit || r.visualAudit.verdict === "SKIPPED") && (!r.gamepadAudit || r.gamepadAudit.verdict === "SKIPPED")) {
    L.push("两项均已跳过（--skip-visual / --skip-gamepad）。");
    L.push("");
  } else {
    const sub = renderVisualGamepadMarkdown({ verdict: "见下文", url: r.url, visualAudit: r.visualAudit && r.visualAudit.verdict !== "SKIPPED" ? r.visualAudit : null, gamepadAudit: r.gamepadAudit && r.gamepadAudit.verdict !== "SKIPPED" ? r.gamepadAudit : null });
    L.push(sub.split("\n").filter((line) => !line.startsWith("# ") && !line.startsWith("- 生成时间") && !line.startsWith("- 总结论") && !line.startsWith("- 被测 URL")).join("\n"));
    if (r.visualAudit && r.visualAudit.verdict === "SKIPPED") L.push("像素体检已跳过（--skip-visual）。");
    if (r.gamepadAudit && r.gamepadAudit.verdict === "SKIPPED") L.push("虚拟手柄回归已跳过（--skip-gamepad）。");
    L.push("");
  }
  L.push("## 七、必须人工审查的项目");
  L.push("");
  L.push("| 红线 | 项目 | 依据 |");
  L.push("| :---: | --- | --- |");
  for (const m of r.manualReviewRequired) L.push("| #" + m.redline + " | " + m.item + " | " + m.evidence + " |");
  L.push("");
  L.push("## 八、自动化发现的返工项（初稿，待人工合并）");
  L.push("");
  const fails = r.checks.filter((x) => x.verdict === "REJECT");
  if (!fails.length) L.push("自动化检查未发现不达标项。");
  fails.forEach((x, i) => {
    let extra = "";
    if (["D3-01", "D3-02", "D3-03"].includes(x.id) && r.fps?.softwareRenderer) extra = "（软件渲染环境，需硬件 GPU 复测确认）";
    L.push(i + 1 + ". **[" + x.severity + "][" + x.id + "][红线 #" + x.redline + "]** " + x.name + " 不达标 → " + x.detail + extra);
  });
  if (r.runnerNotes.length) {
    L.push("");
    L.push("## 九、运行备注");
    L.push("");
    for (const n of r.runnerNotes) L.push("- " + n);
  }
  L.push("");
  return L.join("\n");
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((e) => {
    console.error("[qa-runner] 失败:", e && e.stack ? e.stack : e);
    process.exitCode = 1;
  });
