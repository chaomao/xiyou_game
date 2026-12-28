#!/usr/bin/env node
/**
 * 《西游之刃》虚拟手柄黑盒回归 + 截图像素级视觉体检模块
 *
 * 既可作为 ES 模块被 /workspace/xiyou-qa-runner.mjs 导入：
 *   import { runGamepadRegression, analyzeScreenshots, analyzePngBuffer, decodePng, GAMEPAD_INIT_SCRIPT } from "./xiyou-qa-visual-gamepad.mjs";
 * 也可独立运行：
 *   node /workspace/xiyou-qa-visual-gamepad.mjs --url <URL> [--images-dir <dir>] [--out-dir <dir>] [--strict-exit]
 *   node /workspace/xiyou-qa-visual-gamepad.mjs --images-dir <dir> [--out-dir <dir>]      # 仅离线像素体检，不启动 Chrome
 *
 * 手柄映射依据 /workspace/xiyou-blade-bible.md 第 11–18 行：
 *   左摇杆=移动，右摇杆=瞄准/视角，RT/X=普攻&蓄力（≥0.45s Lv1，≥1.1s Lv2），
 *   RB/Y=近战，LB/A=闪避，B/LT=保险大招。圣经未规定手柄暂停键；本模块按任务约定使用 Start(button 9)，并在报告中标注。
 *
 * 零第三方依赖：PNG 解码仅使用 node:zlib。浏览器自动化仅在需要 --url 时动态加载 puppeteer-core。
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const VG_VERSION = "1.0.0";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (n, d = 2) => (n === null || n === undefined || !Number.isFinite(n) ? null : Math.round(n * 10 ** d) / 10 ** d);

function localTimeString(d = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZoneName: "shortOffset" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  const tz = (parts.timeZoneName || "PT").replace("GMT", "UTC");
  return parts.year + "-" + parts.month + "-" + parts.day + " " + parts.hour + ":" + parts.minute + ":" + parts.second + " (" + tz + ", PT)";
}

// =====================================================================
// PNG decoder (8-bit grayscale / RGB / palette / gray+alpha / RGBA, filters 0–4, Adam7)
// =====================================================================
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilter(raw, width, height, bpp, offset) {
  const stride = width * bpp;
  const out = Buffer.alloc(stride * height);
  let src = offset;
  for (let y = 0; y < height; y++) {
    if (src >= raw.length) throw new Error("PNG 数据不足：第 " + y + " 行缺失");
    const ft = raw[src++];
    const row = y * stride;
    const prev = row - stride;
    for (let x = 0; x < stride; x++) {
      const f = raw[src + x];
      const a = x >= bpp ? out[row + x - bpp] : 0;
      const b = y > 0 ? out[prev + x] : 0;
      const c = y > 0 && x >= bpp ? out[prev + x - bpp] : 0;
      let v;
      switch (ft) {
        case 0: v = f; break;
        case 1: v = f + a; break;
        case 2: v = f + b; break;
        case 3: v = f + ((a + b) >> 1); break;
        case 4: v = f + paeth(a, b, c); break;
        default: throw new Error("未知 PNG 过滤器类型 " + ft + "（行 " + y + "）");
      }
      out[row + x] = v & 0xff;
    }
    src += stride;
  }
  return { pixels: out, next: src };
}

/**
 * 解码 PNG 为 RGBA。返回 { width, height, data: Buffer(width*height*4), bitDepth, colorType, interlace }
 */
export function decodePng(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIG)) throw new Error("不是 PNG 文件（签名不匹配）");
  let off = 8;
  let ihdr = null;
  let plte = null;
  let trns = null;
  const idats = [];
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("latin1", off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      ihdr = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), bitDepth: data[8], colorType: data[9], compression: data[10], filter: data[11], interlace: data[12] };
    } else if (type === "PLTE") plte = Buffer.from(data);
    else if (type === "tRNS") trns = Buffer.from(data);
    else if (type === "IDAT") idats.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  if (!ihdr) throw new Error("PNG 缺少 IHDR");
  if (!idats.length) throw new Error("PNG 缺少 IDAT");
  const { width, height, bitDepth, colorType, interlace } = ihdr;
  if (width <= 0 || height <= 0 || width > 16384 || height > 16384) throw new Error("PNG 尺寸异常 " + width + "x" + height);
  if (bitDepth !== 8) throw new Error("仅支持 8-bit PNG，收到 bitDepth=" + bitDepth);
  const channelsByType = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const ch = channelsByType[colorType];
  if (!ch) throw new Error("不支持的 PNG 颜色类型 " + colorType);
  if (colorType === 3 && !plte) throw new Error("调色板 PNG 缺少 PLTE");
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const out = Buffer.alloc(width * height * 4);

  const putPixel = (sx, sy, srcBuf, si) => {
    const di = (sy * width + sx) * 4;
    switch (colorType) {
      case 0: {
        const g = srcBuf[si];
        out[di] = g; out[di + 1] = g; out[di + 2] = g;
        out[di + 3] = trns && trns.length >= 2 && g === trns.readUInt16BE(0) ? 0 : 255;
        break;
      }
      case 2: {
        out[di] = srcBuf[si]; out[di + 1] = srcBuf[si + 1]; out[di + 2] = srcBuf[si + 2];
        out[di + 3] = trns && trns.length >= 6 && srcBuf[si] === trns.readUInt16BE(0) && srcBuf[si + 1] === trns.readUInt16BE(2) && srcBuf[si + 2] === trns.readUInt16BE(4) ? 0 : 255;
        break;
      }
      case 3: {
        const idx = srcBuf[si];
        out[di] = plte[idx * 3] ?? 0; out[di + 1] = plte[idx * 3 + 1] ?? 0; out[di + 2] = plte[idx * 3 + 2] ?? 0;
        out[di + 3] = trns && idx < trns.length ? trns[idx] : 255;
        break;
      }
      case 4: {
        const g = srcBuf[si];
        out[di] = g; out[di + 1] = g; out[di + 2] = g; out[di + 3] = srcBuf[si + 1];
        break;
      }
      case 6: {
        out[di] = srcBuf[si]; out[di + 1] = srcBuf[si + 1]; out[di + 2] = srcBuf[si + 2]; out[di + 3] = srcBuf[si + 3];
        break;
      }
    }
  };

  if (interlace === 0) {
    const { pixels } = unfilter(raw, width, height, ch, 0);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) putPixel(x, y, pixels, (y * width + x) * ch);
  } else if (interlace === 1) {
    const passes = [
      [0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2],
    ];
    let cursor = 0;
    for (const [x0, y0, dx, dy] of passes) {
      const pw = Math.ceil((width - x0) / dx);
      const ph = Math.ceil((height - y0) / dy);
      if (pw <= 0 || ph <= 0) continue;
      const { pixels, next } = unfilter(raw, pw, ph, ch, cursor);
      cursor = next;
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) putPixel(x0 + x * dx, y0 + y * dy, pixels, (y * pw + x) * ch);
    }
  } else {
    throw new Error("未知 PNG 交错方式 " + interlace);
  }
  return { width, height, data: out, bitDepth, colorType, interlace };
}

// =====================================================================
// Visual analysis
// =====================================================================
export function classifyFrameRole(name) {
  const n = path.basename(String(name)).toLowerCase();
  if (/title|标题|splash|menu-main/.test(n)) return "title";
  if (/select|选人|character|hero-select/.test(n)) return "select";
  if (/boss/.test(n)) return "boss";
  if (/bomb|ult|保险/.test(n)) return "bomb";
  if (/charge|蓄力|melee/.test(n)) return "charge";
  if (/gameplay|combat|battle|play|实战|stage/.test(n)) return "gameplay";
  if (/pause/.test(n)) return "pause";
  return "other";
}
const COMBAT_ROLES = new Set(["gameplay", "charge", "bomb", "boss"]);

function lumaOf(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function percentileFromHist(hist, total, p) {
  if (!total) return null;
  const target = (p / 100) * (total - 1);
  let acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc > target) return i;
  }
  return 255;
}

function analyzeExposure(img) {
  const { width, height, data } = img;
  const n = width * height;
  const hist = new Float64Array(256);
  let sum = 0, sum2 = 0, nonBlack = 0, clipBlack = 0, clipWhite = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const a = data[o + 3] / 255;
    // 透明像素按黑底合成
    const L = lumaOf(data[o], data[o + 1], data[o + 2]) * a;
    sum += L;
    sum2 += L * L;
    hist[Math.min(255, Math.round(L))]++;
    if (L >= 8) nonBlack++;
    if (L <= 10) clipBlack++;
    if (L >= 245) clipWhite++;
  }
  const mean = sum / n;
  const variance = Math.max(0, sum2 / n - mean * mean);
  return {
    pixels: n,
    meanLuma: mean,
    lumaStdDev: Math.sqrt(variance),
    nonBlackRatio: nonBlack / n,
    clippedBlackPct: (clipBlack / n) * 100,
    clippedWhitePct: (clipWhite / n) * 100,
    p5: percentileFromHist(hist, n, 5),
    p50: percentileFromHist(hist, n, 50),
    p95: percentileFromHist(hist, n, 95),
  };
}

/**
 * 中心 62%×68% 禁区：x∈[19%,81%], y∈[16%,84%]
 * 8×8 像素块，块内各通道 max-min ≤ 6 视为平坦块；4 连通平坦块组成区域。
 * 异常 UI 遮挡 = 区域覆盖禁区 ≥ 6%，且（非暗色均匀 UI 填充 meanLuma ≥ 22，或暗色但具有锐利矩形边缘）。
 */
function analyzeCenterOcclusion(img) {
  const { width: W, height: H, data } = img;
  const x0 = Math.round(W * 0.19), x1 = Math.round(W * 0.81);
  const y0 = Math.round(H * 0.16), y1 = Math.round(H * 0.84);
  const zw = x1 - x0, zh = y1 - y0;
  const zoneArea = zw * zh;
  const BS = 8;
  const bw = Math.floor(zw / BS), bh = Math.floor(zh / BS);
  const flat = new Uint8Array(bw * bh);
  const bMean = new Float32Array(bw * bh);
  const bCol = new Float32Array(bw * bh * 3);
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      let mn = [255, 255, 255], mx = [0, 0, 0];
      let sr = 0, sg = 0, sb = 0;
      for (let y = 0; y < BS; y++) {
        let o = ((y0 + by * BS + y) * W + x0 + bx * BS) * 4;
        for (let x = 0; x < BS; x++, o += 4) {
          for (let c = 0; c < 3; c++) {
            const v = data[o + c];
            if (v < mn[c]) mn[c] = v;
            if (v > mx[c]) mx[c] = v;
          }
          sr += data[o]; sg += data[o + 1]; sb += data[o + 2];
        }
      }
      const range = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
      const k = by * bw + bx;
      flat[k] = range <= 6 ? 1 : 0;
      const cnt = BS * BS;
      bCol[k * 3] = sr / cnt; bCol[k * 3 + 1] = sg / cnt; bCol[k * 3 + 2] = sb / cnt;
      bMean[k] = lumaOf(sr / cnt, sg / cnt, sb / cnt);
    }
  }
  const seen = new Uint8Array(bw * bh);
  const comps = [];
  const stack = [];
  for (let s = 0; s < bw * bh; s++) {
    if (!flat[s] || seen[s]) continue;
    seen[s] = 1;
    stack.length = 0;
    stack.push(s);
    const blocks = [];
    let minx = bw, maxx = -1, miny = bh, maxy = -1;
    let lum = 0;
    while (stack.length) {
      const k = stack.pop();
      blocks.push(k);
      const bx = k % bw, by = (k - bx) / bw;
      if (bx < minx) minx = bx; if (bx > maxx) maxx = bx;
      if (by < miny) miny = by; if (by > maxy) maxy = by;
      lum += bMean[k];
      const nb = [bx > 0 ? k - 1 : -1, bx < bw - 1 ? k + 1 : -1, by > 0 ? k - bw : -1, by < bh - 1 ? k + bw : -1];
      for (const m of nb) if (m >= 0 && flat[m] && !seen[m]) { seen[m] = 1; stack.push(m); }
    }
    comps.push({ blocks, minx, maxx, miny, maxy, meanLuma: lum / blocks.length });
  }
  const inComp = new Int32Array(bw * bh).fill(-1);
  comps.forEach((c, i) => c.blocks.forEach((k) => (inComp[k] = i)));

  const px = (x, y) => {
    x = Math.max(0, Math.min(W - 1, x)); y = Math.max(0, Math.min(H - 1, y));
    const o = (y * W + x) * 4;
    return [data[o], data[o + 1], data[o + 2]];
  };
  const cdist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

  const regions = [];
  comps.forEach((c, ci) => {
    const areaBlocks = c.blocks.length;
    // 区域内各平坦块的平均色若跨度很大，说明是平滑渐变背景被切成局部平坦块，而非一整块纯色 UI
    let cmin = [255, 255, 255], cmax = [0, 0, 0];
    for (const k of c.blocks) for (let ch = 0; ch < 3; ch++) { const v = bCol[k * 3 + ch]; if (v < cmin[ch]) cmin[ch] = v; if (v > cmax[ch]) cmax[ch] = v; }
    const regionColorSpan = Math.max(cmax[0] - cmin[0], cmax[1] - cmin[1], cmax[2] - cmin[2]);
    const coveragePct = ((areaBlocks * BS * BS) / zoneArea) * 100;
    const bbBlocks = (c.maxx - c.minx + 1) * (c.maxy - c.miny + 1);
    const rectangularity = areaBlocks / bbBlocks;
    // 边缘锐度：沿区域包围盒四边，比较盒内 2px 与盒外 4px 的颜色差；统计“锐利”采样比例
    const rx0 = x0 + c.minx * BS, rx1 = x0 + (c.maxx + 1) * BS - 1;
    const ry0 = y0 + c.miny * BS, ry1 = y0 + (c.maxy + 1) * BS - 1;
    let samples = 0, sharp = 0;
    const probe = (ix, iy, ox, oy) => {
      samples++;
      if (cdist(px(ix, iy), px(ox, oy)) >= 18) sharp++;
    };
    for (let x = rx0; x <= rx1; x += 4) {
      probe(x, ry0 + 2, x, ry0 - 4);
      probe(x, ry1 - 2, x, ry1 + 4);
    }
    for (let y = ry0; y <= ry1; y += 4) {
      probe(rx0 + 2, y, rx0 - 4, y);
      probe(rx1 - 2, y, rx1 + 4, y);
    }
    const edgeSharpness = samples ? sharp / samples : 0;
    const sharpRect = rectangularity >= 0.8 && edgeSharpness >= 0.6;
    const nonBlackFill = c.meanLuma >= 22;
    const large = coveragePct >= 6;
    const globallyUniform = regionColorSpan <= 10;
    const abnormal = large && globallyUniform && (nonBlackFill || sharpRect);
    regions.push({
      coveragePct: round(coveragePct, 2),
      bbox: { x: rx0, y: ry0, w: rx1 - rx0 + 1, h: ry1 - ry0 + 1 },
      bboxPctOfFrame: { x: round((rx0 / W) * 100, 1), y: round((ry0 / H) * 100, 1), w: round(((rx1 - rx0 + 1) / W) * 100, 1), h: round(((ry1 - ry0 + 1) / H) * 100, 1) },
      rectangularity: round(rectangularity, 3),
      edgeSharpness: round(edgeSharpness, 3),
      meanLuma: round(c.meanLuma, 1),
      meanColor: (() => { let r = 0, g = 0, b = 0; for (const k of c.blocks) { r += bCol[k * 3]; g += bCol[k * 3 + 1]; b += bCol[k * 3 + 2]; } return [Math.round(r / c.blocks.length), Math.round(g / c.blocks.length), Math.round(b / c.blocks.length)]; })(),
      sharpRectangularEdges: sharpRect,
      nonBlackUniformFill: nonBlackFill,
      regionColorSpan: round(regionColorSpan, 2),
      globallyUniform: regionColorSpan <= 10,
      large,
      abnormal,
      excludedAsDarkBackground: large && !abnormal,
    });
  });
  regions.sort((a, b) => b.coveragePct - a.coveragePct);
  const abnormalRegions = regions.filter((r) => r.abnormal);
  return {
    zone: { x0, y0, x1, y1, widthPct: 62, heightPct: 68, blockSize: BS },
    flatBlocks: flat.reduce((a, b) => a + b, 0),
    totalBlocks: bw * bh,
    largestFlatRegionPct: regions.length ? regions[0].coveragePct : 0,
    largestAbnormalRegionPct: abnormalRegions.length ? abnormalRegions[0].coveragePct : 0,
    abnormalCenterOcclusion: abnormalRegions.length > 0,
    abnormalRegions: abnormalRegions.slice(0, 5),
    largestRegions: regions.slice(0, 5),
    thresholdPct: 6,
  };
}

function hueSat(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const d = mx - mn;
  const s = mx === 0 ? 0 : d / mx;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = 60 * (((g - b) / d) % 6);
    else if (mx === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  return [h, s];
}

function haloHueClass(h) {
  if (h <= 14 || h >= 346) return "red";
  if (h > 14 && h <= 40) return "orange-red";
  if (h >= 265 && h < 346) return "purple/magenta";
  if (h >= 160 && h <= 200) return "cyan";
  if (h > 200 && h < 265) return "blue";
  return null;
}

/**
 * 高对比亮色弹幕：亮白/亮黄核心（luma≥225, R≥220, G≥210）+ 半径 4–12px 环带内高饱和彩色光晕（sat≥0.55，红/橙红/紫/品红/青/蓝）。
 */
function analyzeBullets(img) {
  const { width: W, height: H, data } = img;
  const n = W * H;
  const luma = new Float32Array(n);
  const core = new Uint8Array(n);
  const halo = new Uint8Array(n); // 0 none, else class index
  const classes = ["red", "orange-red", "purple/magenta", "cyan", "blue"];
  let coreCount = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    const L = lumaOf(r, g, b);
    luma[i] = L;
    if (L >= 225 && r >= 220 && g >= 210) { core[i] = 1; coreCount++; }
    const [h, s] = hueSat(r, g, b);
    if (s >= 0.55) {
      const c = haloHueClass(h);
      if (c) halo[i] = classes.indexOf(c) + 1;
    }
  }
  const offsets = [];
  for (let dy = -12; dy <= 12; dy++) {
    for (let dx = -12; dx <= 12; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 >= 16 && d2 <= 144) offsets.push([dx, dy]);
    }
  }
  const bgOffsets = [];
  for (let dy = -22; dy <= 22; dy += 2) {
    for (let dx = -22; dx <= 22; dx += 2) {
      const d2 = dx * dx + dy * dy;
      if (d2 >= 15 * 15 && d2 <= 22 * 22) bgOffsets.push([dx, dy]);
    }
  }
  // 核心过多时抽样（过曝画面），按比例还原
  const stride = coreCount > 250000 ? Math.ceil(coreCount / 250000) : 1;
  let seenCore = 0, sampled = 0, candidates = 0;
  let contrastSum = 0, ratioSum = 0;
  const haloHist = {};
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!core[i]) continue;
      seenCore++;
      if ((seenCore - 1) % stride !== 0) continue;
      sampled++;
      let found = 0;
      for (let k = 0; k < offsets.length; k++) {
        const nx = x + offsets[k][0], ny = y + offsets[k][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const hv = halo[ny * W + nx];
        if (hv) { found = hv; break; }
      }
      if (!found) continue;
      candidates++;
      haloHist[classes[found - 1]] = (haloHist[classes[found - 1]] || 0) + 1;
      let bgSum = 0, bgN = 0;
      for (let k = 0; k < bgOffsets.length; k++) {
        const nx = x + bgOffsets[k][0], ny = y + bgOffsets[k][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (core[j]) continue;
        bgSum += luma[j]; bgN++;
      }
      const bg = bgN ? bgSum / bgN : 0;
      contrastSum += luma[i] - bg;
      ratioSum += (luma[i] + 1) / (bg + 1);
    }
  }
  const scale = sampled ? seenCore / sampled : 1;
  const candEst = Math.round(candidates * scale);
  const avgLocalContrast = candidates ? contrastSum / candidates : null; // 亮度差（0–255）
  const avgContrastRatio = candidates ? ratioSum / candidates : null;
  const brightCorePct = (coreCount / n) * 100;
  const bulletCandidatePct = (candEst / n) * 100;
  let readability;
  let note;
  if (candEst === 0) {
    readability = "NO_BULLETS_DETECTED";
    note = coreCount > 0
      ? "存在亮白/亮黄核心像素（" + coreCount + "），但其周围无高饱和彩色光晕，可能是 UI 高光/文字/爆炸白芯，不能判定为弹幕；需人工确认该帧是否本应有弹幕"
      : "未检出亮色弹幕核心；可能是弹幕间隙、标题/选人帧或弹幕过暗，需人工确认";
  } else if (avgLocalContrast < 60 || avgContrastRatio < 1.8) {
    readability = "LOW_CONTRAST";
    note = "检出弹幕候选，但核心与周边背景亮度差不足（ΔL=" + round(avgLocalContrast, 1) + "，比值 " + round(avgContrastRatio, 2) + "），弹幕可能融入背景";
  } else if (bulletCandidatePct < 0.002) {
    readability = "LOW_BULLET_PRESENCE";
    note = "弹幕候选极少（" + candEst + " px），可能处于弹幕间隙，建议人工复核相邻帧";
  } else {
    readability = "CLEAR";
    note = "亮核 + 彩色光晕弹幕清晰，核心与背景对比充分";
  }
  return {
    brightCorePixels: coreCount,
    brightCorePct: round(brightCorePct, 4),
    bulletCandidatePixels: candEst,
    bulletCandidatePct: round(bulletCandidatePct, 4),
    avgLocalContrast: round(avgLocalContrast, 1),
    avgContrastRatio: round(avgContrastRatio, 2),
    haloHueHistogram: haloHist,
    samplingStride: stride,
    readability,
    note,
    thresholds: { core: "luma>=225 && R>=220 && G>=210", halo: "sat>=0.55, ring 4–12px, red/orange-red/purple/magenta/cyan/blue", lowContrast: "ΔL<60 或 ratio<1.8", lowPresence: "candidatePct<0.002%" },
  };
}

/** 分析单个 PNG Buffer。role 可显式传入，否则按文件名推断。 */
export function analyzePngBuffer(buffer, { name = "frame.png", role = null } = {}) {
  const t0 = Date.now();
  const frameRole = role || classifyFrameRole(name);
  const combat = COMBAT_ROLES.has(frameRole);
  const result = { file: path.basename(name), role: frameRole, combatFrame: combat, issues: [], warnings: [], info: [] };
  let img;
  try {
    img = decodePng(buffer);
  } catch (e) {
    result.error = String(e.message || e);
    result.issues.push({ id: "VIS-DECODE", severity: "P0", message: "PNG 解码失败: " + result.error });
    result.verdict = "REJECT";
    return result;
  }
  result.width = img.width;
  result.height = img.height;
  result.png = { bitDepth: img.bitDepth, colorType: img.colorType, interlace: img.interlace };
  if (img.width !== 1920 || img.height !== 1080) result.warnings.push({ id: "VIS-SIZE", severity: "P1", message: "尺寸 " + img.width + "×" + img.height + "，非标准 1920×1080（仍按比例分析）" });

  const ex = analyzeExposure(img);
  result.exposure = {
    meanLuma: round(ex.meanLuma, 2),
    lumaStdDev: round(ex.lumaStdDev, 2),
    nonBlackRatioPct: round(ex.nonBlackRatio * 100, 2),
    clippedBlackPct: round(ex.clippedBlackPct, 2),
    clippedWhitePct: round(ex.clippedWhitePct, 2),
    p5: ex.p5, p50: ex.p50, p95: ex.p95,
  };
  const dead = ex.meanLuma < 5 || ex.lumaStdDev < 4 || ex.nonBlackRatio < 0.05;
  result.blackScreen = {
    dead,
    reasons: [
      ex.meanLuma < 5 ? "meanLuma " + round(ex.meanLuma, 2) + " < 5" : null,
      ex.lumaStdDev < 4 ? "stdDev " + round(ex.lumaStdDev, 2) + " < 4" : null,
      ex.nonBlackRatio < 0.05 ? "nonBlackRatio " + round(ex.nonBlackRatio * 100, 2) + "% < 5%" : null,
    ].filter(Boolean),
    thresholds: { meanLuma: 5, lumaStdDev: 4, nonBlackRatioPct: 5 },
  };
  if (dead) result.issues.push({ id: "VIS-BLACK", severity: "P0", message: "黑屏/低方差死画面: " + result.blackScreen.reasons.join("; ") });

  const overDarkRaw = ex.meanLuma < 14 || ex.clippedBlackPct > 88;
  const overExposed = ex.meanLuma > 220 || ex.clippedWhitePct > 35;
  // 过暗口径限定在 gameplay（含其他战斗帧）；死画面已由 P0 覆盖，避免重复
  const overDark = overDarkRaw && combat && !dead;
  result.exposureCheck = {
    overDark,
    overExposed,
    overDarkAppliedToRole: combat,
    thresholds: { overDarkMeanLuma: 14, overDarkClippedBlackPct: 88, overExposedMeanLuma: 220, overExposedClippedWhitePct: 35 },
  };
  if (overDark) result.issues.push({ id: "VIS-DARK", severity: "P1", message: "战斗画面过暗: meanLuma=" + round(ex.meanLuma, 2) + ", clippedBlack=" + round(ex.clippedBlackPct, 1) + "%" });
  if (!combat && overDarkRaw && !dead) result.info.push("非战斗帧偏暗（meanLuma=" + round(ex.meanLuma, 2) + "），过暗口径仅适用于战斗帧，记录供人工参考");
  if (overExposed) result.issues.push({ id: "VIS-EXPOSE", severity: "P1", message: "画面过曝: meanLuma=" + round(ex.meanLuma, 2) + ", clippedWhite=" + round(ex.clippedWhitePct, 1) + "%" });

  if (combat) {
    const occ = analyzeCenterOcclusion(img);
    result.centerOcclusion = occ;
    if (occ.abnormalCenterOcclusion) {
      const r = occ.abnormalRegions[0];
      result.issues.push({ id: "VIS-HUD-CENTER", severity: "P1", message: "中心 62%×68% 禁区被大块纯色 UI 遮挡：最大异常平坦区域占禁区 " + r.coveragePct + "%（阈值 6%），bbox " + JSON.stringify(r.bboxPctOfFrame) + "%，meanLuma " + r.meanLuma });
    }
    const bl = analyzeBullets(img);
    result.bullets = bl;
    if (bl.readability === "LOW_CONTRAST") result.warnings.push({ id: "VIS-BULLET-CONTRAST", severity: "P1", message: bl.note });
    if (bl.readability === "NO_BULLETS_DETECTED" || bl.readability === "LOW_BULLET_PRESENCE") result.info.push("弹幕可读性 " + bl.readability + "：" + bl.note);
  } else {
    result.centerOcclusion = null;
    result.bullets = null;
  }
  result.verdict = result.issues.length ? "REJECT" : result.warnings.length ? "WARN" : "PASS";
  result.analysisMs = Date.now() - t0;
  return result;
}

/** 对目录（或文件列表）中的 PNG 做像素体检。 */
export function analyzeScreenshots(input, { roleMap = null } = {}) {
  let files = [];
  let dir = null;
  if (Array.isArray(input)) {
    files = input.map((f) => path.resolve(f));
    dir = files.length ? path.dirname(files[0]) : null;
  } else {
    dir = path.resolve(input);
    if (fs.existsSync(dir) && fs.statSync(dir).isFile()) files = [dir];
    else if (fs.existsSync(dir)) {
      files = fs.readdirSync(dir).filter((f) => /\.png$/i.test(f) && !/contact-sheet/i.test(f)).sort().map((f) => path.join(dir, f));
    }
  }
  const frames = files.map((f) => {
    const role = roleMap && roleMap[path.basename(f)] ? roleMap[path.basename(f)] : null;
    try {
      return { ...analyzePngBuffer(fs.readFileSync(f), { name: f, role }), path: f };
    } catch (e) {
      return { file: path.basename(f), path: f, role: role || classifyFrameRole(f), verdict: "REJECT", issues: [{ id: "VIS-READ", severity: "P0", message: String(e.message || e) }], warnings: [], info: [] };
    }
  });
  const verdict = !frames.length ? "REJECT" : frames.some((f) => f.verdict === "REJECT") ? "REJECT" : frames.some((f) => f.verdict === "WARN") ? "WARN" : "PASS";
  return {
    module: "visual-pixel-audit",
    version: VG_VERSION,
    analyzedAt: localTimeString(),
    dir,
    frameCount: frames.length,
    verdict,
    rejectedFrames: frames.filter((f) => f.verdict === "REJECT").map((f) => f.file),
    warnFrames: frames.filter((f) => f.verdict === "WARN").map((f) => f.file),
    frames,
    note: frames.length ? "像素体检是自动化初筛：构图、建模质感、PBR、国风 UI 风格仍需人工审阅原图。" : "目录中没有可分析的 PNG",
  };
}

// =====================================================================
// Virtual Gamepad (injected into the page before any game script)
// =====================================================================
export const GAMEPAD_INIT_SCRIPT = () => {
  if (window.__QA_VIRTUAL_GAMEPAD__) return;
  const now = () => performance.now();
  const mkButtons = () => Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = {
    id: "QA Virtual Standard Gamepad (STANDARD GAMEPAD Vendor: 045e Product: 028e)",
    index: 0,
    connected: false,
    mapping: "standard",
    axes: [0, 0, 0, 0],
    buttons: mkButtons(),
    timestamp: now(),
    vibrationActuator: { type: "dual-rumble", playEffect: () => Promise.resolve("complete"), reset: () => Promise.resolve("complete") },
  };
  const stats = { getGamepadsCalls: 0, connectEvents: 0, disconnectEvents: 0, listenersAdded: 0 };
  const snapshot = () => ({
    connected: pad.connected,
    axes: pad.axes.slice(),
    buttons: pad.buttons.map((b) => ({ pressed: b.pressed, value: b.value })),
    timestamp: pad.timestamp,
    mapping: pad.mapping,
    id: pad.id,
  });
  const fire = (type) => {
    const ev = new Event(type);
    try {
      Object.defineProperty(ev, "gamepad", { value: pad, enumerable: true, configurable: true });
    } catch {}
    if (type === "gamepadconnected") stats.connectEvents++;
    else stats.disconnectEvents++;
    window.dispatchEvent(ev);
    try { if (typeof document !== "undefined") document.dispatchEvent(new Event(type)); } catch {}
  };
  const api = {
    connect() {
      pad.connected = true;
      pad.timestamp = now();
      fire("gamepadconnected");
      return snapshot();
    },
    disconnect() {
      pad.connected = false;
      pad.timestamp = now();
      fire("gamepaddisconnected");
      return snapshot();
    },
    setAxis(i, v) {
      if (i >= 0 && i < 4) pad.axes[i] = Math.max(-1, Math.min(1, Number(v) || 0));
      pad.timestamp = now();
      return snapshot();
    },
    setAxes(arr) {
      for (let i = 0; i < 4; i++) if (arr && arr[i] !== undefined && arr[i] !== null) pad.axes[i] = Math.max(-1, Math.min(1, Number(arr[i]) || 0));
      pad.timestamp = now();
      return snapshot();
    },
    press(i, value = 1) {
      if (i >= 0 && i < 16) {
        const v = Math.max(0, Math.min(1, Number(value)));
        pad.buttons[i] = { pressed: v >= 0.5 || v > 0, touched: v > 0, value: v };
        if (v > 0 && v < 0.5) pad.buttons[i].pressed = true; // 轻按也视为按下，便于数字键判定；模拟量保留在 value
      }
      pad.timestamp = now();
      return snapshot();
    },
    release(i) {
      if (i >= 0 && i < 16) pad.buttons[i] = { pressed: false, touched: false, value: 0 };
      pad.timestamp = now();
      return snapshot();
    },
    reset() {
      pad.axes = [0, 0, 0, 0];
      pad.buttons = mkButtons();
      pad.timestamp = now();
      return snapshot();
    },
    getState: snapshot,
    getStats: () => ({ ...stats }),
    pad,
  };
  Object.defineProperty(window, "__QA_VIRTUAL_GAMEPAD__", { value: api, configurable: true });

  const nativeGetGamepads = typeof navigator.getGamepads === "function" ? navigator.getGamepads.bind(navigator) : null;
  const mocked = function getGamepads() {
    stats.getGamepadsCalls++;
    if (pad.connected) return [pad, null, null, null];
    if (nativeGetGamepads) {
      try {
        const real = nativeGetGamepads();
        return real ? Array.from(real) : [null, null, null, null];
      } catch {}
    }
    return [null, null, null, null];
  };
  try {
    Object.defineProperty(Navigator.prototype, "getGamepads", { value: mocked, configurable: true, writable: true });
  } catch {}
  try {
    Object.defineProperty(navigator, "getGamepads", { value: mocked, configurable: true, writable: true });
  } catch {}
  // 统计游戏是否注册了 gamepadconnected 监听（仅用于报告证据）
  const origAdd = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...rest) {
    if (type === "gamepadconnected" || type === "gamepaddisconnected") stats.listenersAdded++;
    return origAdd.call(this, type, ...rest);
  };
};

export const GAMEPAD_MAPPING_NOTES = [
  "圣经第 11–18 行：移动=左摇杆；瞄准/视角=右摇杆；普攻&蓄力=RT/X（按住 ≥0.45s 进 Lv1，≥1.1s 进 Lv2）；近战=RB/Y；闪避=LB/A；保险大招=B/LT。",
  "任务描述中“A (button 0) 作为开火/确认的 fallback 探测”与圣经冲突：圣经规定 A=闪避。本模块把 A 归入闪避检查，仅记录 A 是否触发开火作为映射偏差证据，不把 A 开火当作合格条件。",
  "圣经操控映射未规定手柄暂停键；红线 #8 要求暂停界面支持手柄。本模块按任务约定使用 Start(button 9) 切换暂停，若游戏使用其他键（如 Back/View button 8）需人工确认。",
  "蓄力按住时长 550ms / 1200ms 分别覆盖圣经 ≥0.45s（Lv1）与 ≥1.1s（Lv2）阈值。",
];

const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9 };

async function gp(page, method, ...args) {
  return page.evaluate(({ method, args }) => {
    const g = window.__QA_VIRTUAL_GAMEPAD__;
    if (!g) return null;
    return g[method](...args);
  }, { method, args });
}

async function readState(page) {
  return page.evaluate(() => {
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
    return { __keys: Object.keys(h) };
  }).catch(() => null);
}

function flatten(obj, prefix = "", out = {}) {
  if (obj === null || obj === undefined) return out;
  if (typeof obj !== "object") { out[prefix] = obj; return out; }
  if (Array.isArray(obj)) {
    if (obj.length === 3 && obj.every((v) => typeof v === "number")) {
      out[prefix + ".x"] = obj[0]; out[prefix + ".y"] = obj[1]; out[prefix + ".z"] = obj[2];
    }
    return out;
  }
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? prefix + "." + k : k;
    if (v && typeof v === "object") flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

const lastKey = (k) => k.split(".").pop().toLowerCase().replace(/[_-]/g, "");

function findNum(flat, names, prefer = []) {
  const keys = Object.keys(flat).filter((k) => typeof flat[k] === "number" && names.includes(lastKey(k)));
  if (!keys.length) return null;
  keys.sort((a, b) => {
    const pa = prefer.some((p) => a.toLowerCase().includes(p)) ? 0 : 1;
    const pb = prefer.some((p) => b.toLowerCase().includes(p)) ? 0 : 1;
    return pa - pb || a.length - b.length;
  });
  return { key: keys[0], value: flat[keys[0]] };
}
function findBool(flat, names) {
  const keys = Object.keys(flat).filter((k) => typeof flat[k] === "boolean" && names.includes(lastKey(k)));
  if (!keys.length) return null;
  keys.sort((a, b) => a.length - b.length);
  return { key: keys[0], value: flat[keys[0]] };
}
function findStr(flat, names) {
  const keys = Object.keys(flat).filter((k) => typeof flat[k] === "string" && names.includes(lastKey(k)));
  return keys.length ? { key: keys[0], value: flat[keys[0]] } : null;
}

function heroPos(state) {
  if (!state) return null;
  const f = flatten(state);
  const prefer = ["hero", "player", "ship"];
  const pick = (axis) => {
    const keys = Object.keys(f).filter((k) => typeof f[k] === "number" && lastKey(k) === axis);
    if (!keys.length) return null;
    keys.sort((a, b) => {
      const pa = prefer.some((p) => a.toLowerCase().includes(p)) ? 0 : 1;
      const pb = prefer.some((p) => b.toLowerCase().includes(p)) ? 0 : 1;
      return pa - pb || a.split(".").length - b.split(".").length;
    });
    return f[keys[0]];
  };
  const x = pick("x"), y = pick("y"), z = pick("z");
  if (x === null && y === null && z === null) return null;
  return { x, y, z };
}
const posDist = (a, b) => {
  if (!a || !b) return null;
  let s = 0;
  for (const k of ["x", "y", "z"]) if (a[k] !== null && b[k] !== null && a[k] !== undefined && b[k] !== undefined) s += (a[k] - b[k]) ** 2;
  return Math.sqrt(s);
};

function extractSignals(state) {
  if (!state) return null;
  const f = flatten(state);
  return {
    pos: heroPos(state),
    firing: findBool(f, ["firing", "isfiring", "shooting", "isshooting"]),
    charging: findBool(f, ["charging", "ischarging"]),
    chargeLevel: findNum(f, ["chargelevel", "chargelv", "chargestage"]),
    bulletsFired: findNum(f, ["bulletsfired", "shotsfired", "shotcount", "fireshots", "bulletcount"]),
    bombs: findNum(f, ["bombs", "bombcount", "bomb", "ult", "ultcount"]),
    bombActive: findBool(f, ["bombactive", "ultactive", "isbombing"]),
    meleeCount: findNum(f, ["meleecount", "melee", "slashcount", "attacksmelee"]),
    meleeActive: findBool(f, ["meleeactive", "ismelee"]),
    dodgeCount: findNum(f, ["dodgecount", "dodge", "rollcount", "dashcount"]),
    dodgeActive: findBool(f, ["dodgeactive", "isdodging", "rolling"]),
    paused: findBool(f, ["paused", "ispaused"]),
    screen: findStr(f, ["screen", "scene", "phase", "mode"]),
    aim: (() => {
      const ax = findNum(f, ["aimx", "yaw", "camerayaw", "reticle"]);
      return ax;
    })(),
  };
}

async function domSnapshot(page) {
  return page.evaluate(() => {
    const vis = (el) => {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const texts = [];
    const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_ELEMENT);
    let n = walker.currentNode;
    let count = 0;
    while (n && count < 4000) {
      count++;
      if (n.children.length === 0 || [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) {
        if (vis(n)) {
          const t = (n.innerText || n.textContent || "").trim().replace(/\s+/g, " ");
          if (t && t.length < 200) texts.push(t);
        }
      }
      n = walker.nextNode();
    }
    const cls = [];
    for (const el of document.querySelectorAll("[class],[id],[data-input],[data-device],[data-prompt]")) {
      if (!vis(el)) continue;
      cls.push([el.id, typeof el.className === "string" ? el.className : "", el.getAttribute("data-input") || "", el.getAttribute("data-device") || "", el.getAttribute("data-prompt") || ""].join(" "));
      if (cls.length > 1500) break;
    }
    const body = document.body;
    return {
      text: texts.join(" | ").slice(0, 20000),
      classes: cls.join(" | ").slice(0, 30000),
      bodyClass: body ? String(body.className) + " " + [...body.attributes].map((a) => a.name + "=" + a.value).join(" ") : "",
      inputDevice: window.__XIYOU_QA__ && typeof window.__XIYOU_QA__.inputDevice === "string" ? window.__XIYOU_QA__.inputDevice : null,
    };
  }).catch(() => ({ text: "", classes: "", bodyClass: "", inputDevice: null }));
}

const PAUSE_RE = /暂停|已暂停|\bpaused\b|\bpause\b/i;
const GAMEPAD_PROMPT_RE = /(^|[^A-Za-z])(RT|RB|LT|LB|LS|RS)([^A-Za-z]|$)|gamepad|controller|手柄|xbox|playstation|\bjoypad\b/i;

async function frameShot(page) {
  try {
    const b = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: 1920, height: 1080 } });
    return decodePng(b);
  } catch {
    return null;
  }
}

/** 两帧差异：抽样像素中任一通道差 > 18 的比例（%） */
function frameDiffPct(a, b) {
  if (!a || !b || a.width !== b.width || a.height !== b.height) return null;
  let changed = 0, total = 0;
  const step = 3;
  for (let y = 0; y < a.height; y += step) {
    for (let x = 0; x < a.width; x += step) {
      const o = (y * a.width + x) * 4;
      total++;
      if (Math.abs(a.data[o] - b.data[o]) > 18 || Math.abs(a.data[o + 1] - b.data[o + 1]) > 18 || Math.abs(a.data[o + 2] - b.data[o + 2]) > 18) changed++;
    }
  }
  return total ? (changed / total) * 100 : 0;
}

async function idleNoise(page, samples = 3, gap = 180) {
  const diffs = [];
  let prev = await frameShot(page);
  for (let i = 0; i < samples; i++) {
    await sleep(gap);
    const cur = await frameShot(page);
    const d = frameDiffPct(prev, cur);
    if (d !== null) diffs.push(d);
    prev = cur;
  }
  diffs.sort((a, b) => a - b);
  const median = diffs.length ? diffs[Math.floor(diffs.length / 2)] : 0;
  return { medianPct: round(median, 3), samples: diffs.map((d) => round(d, 3)), thresholdPct: round(Math.max(median * 2.5, median + 0.05, 0.06), 3), last: prev };
}

async function clickByText(page, patterns) {
  const pt = await page.evaluate((pats) => {
    const regs = pats.map((p) => new RegExp(p, "i"));
    const els = [...document.querySelectorAll("button,a,[role=button],.btn,.button,[onclick],li,div,span")];
    for (const el of els) {
      const t = (el.innerText || el.textContent || "").trim();
      if (!t || t.length > 24) continue;
      if (!regs.some((r) => r.test(t))) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (cs.display === "none" || cs.visibility === "hidden" || r.width < 4 || r.height < 4) continue;
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, text: t };
    }
    return null;
  }, patterns).catch(() => null);
  if (!pt) return null;
  await page.mouse.click(pt.x, pt.y);
  return pt.text;
}

async function callHook(page, names, ...args) {
  return page.evaluate(async ({ names, args }) => {
    const h = window.__XIYOU_QA__;
    if (!h) return null;
    for (const n of names) {
      if (typeof h[n] === "function") {
        try { await h[n](...args); return n; } catch (e) { return "ERR:" + n; }
      }
    }
    return null;
  }, { names, args }).catch(() => null);
}

async function enterGameplayForGamepad(page, trace) {
  const started = await callHook(page, ["startGameplay", "startGame", "gotoGameplay", "play"]);
  if (started && !started.startsWith("ERR")) {
    trace.push("hook __XIYOU_QA__." + started + "()");
    await sleep(900);
    return;
  }
  for (let step = 0; step < 4; step++) {
    const st = extractSignals(await readState(page));
    const scr = st?.screen?.value?.toLowerCase?.() || null;
    if (scr && /play|game|combat|battle|boss|stage|level/.test(scr) && !/over/.test(scr)) {
      trace.push("state=" + scr + " 已在实战");
      return;
    }
    const t = await clickByText(page, ["出战", "确认", "确定", "^开始", "开始游戏", "进入游戏", "^start$", "^play$"]);
    if (t) trace.push('click "' + t + '"');
    else {
      const hero = await clickByText(page, ["悟空", "八戒", "沙僧", "白龙马", "wukong"]);
      if (hero) trace.push('click hero "' + hero + '"');
      else {
        await page.keyboard.press("Enter").catch(() => {});
        trace.push("key Enter");
      }
    }
    await sleep(800);
  }
}

/**
 * 虚拟手柄黑盒回归。
 * @param {object} opts
 * @param {import('puppeteer-core').Browser} [opts.browser] 复用已启动浏览器；否则自行启动
 * @param {string} opts.url 被测 URL
 * @param {string} [opts.outDir] 截图输出目录
 * @param {string} [opts.executablePath]
 * @param {boolean} [opts.headless=true]
 * @param {number} [opts.navTimeout=60000]
 */
export async function runGamepadRegression(opts = {}) {
  const { url } = opts;
  if (!url) throw new Error("runGamepadRegression 需要 url");
  const outDir = opts.outDir ? path.resolve(opts.outDir) : null;
  if (outDir) fs.mkdirSync(outDir, { recursive: true });
  let browser = opts.browser || null;
  let ownBrowser = false;
  const startedAt = new Date();
  const errors = [];
  const trace = [];
  const shots = [];
  if (!browser) {
    const puppeteer = await loadPuppeteer();
    const executablePath = detectChrome(opts.executablePath);
    if (!executablePath) throw new Error("未找到 Chrome/Chromium");
    browser = await puppeteer.launch({
      executablePath,
      headless: opts.headless === false ? false : true,
      args: ["--use-gl=angle", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--window-size=1920,1080", "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--disable-background-timer-throttling", "--disable-renderer-backgrounding"],
      defaultViewport: null,
    });
    ownBrowser = true;
  }
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push({ kind: "pageerror", message: e.message }));
  page.on("console", (m) => { if (m.type() === "error") errors.push({ kind: "console.error", message: m.text().slice(0, 300) }); });
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  const actions = {};
  let hookPresent = false;
  let fatal = null;
  const saveShot = async (name) => {
    if (!outDir) return null;
    const file = path.join(outDir, "gamepad-" + name + ".png");
    try {
      await page.screenshot({ path: file, type: "png", clip: { x: 0, y: 0, width: 1920, height: 1080 } });
      shots.push(file);
      return file;
    } catch { return null; }
  };
  try {
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(GAMEPAD_INIT_SCRIPT);
    await page.goto(url, { waitUntil: "load", timeout: opts.navTimeout || 60000 });
    await sleep(1500);
    const installed = await page.evaluate(() => !!window.__QA_VIRTUAL_GAMEPAD__).catch(() => false);
    if (!installed) throw new Error("虚拟手柄注入失败（页面可能禁用脚本）");
    hookPresent = await page.evaluate(() => !!(window.__XIYOU_QA__ && (typeof window.__XIYOU_QA__.getState === "function" || window.__XIYOU_QA__.state !== undefined))).catch(() => false);

    const domBeforeConnect = await domSnapshot(page);
    const frameBeforeConnect = await frameShot(page);
    await saveShot("00-before-connect");

    // 先推进到实战（用键鼠/钩子），再接入虚拟手柄，避免手柄事件影响菜单导航判定
    await enterGameplayForGamepad(page, trace);
    await sleep(600);
    await saveShot("01-gameplay-before-connect");

    const callsBefore = await page.evaluate(() => window.__QA_VIRTUAL_GAMEPAD__.getStats());
    const domPre = await domSnapshot(page);
    const preConnectFrame = await frameShot(page);
    const conn = await gp(page, "connect");
    await sleep(900);
    const statsAfter = await page.evaluate(() => window.__QA_VIRTUAL_GAMEPAD__.getStats());
    const visible = await page.evaluate(() => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const p = pads && pads[0];
      return p ? { id: p.id, mapping: p.mapping, connected: p.connected, buttons: p.buttons.length, axes: p.axes.length } : null;
    });
    const domPost = await domSnapshot(page);
    const postConnectFrame = await frameShot(page);
    await saveShot("02-after-connect");
    const promptTextPost = domPost.text + " " + domPost.classes + " " + domPost.bodyClass;
    const promptTextPre = domPre.text + " " + domPre.classes + " " + domPre.bodyClass;
    const promptTokens = (s) => (s.match(new RegExp(GAMEPAD_PROMPT_RE.source, "gi")) || []).map((x) => x.trim());
    const tokensPost = promptTokens(promptTextPost);
    const tokensPre = promptTokens(promptTextPre);
    const newTokens = tokensPost.filter((t) => tokensPre.filter((u) => u.toLowerCase() === t.toLowerCase()).length < tokensPost.filter((u) => u.toLowerCase() === t.toLowerCase()).length);
    const deviceFlag = domPost.inputDevice && /gamepad|controller|pad/i.test(domPost.inputDevice);
    actions.connected = {
      verdict: visible && visible.connected && visible.mapping === "standard" && visible.buttons === 16 && visible.axes === 4 ? "PASS" : "REJECT",
      detail: visible ? "navigator.getGamepads()[0] = " + visible.id + ", mapping=" + visible.mapping + ", buttons=" + visible.buttons + ", axes=" + visible.axes : "navigator.getGamepads()[0] 为空",
      gamepadconnectedDispatched: statsAfter.connectEvents > 0,
      pagePollsGetGamepads: statsAfter.getGamepadsCalls > callsBefore.getGamepadsCalls,
      getGamepadsCallsAfterConnect: statsAfter.getGamepadsCalls,
      pageRegisteredGamepadListeners: statsAfter.listenersAdded,
      note: "此项只证明虚拟手柄对页面可见且事件已派发；游戏是否响应见后续动作。",
    };
    actions.uiPromptSwitch = {
      verdict: newTokens.length || deviceFlag ? "PASS" : "REJECT",
      domNewGamepadTokens: [...new Set(newTokens)].slice(0, 12),
      inputDeviceFlag: domPost.inputDevice,
      canvasDiffAfterConnectPct: round(frameDiffPct(preConnectFrame, postConnectFrame), 3),
      evidence: newTokens.length || deviceFlag ? "DOM 出现手柄提示/设备标记" : "DOM 未发现接入后新增的 RT/RB/LT/LB/LS/Gamepad/手柄 提示",
      note: "若游戏把按键提示绘制在 Canvas/3D 中，DOM 无法读取；此时 canvasDiffAfterConnectPct 仅供人工参考，需看 gamepad-02-after-connect.png。DOM 未检出不等于一定未切换，但自动化按未检出判 REJECT 并要求人工复核截图。",
    };

    const noise = await idleNoise(page);
    const responded = (d) => d !== null && d > noise.thresholdPct;

    // ---------- Left stick ----------
    const st0 = await readState(page);
    const p0 = heroPos(st0);
    const f0 = await frameShot(page);
    await gp(page, "setAxis", 0, 0.9);
    await sleep(650);
    const stR = await readState(page);
    const pR = heroPos(stR);
    const fR = await frameShot(page);
    await saveShot("03-left-stick-right");
    await gp(page, "setAxis", 0, -0.9);
    await sleep(900);
    const pL = heroPos(await readState(page));
    const fL = await frameShot(page);
    await gp(page, "setAxes", [0, -0.8, null, null]);
    await sleep(650);
    const pU = heroPos(await readState(page));
    await gp(page, "setAxes", [0, 0, null, null]);
    await sleep(350);
    const pN1 = heroPos(await readState(page));
    const fN1 = await frameShot(page);
    await sleep(450);
    const pN2 = heroPos(await readState(page));
    const fN2 = await frameShot(page);

    const diffRight = frameDiffPct(f0, fR);
    const diffLeft = frameDiffPct(fR, fL);
    const ls = { mode: hookPresent && p0 ? "hook-state" : "black-box-pixels", idleNoise: { medianPct: noise.medianPct, thresholdPct: noise.thresholdPct }, positions: { before: p0, stickRight: pR, stickLeft: pL, stickUp: pU, neutral1: pN1, neutral2: pN2 }, pixelDiff: { right: round(diffRight, 3), left: round(diffLeft, 3) } };
    if (hookPresent && p0) {
      const dR = posDist(p0, pR), dL = posDist(pR, pL), dU = posDist(pL, pU);
      const moved = (dR ?? 0) > 0.05 || (dL ?? 0) > 0.05 || (dU ?? 0) > 0.05;
      // 方向：右推后 x 应增大，左推后 x 应减小（若坐标系相反则记录）
      const dxRight = pR && p0 && pR.x !== null && p0.x !== null ? pR.x - p0.x : null;
      const dxLeft = pL && pR && pL.x !== null && pR.x !== null ? pL.x - pR.x : null;
      const drift = posDist(pN1, pN2);
      ls.displacement = { right: round(dR, 3), left: round(dL, 3), up: round(dU, 3) };
      ls.dx = { stickRight: round(dxRight, 3), stickLeft: round(dxLeft, 3) };
      ls.driftAfterNeutral = round(drift, 4);
      ls.directionOk = dxRight !== null && dxLeft !== null ? dxRight > 0.02 && dxLeft < -0.02 : null;
      const movedMag = Math.max(dR ?? 0, dL ?? 0, dU ?? 0);
      // 坐标单位可能是米或像素：漂移阈值取绝对下限与位移量的 3% 中较大者
      const driftLimit = Math.max(0.05, movedMag * 0.03);
      ls.driftLimit = round(driftLimit, 4);
      ls.noDrift = drift !== null ? drift <= driftLimit : null;
      ls.verdict = moved && ls.noDrift !== false ? "PASS" : "REJECT";
      ls.detail = moved ? "左摇杆引起主角位移 " + JSON.stringify(ls.displacement) + "；回中后漂移 " + ls.driftAfterNeutral + (ls.directionOk === false ? "；⚠️ 左右方向与摇杆不一致或未体现" : "") : "左摇杆推动后主角位置无变化";
      if (moved && ls.directionOk === false) ls.warning = "位移存在但左右方向不符合预期，需人工确认坐标系";
    } else {
      const moved = responded(diffRight) || responded(diffLeft);
      const neutralDiff = frameDiffPct(fN1, fN2);
      ls.pixelDiff.neutral = round(neutralDiff, 3);
      ls.verdict = moved ? "PASS" : "REJECT";
      ls.detail = moved
        ? "无状态钩子：左摇杆期间画面变化 " + ls.pixelDiff.right + "% / " + ls.pixelDiff.left + "% 高于静止噪声阈值 " + noise.thresholdPct + "%"
        : "无状态钩子：左摇杆期间画面变化 " + ls.pixelDiff.right + "% / " + ls.pixelDiff.left + "% 未超过静止噪声阈值 " + noise.thresholdPct + "%（手柄无响应或变化不可辨）";
      ls.driftNote = "无钩子时无法直接读取主角坐标；回中后画面变化 " + ls.pixelDiff.neutral + "% vs 静止噪声 " + noise.medianPct + "%，漂移需人工复核";
    }
    actions.leftStickMove = ls;

    // ---------- Right stick aim ----------
    const a0 = extractSignals(await readState(page));
    const fa0 = await frameShot(page);
    await gp(page, "setAxes", [null, null, 0.6, -0.3]);
    await sleep(600);
    const a1 = extractSignals(await readState(page));
    const fa1 = await frameShot(page);
    await gp(page, "setAxes", [null, null, 0, 0]);
    await sleep(400);
    const aimDiff = frameDiffPct(fa0, fa1);
    const aimStateChanged = a0?.aim && a1?.aim ? Math.abs(a0.aim.value - a1.aim.value) > 1e-4 : null;
    actions.rightStickAim = {
      verdict: aimStateChanged === true || responded(aimDiff) ? "PASS" : "INFO",
      required: false,
      aimState: { before: a0?.aim ?? null, during: a1?.aim ?? null },
      pixelDiffPct: round(aimDiff, 3),
      detail: "右摇杆瞄准为辅助观察项，不单独决定手柄总结论；INFO 表示未观察到明显变化，需人工确认视角/准星",
    };

    // ---------- Fire & charge ----------
    const releaseAll = async () => { await gp(page, "reset"); };
    await releaseAll();
    await sleep(200);
    const fireProbe = async (button, holdMs, label) => {
      const before = extractSignals(await readState(page));
      const fb = await frameShot(page);
      await gp(page, "press", button, 1.0);
      const samples = [];
      const t0 = Date.now();
      let mid = null, fmid = null;
      while (Date.now() - t0 < holdMs) {
        await sleep(Math.min(120, holdMs - (Date.now() - t0)));
        const s = extractSignals(await readState(page));
        if (s) samples.push({ t: Date.now() - t0, firing: s.firing?.value ?? null, charging: s.charging?.value ?? null, chargeLevel: s.chargeLevel?.value ?? null, bulletsFired: s.bulletsFired?.value ?? null });
        if (!mid && Date.now() - t0 >= Math.min(holdMs, 300)) { mid = s; fmid = await frameShot(page); }
      }
      const during = extractSignals(await readState(page));
      if (!fmid) fmid = await frameShot(page);
      await saveShot(label);
      await gp(page, "release", button);
      await sleep(350);
      const after = extractSignals(await readState(page));
      const pix = frameDiffPct(fb, fmid);
      const num = (s, k) => (s && s[k] ? s[k].value : null);
      const bool = (s, k) => (s && s[k] ? s[k].value : null);
      const bulletsDelta = num(before, "bulletsFired") !== null && (num(after, "bulletsFired") ?? num(during, "bulletsFired")) !== null ? (num(after, "bulletsFired") ?? num(during, "bulletsFired")) - num(before, "bulletsFired") : null;
      const firingSeen = samples.some((s) => s.firing === true) || bool(during, "firing") === true;
      const chargingSeen = samples.some((s) => s.charging === true || (s.chargeLevel ?? 0) >= 1) || bool(during, "charging") === true;
      const maxCharge = Math.max(samples.reduce((m, s) => Math.max(m, s.chargeLevel ?? 0), 0), during?.chargeLevel?.value ?? 0);
      const stateEvidence = (bulletsDelta !== null && bulletsDelta > 0) || firingSeen || chargingSeen;
      const hasStateSignal = hookPresent && before && (before.bulletsFired || before.firing || before.charging || before.chargeLevel);
      return {
        button, holdMs,
        stateEvidence: hasStateSignal ? stateEvidence : null,
        bulletsDelta, firingSeen, chargingSeen, maxChargeLevel: maxCharge,
        pixelDiffPct: round(pix, 3),
        pixelEvidence: responded(pix),
        samples: samples.slice(0, 12),
      };
    };
    const rtShort = await fireProbe(BTN.RT, 550, "04-rt-charge-lv1");
    await sleep(300);
    const rtLong = await fireProbe(BTN.RT, 1200, "05-rt-charge-lv2");
    await sleep(300);
    const xTap = await fireProbe(BTN.X, 420, "06-x-fire");
    await sleep(200);
    const dodgeBeforeA = extractSignals(await readState(page))?.dodgeCount?.value ?? null;
    const aProbe = await fireProbe(BTN.A, 300, "07-a-probe");
    const dodgeAfterA = extractSignals(await readState(page))?.dodgeCount?.value ?? null;
    const passOf = (p) => (p.stateEvidence !== null ? p.stateEvidence : p.pixelEvidence);
    const firePass = passOf(rtShort) || passOf(rtLong) || passOf(xTap);
    actions.fireOrCharge = {
      verdict: firePass ? "PASS" : "REJECT",
      mode: hookPresent ? "hook-state (若钩子缺少开火字段则回退像素)" : "black-box-pixels",
      RT_hold_550ms_Lv1: rtShort,
      RT_hold_1200ms_Lv2: rtLong,
      X: xTap,
      A_fallbackProbe: { ...aProbe, dodgeCountBefore: dodgeBeforeA, dodgeCountAfter: dodgeAfterA, note: "圣经规定 A=闪避；此处仅记录 A 是否触发开火，不计入合格条件" },
      chargeLevelObserved: { lv1Hold: rtShort.maxChargeLevel, lv2Hold: rtLong.maxChargeLevel },
      detail: firePass ? "RT 或 X 触发了开火/蓄力响应" : "RT(550ms/1200ms) 与 X 均未观察到开火/蓄力响应",
    };
    if (rtLong.stateEvidence !== null && rtLong.maxChargeLevel < 2 && rtLong.chargingSeen) actions.fireOrCharge.warning = "长按 1200ms 未观察到 chargeLevel≥2，蓄力等级需人工确认";

    // ---------- generic button action ----------
    const buttonAction = async (candidates, counterKey, activeKey, label, cooldownMs) => {
      const probes = [];
      for (const [name, idx] of candidates) {
        await releaseAll();
        await sleep(cooldownMs);
        const before = extractSignals(await readState(page));
        const fb = await frameShot(page);
        const domB = await domSnapshot(page);
        await gp(page, "press", idx, 1.0);
        await sleep(140);
        const during = extractSignals(await readState(page));
        const fd = await frameShot(page);
        await gp(page, "release", idx);
        await sleep(260);
        const after = extractSignals(await readState(page));
        await saveShot(label + "-" + name.toLowerCase());
        const val = (s) => (s && s[counterKey] ? s[counterKey].value : null);
        const act = (s) => (s && s[activeKey] ? s[activeKey].value : null);
        const delta = val(before) !== null && (val(after) ?? val(during)) !== null ? (val(after) ?? val(during)) - val(before) : null;
        const activeSeen = act(during) === true || act(after) === true;
        const hasSignal = hookPresent && before && (before[counterKey] || before[activeKey]);
        const pix = frameDiffPct(fb, fd);
        const domChanged = domB.text !== (await domSnapshot(page)).text;
        const stateEvidence = hasSignal ? (delta !== null && delta > 0) || activeSeen : null;
        const ok = stateEvidence !== null ? stateEvidence : responded(pix);
        probes.push({ button: name, index: idx, counterDelta: delta, activeSeen, stateEvidence, pixelDiffPct: round(pix, 3), pixelEvidence: responded(pix), domTextChanged: domChanged, responded: ok });
        if (ok) break;
      }
      return probes;
    };

    const meleeProbes = await buttonAction([["RB", BTN.RB], ["Y", BTN.Y]], "meleeCount", "meleeActive", "08-melee", 900);
    actions.melee = { verdict: meleeProbes.some((p) => p.responded) ? "PASS" : "REJECT", probes: meleeProbes, detail: meleeProbes.some((p) => p.responded) ? "近战键有响应: " + meleeProbes.filter((p) => p.responded).map((p) => p.button).join(",") : "RB 与 Y 均未观察到近战响应" };

    const dodgeProbes = await buttonAction([["LB", BTN.LB], ["A", BTN.A]], "dodgeCount", "dodgeActive", "09-dodge", 1000);
    actions.dodge = { verdict: dodgeProbes.some((p) => p.responded) ? "PASS" : "REJECT", probes: dodgeProbes, detail: dodgeProbes.some((p) => p.responded) ? "闪避键有响应: " + dodgeProbes.filter((p) => p.responded).map((p) => p.button).join(",") : "LB 与 A 均未观察到闪避响应" };

    // bomb: bombs count decreases or bombActive
    const bombProbes = [];
    for (const [name, idx] of [["B", BTN.B], ["LT", BTN.LT]]) {
      await releaseAll();
      await sleep(600);
      const before = extractSignals(await readState(page));
      const fb = await frameShot(page);
      await gp(page, "press", idx, 1.0);
      await sleep(160);
      const during = extractSignals(await readState(page));
      await gp(page, "release", idx);
      await sleep(420);
      const fd = await frameShot(page);
      const after = extractSignals(await readState(page));
      await saveShot("10-bomb-" + name.toLowerCase());
      const val = (s) => (s && s.bombs ? s.bombs.value : null);
      const delta = val(before) !== null && (val(after) ?? val(during)) !== null ? (val(after) ?? val(during)) - val(before) : null;
      const activeSeen = during?.bombActive?.value === true || after?.bombActive?.value === true;
      const hasSignal = hookPresent && before && (before.bombs || before.bombActive);
      const pix = frameDiffPct(fb, fd);
      const stateEvidence = hasSignal ? (delta !== null && delta < 0) || activeSeen : null;
      const ok = stateEvidence !== null ? stateEvidence : responded(pix);
      bombProbes.push({ button: name, index: idx, bombsBefore: val(before), bombsAfter: val(after) ?? val(during), bombsDelta: delta, bombActiveSeen: activeSeen, stateEvidence, pixelDiffPct: round(pix, 3), pixelEvidence: responded(pix), responded: ok });
      if (ok) break;
    }
    actions.bomb = { verdict: bombProbes.some((p) => p.responded) ? "PASS" : "REJECT", probes: bombProbes, detail: bombProbes.some((p) => p.responded) ? "保险键有响应: " + bombProbes.filter((p) => p.responded).map((p) => p.button).join(",") : "B 与 LT 均未观察到保险大招响应" };

    // ---------- Pause ----------
    await releaseAll();
    await sleep(400);
    const pauseRead = async () => {
      const s = extractSignals(await readState(page));
      const dom = await domSnapshot(page);
      const domPaused = PAUSE_RE.test(dom.text) || /(^|\s|-)(paused|pause-overlay|pause-menu|is-paused)(\s|$|-)/i.test(dom.classes + " " + dom.bodyClass);
      const statePaused = s?.paused ? s.paused.value : s?.screen && /pause/i.test(s.screen.value) ? true : null;
      return { statePaused, domPaused, screen: s?.screen?.value ?? null, frame: await frameShot(page) };
    };
    const pz0 = await pauseRead();
    await gp(page, "press", BTN.START, 1);
    await sleep(120);
    await gp(page, "release", BTN.START);
    await sleep(700);
    const pz1 = await pauseRead();
    await saveShot("11-pause");
    await gp(page, "press", BTN.START, 1);
    await sleep(120);
    await gp(page, "release", BTN.START);
    await sleep(700);
    const pz2 = await pauseRead();
    await saveShot("12-resume");
    const pauseDiff = frameDiffPct(pz0.frame, pz1.frame);
    const resumeDiff = frameDiffPct(pz1.frame, pz2.frame);
    const backDiff = frameDiffPct(pz0.frame, pz2.frame);
    let pauseMode, pausedOk, resumedOk;
    if (pz0.statePaused !== null || pz1.statePaused !== null) {
      pauseMode = "hook-state";
      pausedOk = pz1.statePaused === true && pz0.statePaused !== true;
      resumedOk = pz2.statePaused === false;
    } else if (pz1.domPaused && !pz0.domPaused) {
      pauseMode = "dom-overlay";
      pausedOk = true;
      resumedOk = !pz2.domPaused;
    } else {
      pauseMode = "black-box-pixels";
      // 暂停通常冻结画面并叠加遮罩：进入暂停画面明显变化，恢复后画面接近暂停前或继续运动
      pausedOk = responded(pauseDiff);
      resumedOk = pausedOk && (responded(resumeDiff) || (backDiff !== null && backDiff < pauseDiff));
    }
    actions.pauseToggle = {
      verdict: pausedOk && resumedOk ? "PASS" : "REJECT",
      mode: pauseMode,
      before: { statePaused: pz0.statePaused, domPaused: pz0.domPaused, screen: pz0.screen },
      afterStart1: { statePaused: pz1.statePaused, domPaused: pz1.domPaused, screen: pz1.screen },
      afterStart2: { statePaused: pz2.statePaused, domPaused: pz2.domPaused, screen: pz2.screen },
      pixelDiff: { enterPausePct: round(pauseDiff, 3), resumePct: round(resumeDiff, 3), beforeVsResumedPct: round(backDiff, 3), thresholdPct: noise.thresholdPct },
      detail: pausedOk && resumedOk ? "Start 暂停并再次按下恢复（" + pauseMode + "）" : "Start 未能确认暂停/恢复切换（" + pauseMode + "）：paused=" + pausedOk + ", resumed=" + resumedOk,
    };
  } catch (e) {
    fatal = String(e && e.message ? e.message : e);
  }
  await page.close().catch(() => {});
  if (ownBrowser) await browser.close().catch(() => {});

  const required = ["connected", "leftStickMove", "fireOrCharge", "melee", "dodge", "bomb", "pauseToggle", "uiPromptSwitch"];
  for (const k of required) if (!actions[k]) actions[k] = { verdict: "REJECT", detail: "未执行" + (fatal ? "：" + fatal : "") };
  const failed = required.filter((k) => actions[k].verdict !== "PASS");
  const verdict = failed.length ? "REJECT" : "PASS";
  return {
    module: "virtual-gamepad-regression",
    version: VG_VERSION,
    url,
    startedAt: localTimeString(startedAt),
    finishedAt: localTimeString(),
    hookStateAvailable: hookPresent,
    mappingNotes: GAMEPAD_MAPPING_NOTES,
    navigationTrace: trace,
    actions,
    summary: Object.fromEntries(Object.entries(actions).map(([k, v]) => [k, v.verdict])),
    failedChecks: failed,
    verdict,
    pageErrors: errors,
    screenshots: shots,
    fatal,
    caveat: hookPresent ? null : "页面未暴露 window.__XIYOU_QA__.getState()，动作响应依据画面像素差异（相对静止噪声）与 DOM 文本/类名判定；动态背景强烈或动作特效微弱时可能误判，需结合 gamepad-*.png 人工复核。",
  };
}

// =====================================================================
// Browser helpers (standalone)
// =====================================================================
async function loadPuppeteer() {
  const bases = [path.join(__dirname, "package.json"), path.join(process.cwd(), "package.json"), "/workspace/package.json"];
  for (const base of bases) {
    const req = createRequire(base);
    for (const name of ["puppeteer-core", "puppeteer"]) {
      try {
        const mod = await import(new URL("file://" + req.resolve(name)).href);
        const p = mod.default ?? mod;
        if (p && typeof p.launch === "function") return p;
      } catch {}
    }
  }
  throw new Error("找不到 puppeteer-core，请在 /workspace 执行 npm install puppeteer-core");
}

export function detectChrome(override) {
  if (override) return fs.existsSync(override) ? override : null;
  const list = [process.env.PUPPETEER_EXECUTABLE_PATH, process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"].filter(Boolean);
  for (const p of list) {
    try { fs.accessSync(p, fs.constants.X_OK); return p; } catch {}
  }
  return null;
}

// =====================================================================
// Reports
// =====================================================================
export function renderVisualGamepadMarkdown(rep) {
  const L = [];
  const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
  L.push("# 《西游之刃》虚拟手柄回归 + 截图像素体检报告");
  L.push("");
  L.push("- 生成时间：" + (rep.generatedAt || localTimeString()));
  L.push("- 总结论：**" + rep.verdict + "**");
  if (rep.url) L.push("- 被测 URL：" + rep.url);
  L.push("");
  const g = rep.gamepadAudit;
  if (g) {
    L.push("## 一、虚拟手柄（Gamepad API）黑盒回归");
    L.push("");
    L.push("- 手柄结论：**" + g.verdict + "**" + (g.failedChecks?.length ? "（未通过：" + g.failedChecks.join(", ") + "）" : ""));
    L.push("- 状态钩子 window.__XIYOU_QA__.getState()：" + (g.hookStateAvailable ? "可用（按状态变化判定）" : "不可用（按画面像素差异 + DOM 判定）"));
    if (g.fatal) L.push("- 异常：" + esc(g.fatal));
    L.push("");
    L.push("| 动作 | 判定 | 依据 |");
    L.push("| --- | :---: | --- |");
    for (const [k, v] of Object.entries(g.actions || {})) L.push("| " + k + (v.required === false ? "（辅助）" : "") + " | " + v.verdict + " | " + esc(v.detail || v.evidence || "") + " |");
    L.push("");
    L.push("映射说明：");
    for (const n of g.mappingNotes || []) L.push("- " + n);
    if (g.caveat) L.push("- ⚠️ " + g.caveat);
    if (g.pageErrors?.length) {
      L.push("- 页面错误 " + g.pageErrors.length + " 条：" + g.pageErrors.slice(0, 5).map((e) => esc(e.message)).join("；"));
    }
    L.push("");
  }
  const v = rep.visualAudit;
  if (v) {
    L.push("## 二、截图像素级视觉体检");
    L.push("");
    L.push("- 视觉结论：**" + v.verdict + "**（" + v.frameCount + " 帧；REJECT: " + (v.rejectedFrames.join(", ") || "无") + "；WARN: " + (v.warnFrames.join(", ") || "无") + "）");
    L.push("");
    L.push("| 文件 | 角色 | 判定 | 均值亮度 | 亮度标准差 | 非黑占比 | 死黑% | 过曝白% | p5/p50/p95 | 中心遮挡 | 最大异常纯色区% | 弹幕可读性 | 弹幕候选px | 局部对比ΔL |");
    L.push("| --- | --- | :---: | ---: | ---: | ---: | ---: | ---: | --- | :---: | ---: | --- | ---: | ---: |");
    for (const f of v.frames) {
      const e = f.exposure || {};
      const o = f.centerOcclusion;
      const b = f.bullets;
      L.push("| " + f.file + " | " + f.role + " | " + f.verdict + " | " + (e.meanLuma ?? "—") + " | " + (e.lumaStdDev ?? "—") + " | " + (e.nonBlackRatioPct ?? "—") + "% | " + (e.clippedBlackPct ?? "—") + "% | " + (e.clippedWhitePct ?? "—") + "% | " + [e.p5, e.p50, e.p95].join("/") + " | " + (o ? (o.abnormalCenterOcclusion ? "是" : "否") : "不适用") + " | " + (o ? o.largestAbnormalRegionPct : "—") + " | " + (b ? b.readability : "不适用") + " | " + (b ? b.bulletCandidatePixels : "—") + " | " + (b ? b.avgLocalContrast ?? "—" : "—") + " |");
    }
    L.push("");
    for (const f of v.frames) {
      const lines = [...(f.issues || []).map((i) => "- [" + i.severity + "][" + i.id + "] " + i.message), ...(f.warnings || []).map((i) => "- [WARN][" + i.severity + "][" + i.id + "] " + i.message), ...(f.info || []).map((i) => "- [INFO] " + i)];
      if (lines.length) {
        L.push("**" + f.file + "**");
        L.push(...lines);
        L.push("");
      }
    }
    L.push("- " + v.note);
    L.push("");
  }
  return L.join("\n");
}

export function combineVerdicts(...vs) {
  const list = vs.filter(Boolean);
  if (!list.length) return "SKIPPED";
  if (list.includes("REJECT")) return "REJECT";
  if (list.includes("WARN")) return "WARN";
  return "PASS";
}

export function writeVisualGamepadReport(outDir, rep) {
  fs.mkdirSync(outDir, { recursive: true });
  const json = path.join(outDir, "visual-gamepad-report.json");
  const md = path.join(outDir, "visual-gamepad-report.md");
  fs.writeFileSync(json, JSON.stringify(rep, null, 2));
  fs.writeFileSync(md, renderVisualGamepadMarkdown(rep));
  return { json, md };
}

// =====================================================================
// Standalone CLI
// =====================================================================
const USAGE = [
  "《西游之刃》虚拟手柄回归 + 截图像素体检 v" + VG_VERSION,
  "",
  "用法:",
  "  node /workspace/xiyou-qa-visual-gamepad.mjs --url <URL> [--images-dir <dir>] [--out-dir <dir>] [--strict-exit]",
  "  node /workspace/xiyou-qa-visual-gamepad.mjs --images-dir <dir> [--out-dir <dir>] [--strict-exit]",
  "",
  "  --url <url>         运行虚拟手柄回归，并截取关键帧做像素体检（若同时给 --images-dir，则体检该目录）",
  "  --images-dir <dir>  仅离线分析目录内 PNG（不启动 Chrome），或与 --url 联用",
  "  --out-dir <dir>     输出目录（默认 /workspace/qa-reports/visual-gamepad-<时间>）",
  "  --executable <path> Chrome 路径",
  "  --strict-exit       结论 REJECT 时退出码 3",
  "",
].join("\n");

async function cli(argv) {
  const opts = { url: null, imagesDir: null, outDir: null, strictExit: false, executable: null, help: false };
  const errors = [];
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    let inline = null;
    if (a.startsWith("--") && a.includes("=")) { const k = a.indexOf("="); inline = a.slice(k + 1); a = a.slice(0, k); }
    const next = () => (inline !== null ? inline : i + 1 < argv.length ? argv[++i] : (errors.push(a + " 缺少参数值"), null));
    if (a === "--url") opts.url = next();
    else if (a === "--images-dir") opts.imagesDir = next();
    else if (a === "--out-dir") opts.outDir = next();
    else if (a === "--executable") opts.executable = next();
    else if (a === "--strict-exit") opts.strictExit = true;
    else if (a === "-h" || a === "--help") opts.help = true;
    else if (!a.startsWith("-") && !opts.url) opts.url = a;
    else errors.push("未知参数: " + a);
  }
  if (opts.help) { process.stdout.write(USAGE); return 0; }
  if (!opts.url && !opts.imagesDir) errors.push("至少需要 --url 或 --images-dir");
  if (errors.length) { console.error(errors.join("\n") + "\n\n" + USAGE); return 2; }
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const outDir = path.resolve(opts.outDir || path.join("/workspace/qa-reports", "visual-gamepad-" + stamp));
  fs.mkdirSync(outDir, { recursive: true });
  const rep = { tool: "xiyou-qa-visual-gamepad", version: VG_VERSION, generatedAt: localTimeString(), url: opts.url, outDir, gamepadAudit: null, visualAudit: null };
  if (opts.url) {
    let url = opts.url;
    if (!/^(https?|file):\/\//i.test(url) && fs.existsSync(url)) url = "file://" + path.resolve(url);
    rep.url = url;
    console.log("[vg] 虚拟手柄回归 " + url);
    rep.gamepadAudit = await runGamepadRegression({ url, outDir, executablePath: opts.executable });
    console.log("[vg] 手柄结论 " + rep.gamepadAudit.verdict + " " + JSON.stringify(rep.gamepadAudit.summary));
  }
  if (opts.imagesDir) {
    rep.visualAudit = analyzeScreenshots(opts.imagesDir);
  } else if (opts.url) {
    // 截取当前页面关键帧：直接打开 URL 截标题帧，并纳入手柄回归截图
    const frames = (rep.gamepadAudit?.screenshots || []).filter((f) => fs.existsSync(f));
    rep.visualAudit = analyzeScreenshots(frames, { roleMap: Object.fromEntries(frames.map((f) => [path.basename(f), /gameplay|stick|charge|fire|melee|dodge|bomb/.test(path.basename(f)) ? "gameplay" : /pause/.test(path.basename(f)) ? "other" : "other"])) });
    rep.visualAudit.source = "手柄回归过程截图（非 runner 的 6 张标准关键帧）";
  }
  if (rep.visualAudit) console.log("[vg] 视觉结论 " + rep.visualAudit.verdict + " REJECT=" + rep.visualAudit.rejectedFrames.join(",") + " WARN=" + rep.visualAudit.warnFrames.join(","));
  rep.verdict = combineVerdicts(rep.gamepadAudit?.verdict, rep.visualAudit ? (rep.visualAudit.verdict === "WARN" ? "WARN" : rep.visualAudit.verdict) : null);
  const files = writeVisualGamepadReport(outDir, rep);
  console.log("[vg] 报告 " + files.md + " | 总结论 " + rep.verdict);
  if (opts.strictExit && rep.verdict === "REJECT") return 3;
  return 0;
}

const isMain = (() => {
  try {
    return process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);
  } catch {
    return false;
  }
})();
if (isMain) {
  cli(process.argv.slice(2)).then((c) => { process.exitCode = c; }).catch((e) => { console.error("[vg] 失败:", e && e.stack ? e.stack : e); process.exitCode = 1; });
}
