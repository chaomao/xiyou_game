# code/ 同步说明（GitHub 镜像）

> 下面「西游之刃」一节起，是 Origin 工程自带的 `README.md` 原文。本节是同步到 GitHub 时补的说明。

- **来源**：Origin 仓库 `mao-chao/tmp-31c41830d7e01275`，分支 `cursor/xiyou-web-m1-690d`，提交 `d87b1d08e3441f9d57b739b0d623897e422d90f8`（AAA 视觉精修：四主角、火焰山场景、牛魔王三阶段与弹幕对比度、妖兵合批）。上一版为 `462e9991`。
- **内容**：第一关「火焰山」网页版可玩精华段（M1 部分交付）。按 2026-12-28 用户新口径，只做网页版，不做 Windows `.exe`。`build/win/` 下的 Windows 壳源码是旧范围留下的文本文件，原样保留，不作为交付项。
- **同步时间**：2026-12-28 约 20:30（UTC+8）。
- **本轮新增文本工具**：`src/actor/foe-batch.js` 与 15 个 `tools/capture-*.mjs`、`tools/diag-*.mjs`、`tools/preview-*.mjs` 截图/诊断脚本。研发自测见 `qa/reports/m1-polish-qa-report.json`（控制台 0 报错，Boss P3 draw calls 74）。

## 运行网页版

```bash
cd code
npm install
npm run dev
```

浏览器打开 `http://127.0.0.1:5400/`。

离线网页成品：

```bash
npm run build
python3 -m http.server 5455 --bind 127.0.0.1 --directory dist
```

## 未同步的二进制文件

GitHub 写入接口只能写文本，下面 29 个二进制文件（字体、PNG、ICO）没有进入本仓库，仍在 Origin 上述提交里。**缺字体和图片时页面仍能启动，但字体会退回系统字体，头像、标题图、水墨遮罩和图标会缺失或 404。** 要完整复现，请从 Origin 取回这些文件，或用 `art/ASSETS_MANIFEST.md` 登记的同源素材补齐。

- `assets/fonts/Cinzel-Subset.woff2 (9,508)`
- `assets/fonts/MaShanZheng-Subset.woff2 (129,548)`
- `assets/fonts/NotoSansSC-Medium.woff2 (135,468)`
- `assets/fonts/NotoSerifSC-Bold.woff2 (195,248)`
- `assets/fonts/ZCOOLXiaoWei-Subset.woff2 (113,220)`
- `assets/icon.png (128,262)`
- `assets/icons/app-icon-256.png (128,262)`
- `assets/icons/app.ico (181,900)`
- `assets/icons/favicon-32.png (2,635)`
- `assets/icons/favicon-64.png (9,200)`
- `assets/icons/favicon.ico (181,900)`
- `assets/portraits/portrait-bailongma.png (192,178)`
- `assets/portraits/portrait-bajie.png (205,117)`
- `assets/portraits/portrait-shaseng.png (215,614)`
- `assets/portraits/portrait-wukong.png (217,455)`
- `assets/title-keyart.png (1,401,098)`
- `assets/ui/ink-brush-reveal.png (38,450)`
- `assets/ui/ink-mask-banner.png (35,694)`
- `assets/ui/ink-mask-edge.png (1,024)`
- `assets/ui/ink-mask-panel.png (22,757)`
- `assets/ui/ink-mask-seal.png (12,713)`
- `build/win/icon.ico (181,900)`
- `build/win/icon.png (128,262)`
- `favicon.ico (181,900)`
- `icons/app-icon-256.png (128,262)`
- `icons/app.ico (181,900)`
- `icons/favicon-32.png (2,635)`
- `icons/favicon-64.png (9,200)`
- `icons/favicon.ico (181,900)`

已同步的文本文件共 59 个（含本说明覆盖前的工程 README），相对路径与 Origin 一致。`package-lock.json` 约 47 KB，已同步。

---

# 西游之刃

全 3D 自由飞行射击（《烛龙》式电影镜头与国风光影）× 彩京《战国之刃》街机内核。标杆关：**火焰山 · 熔岩云海**。

本轮交付是**网页版可玩精华片段**：标题、选人、四主角、火焰山飞行战斗、蓄力、保险、牛魔王三阶段。按当前确认，只做网页版，不做 Windows `.exe`。

## 打开网页版

开发预览：

```bash
npm install
npm run dev
```

浏览器打开 `http://127.0.0.1:5400/`。

离线网页成品：

```bash
npm run build
```

产物在 `dist/` 与 `release/site/`。用任意静态服务器打开该目录即可，例如：

```bash
python3 -m http.server 5455 --bind 127.0.0.1 --directory dist
```

页面、字体、头像、图标都走相对路径，不依赖外部 CDN。`favicon.ico`、`icons/favicon-32.png`、`icons/favicon-64.png` 随包发布。

## 本版已实现

- 标题、选人、四主角：孙悟空、猪八戒、沙和尚、白龙马
- 火焰山熔岩云海飞行、敌弹三层识别、擦弹、蓄力、近战、闪避、保险
- 残机 / 元神生存、莲灯、结算评级
- 牛魔王三阶段与部位破坏入口
- `window.__XIYOU_QA__` 调试接口

## 已知未完成

- 四主角、牛魔王、妖兵仍是程序几何拼装，造型偏粗糙。美术精修规范已同步，留待下一轮，不阻塞本版交付。
- 第三阶段吐息预警带仍会罩住白牛正面，弹幕可读性一般。
- 本机无独显，SwiftShader 下 1080p 实测远低于 60 FPS；`qa-report.json` 记录了 DPR 1 与 1.5 的帧耗时。
- 27 条必查清单里，仍有若干项缺少逐帧或结算页专项证据，需在后续轮次继续闭环。

## 运行

```bash
npm install
npm run dev          # http://127.0.0.1:5400/
npm run build        # dist/ 网页成品（同时写入 release/site）
npm run qa           # Puppeteer 流程、帧率、截图
```

调试参数：`?dev` 由 `G.run(n)` 推进；`?ch=select` / `?ch=play&hero=wukong`。

页面全局：`W` 世界，`G` 调试手柄（`G.run` `G.qa.*` `G.info` `G.perf`）。

## 操作

| 动作 | 键鼠 | 手柄 |
| --- | --- | --- |
| 移动 | WASD，R/F 升降 | 左摇杆 |
| 瞄准 | 鼠标 | 右摇杆 |
| 射击 / 蓄力 | 左键（按住 ≥0.45s / ≥1.1s） | RT / X |
| 近战 | 右键 | RB / Y |
| 闪避 | Shift / Space | LB / A |
| 保险 | Q / E / U / X | B / X / LT |
| 暂停 | Esc / P | Start |

中弹核心半径 **0.38m**（发光元神），擦弹圈 **1.8m**。残机默认 3。Lv2 及以上中弹或撞身降 1 级火力并掉落可回收灵珠，不扣残机；降级后无敌 1.0s。Lv1 中弹扣 1 残机并原地复活，复活无敌 2.0s，火力保持 Lv1。残机为 0 时再于 Lv1 中弹才阵亡。八戒护体成功时不降级、不扣残机。HUD 称残机与元神，莲灯数等于火力等级减 1。

标准敌弹判定半径取 L1 内核乘 0.8：`0.55 × 0.30 × 0.8 = 0.132m`。Boss 招式弹使用手册给出的绝对判定半径 0.26m / 0.35m，算法仍是该弹自己的判定，不把色晕外圈算进内核。

飞行阻尼使用帧率无关指数平滑 `v = vTarget + (v - vTarget) * exp(-lambda * dt)`。松手后目标回到巡航速度，lambda = 26，0.12s 内操控速度降到松手前的 5% 以下。沙僧按住时 lambda = 18，其余主角 14，松手同样用 26。关卡走廊仍以 6 m/s 推进。标杆关不设独立聚焦键，也不做低速聚焦；Shift / Space 只闪避，LT 只放保险。

低画质按固定顺序降级：DPR 上限 1.0，MSAA 4 降到 0，云卡片 72 降到 40 且 FBM 4 层降到 3 层，关闭径向模糊与面板 backdrop-filter，前景火星减半。Bloom 与 ACES 保持开启。

暂停菜单可分别调节主音量、配乐、音效、界面与环境，设置会保存在本地。

## 目录

- `src/gfx` HDR、GGX PBR、阴影、Bloom、ACES 调色
- `src/world` 火焰山四层纵深：火星、体积云、古建熔岩瀑、远山
- `src/actor` 四主角与牛魔王三阶段
- `src/game` 飞行、弹幕、部位破坏、Rank
- `tools` 开发服务、网页打包、QA
