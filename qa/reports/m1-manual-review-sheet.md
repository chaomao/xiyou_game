# 《西游之刃·火焰山标杆关》第一版人工终审底稿
## M1 Manual Review Sheet · 独立质检与审查官

- 底稿编制：2026-12-27（America/Los_Angeles，PT）
- 依据文件（逐一核对过编号、字段与文件名）：
  - 27 条必查：`/workspace/qa-reports/m1-must-check.md`
  - 总控脚本：`/workspace/xiyou-qa-all.mjs`（v1.0.0，决定 `qa-master-report.json` 的字段）
  - 子工具：`/workspace/xiyou-qa-runner.mjs`、`/workspace/xiyou-qa-visual-gamepad.mjs`、`/workspace/xiyou-exe-audit.mjs`
  - 圣经：`/workspace/xiyou-blade-bible.md`（四主角 §二、12 条红线 §四）
  - 骨骼：`/workspace/xiyou-art/hero-3d-rig-and-animation-spec.md`（§0 锁定常量、§1.1 节点树、§2 专属骨架、§3.4 次级动态）
  - 边缘光：`/workspace/xiyou-art/vfx-shader-and-bullet-spec.md` §3.4 inkRim 参数表
  - 视觉锚点：`/workspace/xiyou-art/visual-review-rubric.md`
- 本底稿是填写用的审查表，不是通过结论。第一版落地前，所有勾选栏保持空白。

---

## 顶部审查元数据

| 字段 | 填写 |
|---|---|
| 审查轮次 Round # | R____ |
| Commit / Build 版本 | |
| 可玩 URL（`--url`） | |
| 发布根目录（`--root`） | |
| 研发提交截图目录（`--artifacts-dir`） | |
| 总报告目录（Master Report Path，`--out-dir`） | |
| `qa-master-report.json` 路径 | `<out-dir>/qa-master-report.json` |
| 总控 `overallVerdict`（只可能是 `REJECT` 或 `PENDING_MANUAL_REVIEW`） | |
| 审查人 | 独立质检与审查官 |
| 审查时间（PT，America/Los_Angeles） | ____-__-__ __:__ PT |
| 是否带 `--require-exe`、`--fps-seconds 60`、`--restarts 3` | ☐ 是　☐ 否（否 → 红线 #5 / #12 不得判 PASS） |

推荐命令（第一版落地后先跑，再填本底稿）：

```bash
node /workspace/xiyou-qa-all.mjs --url <可玩URL> --root <发布根目录> --artifacts-dir <研发截图目录> \
  --require-exe --fps-seconds 60 --restarts 3 --out-dir /workspace/qa-reports/master-m1-r<轮次>
```

### 零跳过铁律

**本底稿内 12 条红线（#1–#12）+ 27 条必查项（P0-1~P0-5、M1-FAV-01、M1-P1-01~13、M1-P2-01~08）+ 3D 主角精致度专项（4 种失败模式 × 4 名主角 × 选人/战斗两个视角），每一条都必须改到 PASS 闭环，不得跳过、不得豁免、不得以「P2 可延后」「下轮精修」「后续再修」「降级豁免」结案。**

填写规则：

1. 勾选栏只允许 `PASS` 或 `REJECT`。空白、`N/A`、`待定`、`部分通过` 一律按 **未闭环 = REJECT** 计。
2. 证据缺失（没有截图、日志、JSON 字段、录屏或源码定位）的条目，即使看起来正常，也记 `REJECT`。
3. 自动化给出的 `AUTO_PASS` 只是局部证据，**不等于人工 PASS**。总控永不自动给出最终 PASS（`verdictRule` 原文：最终 PASS 须人工审阅 `contact-sheet.png`、研发截图并实机试玩，且 27 条全部闭环）。
4. 自动化给出 `AUTO_REJECT` 的条目，人工不得改判 PASS，除非附上推翻该自动结论的可复现证据，并写明理由。
5. 每一条 `REJECT` 必须在第四节开一张缺陷工单，工单号回填到「实测记录与缺陷号」栏。
6. 整版 PASS 条件：12 红线 + 27 必查 + 3D 专项全部 PASS，且回归追踪表中没有任何未关闭工单。

### 证据路径约定（全部相对 `<out-dir>`，即总报告目录）

| 产物 | 路径 | 来源 |
|---|---|---|
| 总报告 | `qa-master-report.json` / `qa-master-report.md` | `xiyou-qa-all.mjs` |
| 运行时报告 | `runtime/qa-report.json` / `runtime/qa-report.md` | runner |
| 运行时日志 | `runtime/console-log.txt` | runner |
| 6 张关键帧 | `runtime/01-title.png`、`runtime/02-character-select.png`、`runtime/03-gameplay.png`、`runtime/04-charge-melee.png`、`runtime/05-bomb-ult.png`、`runtime/06-boss-stage.png` | runner |
| 拼图 | `runtime/contact-sheet.png` | runner |
| 手柄截图 | `runtime/gamepad-00-before-connect.png`、`gamepad-01-gameplay-before-connect.png`、`gamepad-02-after-connect.png`、`gamepad-03-left-stick-right.png`、`gamepad-04-rt-charge-lv1.png`、`gamepad-05-rt-charge-lv2.png`、`gamepad-06-x-fire.png`、`gamepad-07-a-probe.png`、`gamepad-08-melee-rb.png` / `gamepad-08-melee-y.png`、`gamepad-09-dodge-lb.png` / `gamepad-09-dodge-a.png`、`gamepad-10-bomb-b.png` / `gamepad-10-bomb-lt.png`、`gamepad-11-pause.png`、`gamepad-12-resume.png` | runner 内嵌的虚拟手柄回归（写入 runner 的 `--out-dir`，即 `runtime/`） |
| 离线/exe 审计 | `exe-audit/exe-audit-report.json` / `exe-audit/exe-audit-report.md` | exe-audit |
| 研发截图像素体检 | `artifacts-visual/visual-gamepad-report.json` / `.md` | visual-gamepad `--images-dir` |
| 子工具日志 | `logs/runtime-runner.stdout.log`、`logs/runtime-runner.stderr.log`、`logs/exe-audit.*.log`、`logs/artifacts-visual.*.log` | 总控 |

### `qa-master-report.json` 字段速查（按 `xiyou-qa-all.mjs` 源码核对）

> 注意：总报告**没有**顶层 `summary` 字段，也**没有** `m1Items` 字段；子工具键**不是** `subTools.runtime`。按下表实际字段查找。

| 要看的内容 | 实际 JSON 路径 |
|---|---|
| 总结论 | `overallVerdict`（`REJECT` / `PENDING_MANUAL_REVIEW`） |
| 输入参数 | `inputs.url`、`inputs.root`、`inputs.artifactsDir`、`inputs.requireExe`、`inputs.fpsSeconds`、`inputs.restarts`、`inputs.skipGamepad`、`inputs.skipVisual` |
| 计数 | `counts.automatedSuite.{AUTO_PASS,AUTO_REJECT,PENDING_MANUAL_REVIEW,SKIPPED,total}`，`counts.m1MustCheck.*`，`counts.redlines.*` |
| 子工具执行 | `subTools.runner`、`subTools.exe`、`subTools.artifacts`，各自含 `exitCode`、`jsonPath`、`jsonLoaded`、`toolError`、`stdoutLog`、`stderrLog`、`verdict`（仅在提供了对应输入时存在该键） |
| 子工具异常 | `toolErrors[]` |
| 27 条解析完整性 | `m1Source.parsedCount`（应为 27）、`m1Source.missingIds`、`m1Source.extraIds`（都应为空数组） |
| 自动化套件逐项 | `automatedSuite[]`：`source`（`orchestrator` / `runtime` / `exe-audit` / `artifacts-visual`）、`id`、`name`、`status`、`detail` |
| 27 条必查 | `m1MustCheck[]`：`id`、`severity`、`title`、`section`、`parsed`、`status`、`evidence[]`、`rule` |
| 12 条红线 | `redlines[]`：`id`（`#1`…`#12`，另有 `VIS-PIX`）、`name`、`status`、`basis` |
| 运行时证据 | `evidence.runtime.automatedVerdict`、`evidence.runtime.errorCounts`、`evidence.runtime.fps.{avgFps,onePercentLowFps,stutterSpikesOver50ms,requestedSeconds,softwareRenderer,renderer}`、`evidence.runtime.contactSheet`、`evidence.runtime.screenshots[]`、`evidence.runtime.visualVerdict`、`evidence.runtime.gamepadVerdict`、`evidence.runtime.debugHooks` |
| 离线审计证据 | `evidence.exeAudit.verdict`、`evidence.exeAudit.counts`、`evidence.exeAudit.target`、`evidence.exeAudit.findings[]`、`evidence.exeAudit.faviconStatic.{checked,problems,notes,declared,hasFaviconIco}` |
| 研发截图证据 | `evidence.artifactsVisual.{verdict,frameCount,rejectedFrames,warnFrames,frames[]}`，`frames[]` 含 `file`、`role`、`verdict`、`issues`、`warnings` |
| 待人工清单 | `manualReviewRequired[]` |

`runtime/qa-report.json` 常用字段：`automatedVerdict`、`checks[]`（`id` / `verdict` / `detail`；id 有 `D3-08`、`D3-01`、`D3-02`、`D3-03`、`D3-09`、`ART-01`、`VIS-PIX`、`D3-07`）、`errors.counts.{uncaughtErrors,consoleErrors,webglWarnings,httpErrors,consoleWarnings}`、`errors.httpErrors[]`、`errors.webglWarnings[]`、`fps.{avgFps,onePercentLowFps,stutterSpikesOver50ms,maxFrameMs,stressStandardMet,softwareRenderer,devicePixelRatio,inputToNextFrameMs}`、`memory.{restarts,cycles,heapLeakSuspected,listenersMonotonicGrowth,nodesMonotonicGrowth,allReloadsWerePageReload,verdict}`、`screenshots[].{file,hookState,dimensions}`、`visualAudit.{verdict,rejectedFrames,warnFrames,frames}`、`gamepadAudit.{verdict,summary,failedChecks,actions,hookStateAvailable,screenshots}`（`summary` 的键：`connected`、`leftStickMove`、`fireOrCharge`、`melee`、`dodge`、`bomb`、`pauseToggle`、`uiPromptSwitch`）、`debugHooks`。

`exe-audit/exe-audit-report.json` 常用字段：`verdict`、`counts.{P0,P1,P2}`、`target.{root,siteDir}`、`checks[]`（`id` / `title` / `level` / `status` / `note`；id 为 `CDN-01`、`PATH-01`、`PATH-02`、`PATH-03`、`PATH-04`、`WEB-01`、`WEB-02`、`WIN-01`、`WIN-02`、`DOC-01`）、`findings[]`（`severity` / `check` / `file` / `line` / `message`）、`executables[]`、`packaging`。

---

## 一、12 条硬性 3A 红线终审勾选表（#1–#12）

红线原文：圣经 §四（L102–L113）。「证据」列中的 JSON 路径，未注明文件名的均指 `<out-dir>/qa-master-report.json`。

| 红线 | 核心要求 | 证据看哪里（截图 / 日志 / qa-master-report 字段 / 源码定位） | 勾选（PASS / REJECT） | 实测记录与缺陷号 |
|---|---|---|---|---|
| #1 | 零白模/塑料感：主角、小怪、Boss、山体、古建具备 PBR 层次（金属度/粗糙度/法线或程序化凹凸 + Rim Light + 自发光），禁止纯色基础几何体与廉价塑料反光 | 截图 `runtime/02-character-select.png`、`runtime/03-gameplay.png`、`runtime/06-boss-stage.png`、`runtime/contact-sheet.png`；`redlines[]` 中 `id="#1"` 的 `status`/`basis`；`redlines[]` 中 `id="VIS-PIX"`。源码：主角材质 `metalness`/`roughness` 是否等于圣经值；inkRim 是否接入（VFX §3.4）。**必须同时完成本底稿第三节 3D 主角精致度专项，专项任一 REJECT 则本红线 REJECT。** | ☐ PASS　☐ REJECT | |
| #2 | 火焰山四层纵深：前景火星烟雾、中景可穿行体积云、近景古建与熔岩瀑、远景火山脉剪影；禁止死黑空洞背景或贴图穿帮 | `runtime/03-gameplay.png`、`runtime/06-boss-stage.png`；对照 `/workspace/xiyou-art/env-flaming-mountain.png`；`redlines[]` `id="#2"`；像素体检 `runtime/qa-report.json` → `visualAudit.frames[]` 的 `VIS-DARK`。源码：体积云卡片与 `sampler3D`（关联 P0-4）。 | ☐ PASS　☐ REJECT | |
| #3 | 弹幕高对比可读性：敌弹高亮白/黄核心 + 高饱和红/紫/蓝外晕，熔岩背景下 0.1 s 内可辨；敌弹不得与背景或己方特效混成一团 | `runtime/03-gameplay.png`、`runtime/04-charge-melee.png`、`runtime/05-bomb-ult.png`；`redlines[]` `id="#3"`；`visualAudit` 中 `VIS-BULLET-CONTRAST`；`evidence.artifactsVisual.frames[]`。关联 M1-P1-05、M1-P1-06、M1-P2-06。 | ☐ PASS　☐ REJECT | |
| #4 | 四主角 8 维差异化：3D 轮廓、配色、飘带/云雾拖尾、普攻、使魔、近战、蓄力、保险大招，肉眼与手感明显可辨，禁止换皮复用 | `runtime/02-character-select.png` + 人工逐角试玩（四角各截选人近景与战斗背影）；`redlines[]` `id="#4"`。第三节四主角对照卡逐角填写。 | ☐ PASS　☐ REJECT | |
| #5 | 60 FPS：同屏 ≥80 弹幕 + 体积云 + Boss 大招满载，1080p Avg ≥ 60，1% Low ≥ 45，无 >50 ms 尖刺；禁止缺对象池导致 GC 卡顿 | `evidence.runtime.fps.avgFps`、`evidence.runtime.fps.onePercentLowFps`、`evidence.runtime.fps.stutterSpikesOver50ms`、`evidence.runtime.fps.requestedSeconds`（须 ≥ 60）、`evidence.runtime.fps.softwareRenderer`（为 true 时须硬件 GPU 复测）；`runtime/qa-report.json` → `checks[]` 中 `D3-01`/`D3-02`/`D3-03`；`redlines[]` `id="#5"`。源码：弹幕/粒子是否 `InstancedMesh` 或对象池复用，禁止每帧 `new`。关联 M1-P1-11。 | ☐ PASS　☐ REJECT | |
| #6 | 街机级响应与打击感：输入延迟 < 16 ms；命中有受击闪白、火花粒子与音效；近战与 Boss 破甲触发 35–50 ms 顿帧与微震屏 | 人工试玩 + 60 FPS 录屏逐帧计时。`runtime/qa-report.json` → `fps.inputToNextFrameMs.{median,p95,max}` 只是近似值（脚本注明不含系统/显示延迟，不能等同 <16 ms 端到端）。`redlines[]` `id="#6"`。关联 M1-P1-03。 | ☐ PASS　☐ REJECT | |
| #7 | 公平精准判定箱：主角中弹判定严格在中心 0.38 m 发光核心内，支持擦弹视觉与音效，禁止空气中弹；战国之刃内核：P 升级 + 使魔、长按蓄力、B 保险、撞怪降级不死、旋转金币 | 人工试玩，开调试绘制判定圆（若有）；`window.__XIYOU_QA__.getState`（`evidence.runtime.debugHooks` 列出已暴露钩子）；`redlines[]` `id="#7"`。关联 P0-1、M1-P1-01、M1-P2-01、M1-P2-07。 | ☐ PASS　☐ REJECT | |
| #8 | 键鼠 + 手柄全流程无缝：标题、选人、暂停、战斗、结算均支持键鼠与标准手柄，即插即用、按键提示动态切换，无视角漂移或焦点丢失 | `runtime/qa-report.json` → `checks[]` 中 `D3-07`、`gamepadAudit.summary.*`、`gamepadAudit.failedChecks`；`evidence.runtime.gamepadVerdict`；`runtime/gamepad-*.png`（重点 `gamepad-02-after-connect.png` 看提示切换）；`redlines[]` `id="#8"`。实体手柄与菜单/选人/结算流程须人工。关联 M1-P1-04、M1-P2-08。 | ☐ PASS　☐ REJECT | |
| #9 | 牛魔王三阶段变形完整：变形动画、专属弹幕、提前 ≥ 0.7 s 预警、部位破坏、终结慢动作演出；禁止站桩换色或无预警秒杀 | `runtime/06-boss-stage.png` + 人工用 `__XIYOU_QA__.gotoBoss` 打完三阶段并录屏；对照 `boss-bull-king-p1p2.png`、`boss-bull-king-p3-white-ox.png`；`redlines[]` `id="#9"`。关联 M1-P1-02。 | ☐ PASS　☐ REJECT | |
| #10 | 国风鎏金水墨 UI：标题、3D 实时旋转选人、战斗 HUD（圣经原文写「血量」，按已裁决基线 1 实为「残机/元神」，不得出现独立 HP 血条）、保险、火力、Boss 三段血条、连击分，统一国风、清晰无遮挡；禁止默认浏览器控件或排版错位 | `runtime/01-title.png` … `runtime/06-boss-stage.png` 全部、`runtime/contact-sheet.png`；`redlines[]` `id="#10"`；`visualAudit` 中 `VIS-HUD-CENTER`。关联 M1-P1-10、M1-P2-04、M1-P2-05。 | ☐ PASS　☐ REJECT | |
| #11 | 完整音画反馈：国风战斗 BGM、Boss 变奏，普攻/蓄力/近战/消弹/中弹/大招独立音效，支持音量控制，无爆音或音频报错 | 人工开声试玩（headless 默认静音，自动化不覆盖）；`runtime/console-log.txt` 查音频报错；`redlines[]` `id="#11"`。源码：`AudioContext` 主输出是否接压缩/限幅，Karplus-Strong 反馈环。关联 P0-5、M1-P1-09。 | ☐ PASS　☐ REJECT | |
| #12 | 零报错与双端打包就绪：全程 Console 零 Uncaught Error / WebGL Warning；通关、阵亡、切角重开 3 次无内存泄漏与状态残留；可一键构建 Web 静态包与 Windows `.exe` | `runtime/qa-report.json` → `checks[]` 中 `D3-08`、`D3-09`，`errors.counts.*`，`memory.*`；`runtime/console-log.txt`；`exe-audit/exe-audit-report.json` → `verdict`、`counts`、`checks[]`、`executables[]`；`evidence.exeAudit.*`；`redlines[]` `id="#12"`。源码：场景切换/重开调用 `dispose()` 释放 geometry/material/texture；`package.json` 构建脚本与 Windows 壳配置（`build/win`、`electron-builder.json` 或 `src-tauri/tauri.conf.json`）。关联 M1-FAV-01、M1-P1-12、M1-P2-04。 | ☐ PASS　☐ REJECT | |
| VIS-PIX（辅助初筛，不替代人工） | 关键帧/研发截图像素体检：黑屏、过暗过曝、中心 62%×68% 遮挡、弹幕对比 | `redlines[]` `id="VIS-PIX"`；`runtime/qa-report.json` → `visualAudit`；`evidence.artifactsVisual` | ☐ PASS　☐ REJECT | |

红线小计：PASS ____ / 12　　REJECT ____ / 12　　未填 ____ / 12

---

## 二、M1 27 条必查闭环项逐条勾选表

编号与标题逐字对应 `/workspace/qa-reports/m1-must-check.md`。自动状态看 `m1MustCheck[]` 中对应 `id` 的 `status` 与 `evidence[]`。

### 2.1 P0 组（6 条：P0-1 ~ P0-5 + M1-FAV-01）

| 编号 | 检查项与裁决口径 | 证据看哪里（截图 / 日志 / qa-master-report 字段 / 源码定位） | 勾选（PASS / REJECT） | 实测记录与缺陷号 |
|---|---|---|---|---|
| P0-1 | 生存模型三套说法，Lv1 被撞结果圣经未写。【已裁决·基线 1】锁定平衡表 §3.6：残机默认 3；Lv2+ 中弹降 1 级、掉 1 颗可回收灵珠、不扣残机；Lv1 中弹扣 1 残机、原地复活、复活无敌 2.0 s、火力保持 Lv1、保险不重置；0 残机时再于 Lv1 中弹才进 DEFEAT；八戒护体成功不降级不扣残机；不做独立 HP 血条；HUD 称「残机/元神」；莲灯 = 火力等级 − 1。撞怪与敌弹同等算中弹。降级后短暂无敌建议 1.0 s，研发另给数值须写进提审说明。 | 实机升到 Lv4 依次中弹/撞怪，记录等级、残机、莲灯、复活无敌；HUD 截图（`runtime/03-gameplay.png` 或人工截图）看左上残机玉佩默认 3；`__XIYOU_QA__.getState` 若提供 lives / power / invuln；八戒护体成功单独打一次。源码检索 HP / 血量 / health bar。 | ☐ PASS　☐ REJECT | |
| P0-2 | GLSL 版本写法编译失败。【待研发锁死】所有自定义材质用 `ShaderMaterial` 且 `glslVersion: THREE.GLSL3`；源码禁止 `#version`；不走 `RawShaderMaterial`。 | `runtime/console-log.txt`；`runtime/qa-report.json` → `errors.webglWarnings[]`、`errors.counts.webglWarnings`；`m1MustCheck[]` `id="P0-2"`；黑屏看 `visualAudit` 的 `VIS-BLACK`。源码检索 `#version`、`RawShaderMaterial`、`glslVersion`。 | ☐ PASS　☐ REJECT | |
| P0-3 | inkRim / dissolve 注入点与变量名错误。【待研发锁死】两者都在 `#include <opaque_fragment>` **之前**注入；dissolve 用自定义 varying `vWorldPos`，顶点写 `vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`（InstancedMesh 再乘 `instanceMatrix`），不依赖 `vWorldPosition`。 | 同上 Console / WebGL 日志，查 `outgoingLight` / `vWorldPos` undeclared；`m1MustCheck[]` `id="P0-3"`。源码抽查 `onBeforeCompile` 注入字符串与 `#include <opaque_fragment>` 的相对位置。注意 VFX §3.4 原文写「lights_fragment_end 之后」，以本条锁死口径为准。 | ☐ PASS　☐ REJECT | |
| P0-4 | `sampler3D` 无默认精度。【待研发锁死】凡使用 `sampler3D` 的片元着色器声明 `precision highp sampler3D;`；onBeforeCompile 时加在 `shader.fragmentShader` 顶部。 | Console / `errors.webglWarnings[]` 查 `'sampler3D' : No precision specified`；云/溶解是否渲染看 `runtime/03-gameplay.png`；`m1MustCheck[]` `id="P0-4"`。源码检索 `sampler3D` 与精度声明是否成对。 | ☐ PASS　☐ REJECT | |
| P0-5 | Karplus-Strong 反馈环自激发散、爆音。【待研发锁死】删除「或 lowpass」备选；反馈环内低通一律两点平均，环路增益 < 1；每个拨弦 voice 输出加安全增益上限。 | 离线渲染单个 A4 拨弦：峰值 ≤ 1.0，2.8 s 内衰减；实机听标题、胜利、拨弦 UI；`runtime/console-log.txt` 无音频报错；`m1MustCheck[]` `id="P0-5"`（自动化不映射，保持待人工）。源码检索 Karplus / 反馈增益 / 低通实现。 | ☐ PASS　☐ REJECT | |
| M1-FAV-01 | 网页图标缺失导致 `favicon.ico` 404（P0，撞红线 #12）。必须引用 `/workspace/xiyou-art/ready/favicon-32.png` 或 `favicon-64.png`，`index.html` 用相对路径 `<link rel="icon">`；浏览器若仍请求 `/favicon.ico`，包内须有可命中的 `favicon.ico` 或壳做本地映射。禁止外链、`/` 开头根路径、绝对磁盘路径。`app.ico` / `app-icon-256.png` 不能替代页面图标。 | `m1MustCheck[]` `id="M1-FAV-01"` 的 `status`/`evidence`；`evidence.exeAudit.faviconStatic.{declared,problems,notes,hasFaviconIco}`；`runtime/qa-report.json` → `errors.httpErrors[]` 中 URL 含 favicon 的条目；`runtime/console-log.txt`；人工 DevTools Network 过滤 `favicon`，状态须 200/304；断网启动 `.exe` 再查一次。 | ☐ PASS　☐ REJECT | |

### 2.2 P1 组（13 条：M1-P1-01 ~ M1-P1-13）

| 编号 | 检查项与裁决口径 | 证据看哪里（截图 / 日志 / qa-master-report 字段 / 源码定位） | 勾选（PASS / REJECT） | 实测记录与缺陷号 |
|---|---|---|---|---|
| M1-P1-01 | 擦弹「蓄力条 +12%」到底充什么。【待研发锁死】按平衡表 L410：擦弹只充独立蓄力槽 0–100，每次 +12%；满槽后下一次蓄力技 ×1.15，然后清零；蓄力弧只表示按住时长，0.45 s / 1.1 s 门槛不变。 | 不擦弹按住 0.45 s / 1.1 s 验证门槛；擦弹后看弧填充是否只随按住时间增长、独立槽是否 +12%；满槽释放一次看 ×1.15 与清零，再释放一次确认不再 ×1.15。`__XIYOU_QA__.getState` 中蓄力槽与按住计时应为分开字段。`runtime/04-charge-melee.png`。 | ☐ PASS　☐ REJECT | |
| M1-P1-02 | 预警时长不一致：火炉激光、P2 扫射激光。【已裁决·基线 2】火炉精激光与牛魔王 P2 扫射激光，视觉与音效预警统一 1.0 s（±1 帧）；B6 波次保留 1.2 s，视觉与音效都是 1.2 s；预警音音尾落在激光出手帧。其余：灯笼鬼 0.7 s、P1 冲锋 0.8 s、熔岩柱 1.0 s、陨星 0.8 s。 | 60 FPS 录屏逐帧：预警线/预警音开始到激光出手；`__XIYOU_QA__.gotoBoss` 进 Boss 打到 P2 扫射段；`runtime/06-boss-stage.png`。源码检索预警时长常量 0.8 / 0.9。 | ☐ PASS　☐ REJECT | |
| M1-P1-03 | 顿帧期间冻结哪些东西。【已裁决·基线 4】近战顿帧只冻结攻防双方；其余敌机与弹幕以 ×0.15 慢放；相机、命中火花、输入、HUD 动画继续；逻辑时钟与刷怪时钟暂停。时长：近战 45 ms、破甲 50 ms、蓄力 Lv2 命中 Boss 40 ms，均须在 35–50 ms。 | 近战命中瞬间连续截帧或 60 FPS 录屏，对比顿帧窗口内外位移；顿帧中推摇杆确认输入未吞；`runtime/04-charge-melee.png`。源码检索 hitstop / 顿帧 / timeScale，确认不是全场暂停。 | ☐ PASS　☐ REJECT | |
| M1-P1-04 | 「低速聚焦」占用已分配按键。【已裁决·基线 6】标杆关不实装低速聚焦，不设独立 Focus 键；`Shift` / `Space` 只闪避；`LT` 只保险大招。 | 键盘按住/点按 Shift、按 Space，只应闪避，移速不变 ×0.55；手柄 `runtime/qa-report.json` → `gamepadAudit.actions` 中 `dodge`、`bomb`，截图 `runtime/gamepad-09-dodge-lb.png`、`gamepad-10-bomb-lt.png`；轻按 LT 不得进入聚焦。源码检索 Focus / 聚焦 / 低速键。 | ☐ PASS　☐ REJECT | |
| M1-P1-05 | 前景火星盖住敌弹与预警线。【已裁决·基线 3】敌弹与预警线 `renderOrder` 严格高于前景火星；火星与烟缕改到 renderOrder 5，限制在画面边缘，单粒不透明度 ≤ 0.35，不得用敌弹识别色 `#FF1E56 / #00F0FF / #C026D3`；预警线在所有场景特效之上。 | `runtime/03-gameplay.png`、`runtime/06-boss-stage.png`；`runtime/qa-report.json` → `visualAudit`；`evidence.artifactsVisual`；人工核对火星是否压在弹上。源码读取前景火星、敌弹墨环（40）、预警线（50）的 `renderOrder`。 | ☐ PASS　☐ REJECT | |
| M1-P1-06 | 大招期间敌弹层级自相矛盾。【已裁决·基线 3】敌弹与预警线 `renderOrder` 严格高于保险大招；大招主体 renderOrder 改为 35（低于敌弹墨环 40），叠层亮度上限线性空间 0.8 不变。 | `runtime/05-bomb-ult.png`（Q/E 或 `__XIYOU_QA__.triggerBomb`）；`runtime/gamepad-10-bomb-b.png`、`gamepad-10-bomb-lt.png`；确认大招中仍能看清敌弹轮廓、画面未洗白。源码读取大招主体与敌弹 `renderOrder` 及亮度上限。 | ☐ PASS　☐ REJECT | |
| M1-P1-07 | 大招开场慢动作按哪种时钟计时。【待研发锁死】2.5 s 无敌、150 F 演出、1200 ms 切入、2.5 s 音轨全部按墙钟计；0.25 倍减速只作用于 F0–F8 期间敌弹与敌人的位移。 | 触发保险，墙钟测无敌结束、切入结束、音轨结束：无敌与音轨 2.5 s ±0.1 s，切入 1200 ms ±0.1 s；F0–F8 敌弹位移约为正常 0.25。`runtime/05-bomb-ult.png` 录屏。 | ☐ PASS　☐ REJECT | |
| M1-P1-08 | 评级规则两套。【已裁决·基线 5】按平衡表绝对分数线：S ≥ 330,000；A ≥ 240,000 且 < 330,000；B ≥ 160,000 且 < 240,000；C < 160,000 且通关；未通关不给档。无伤 S+ 四条件：通关、全程无伤、全程未用保险、P1 内双肩均破坏、总分 ≥ 330,000；S+ 仍用 S 印，印下加小字「无伤」。四人同一阈值。 | 至少两档不同总分的结算页截图（人工截图）；边界 329,999 / 330,000 / 239,999 / 240,000 / 159,999 / 160,000；构造一次 S+；未通关结算。源码检索评级阈值，确认无百分制 90/75/55。 | ☐ PASS　☐ REJECT | |
| M1-P1-09 | 重开后循环音是否必须停止。【待研发锁死】重开、切角、返回标题后，蓄力循环、激光循环、上一局环境循环全部停止；只有新一局主动启动的环境底噪允许存在；停止并断开所有循环 voice，清空前瞻调度队列，duck / filter 复位。 | `m1MustCheck[]` `id="M1-P1-09"`；`runtime/qa-report.json` → `checks[]` 中 `D3-09`、`memory.*`（内存无泄漏不等于音频无残留）；人工在蓄力/激光/环境循环响起时重开、切角、回标题听残留。源码检索重开时的音频停止与 `dispose`。 | ☐ PASS　☐ REJECT | |
| M1-P1-10 | 蓄力弧位置违反 UI 自己的 96 px 禁区。【待研发锁死】96 px 半径内禁止弹字以外的 UI，**跟随主角的蓄力弧除外**；蓄力弧与核心距离 ≥ 40 px；例外只覆盖该蓄力弧。 | 1080p 蓄力帧 `runtime/04-charge-melee.png` 或按住射击 ≥ 0.45 s 人工截图，测量弧到核心像素距离；检查 96 px 内无其他 UI。像素体检中心 62%×68% 禁区不能代替半径测量。 | ☐ PASS　☐ REJECT | |
| M1-P1-11 | 性能预算叠加，且缺少降级顺序。【待研发锁死】降级顺序：① 低画质 DPR 上限 1.0；② MSAA 4x → 0；③ 云卡片 72 → 40、FBM 4 → 3 层；④ 关闭径向模糊与 `backdrop-filter`；⑤ 前景火星减半。Bloom 与 ACES 不关闭。主口径 1920×1080、DPR = 1，另附 DPR = 1.5。门槛 Avg ≥ 60，1% Low ≥ 45。 | `m1MustCheck[]` `id="M1-P1-11"`；`evidence.runtime.fps.*`；`runtime/qa-report.json` → `fps.devicePixelRatio`、`checks[]` `D3-01`/`D3-02`/`D3-03`；DPR = 1.5 对照数据须研发提交或另跑；切低画质核对 5 步顺序与 Bloom/ACES 仍在。 | ☐ PASS　☐ REJECT | |
| M1-P1-12 | 双端打包与离线零外链没有落到美术/音频规范。【待研发锁死】字体、遮罩、图片、音频、图标一律相对路径并随 `dist/` 发布；禁止 `http(s)://`、`//cdn`、绝对磁盘路径、localhost；Windows 壳用本地静态协议或相对路径加载 `dist/`；断网启动 `.exe` 验证。 | `m1MustCheck[]` `id="M1-P1-12"`；`exe-audit/exe-audit-report.json` → `verdict`、`counts`、`checks[]`（`CDN-01`、`PATH-01`~`PATH-04`、`WEB-01`、`WEB-02`、`WIN-01`、`WIN-02`）、`findings[]`、`executables[]`；`evidence.exeAudit`；`inputs.requireExe` 须为 true；构建复制清单含字体、4 张 UI 遮罩、`title-keyart.png`、favicon、头像；断网启动网页包与 `.exe`。 | ☐ PASS　☐ REJECT | |
| M1-P1-13 | 圣经 §一 的 `damping=0.14` 没有定义数学模型。【待研发锁死】验收口径：松手后 0.12 s 内速度降到 5% 以下且不漂移；若保留系数，须写明帧率无关指数平滑 `v = vTarget + (v - vTarget) * exp(-lambda * dt)` 及反推 lambda；沙僧 0.10 须在同一模型下且不更飘。 | 四角分别全速移动后松手，录屏或读位置；手柄松杆：`runtime/qa-report.json` → `gamepadAudit.actions.leftStickMove` 的 `driftAfterNeutral` / `noDrift`（无钩子时需人工）；30 FPS 与 60 FPS 各测一次；提审说明中的数学模型。 | ☐ PASS　☐ REJECT | |

### 2.3 P2 组（8 条：M1-P2-01 ~ M1-P2-08）

P2 同样必须逐条 PASS，不得延后。

| 编号 | 检查项与裁决口径 | 证据看哪里（截图 / 日志 / qa-master-report 字段 / 源码定位） | 勾选（PASS / REJECT） | 实测记录与缺陷号 |
|---|---|---|---|---|
| M1-P2-01 | 旋转金币没有视觉规格。【待研发锁死】金丹为旋转鎏金圆币，绕 Y 轴约 180°/s，带 Bloom；不用敌弹识别色 `#FF1E56 / #00F0FF / #C026D3`；存在 6.0 s；分数 = 基础分 × 2.5 × 倍率。关联 TC-M05。 | 近战击破掉金丹的敌人，连续帧确认旋转与 Bloom；6.0 s 后消失；拾取得分。`runtime/04-charge-melee.png` 或人工截图。 | ☐ PASS　☐ REJECT | |
| M1-P2-02 | 连击倍率动画假设每档 +0.5。【待研发锁死】倍率每次上升都播放 1.18→1.0 放大动效，包括 2.0→3.0 与 3.0→4.0；档位为 1.0 / 1.5 / 2.0 / 3.0 / 4.0。 | 连续得分把倍率推到 4.0，逐档截帧或录屏，确认四次上升都有放大回弹。 | ☐ PASS　☐ REJECT | |
| M1-P2-03 | 擦弹连击计时与得分连击计时不同。【待研发锁死】两套独立：擦弹升调约 0.8 s 无新擦弹归零；得分连击 3.2 s 无新得分断连。 | 擦弹后停止擦弹但继续得分：约 0.8 s 擦弹音高回起点，得分连击保持；停止得分约 3.2 s 断连。开声录屏。 | ☐ PASS　☐ REJECT | |
| M1-P2-04 | 字体回退链含系统字体。【待研发锁死】构建脚本校验 `assets/fonts/` 中 4 个 woff2 存在，缺失即构建失败；随包附 OFL 许可证；标题、选人、HUD、结算实际使用随包字体。 | `m1MustCheck[]` `id="M1-P2-04"`；`exe-audit/exe-audit-report.json` → `findings[]` 中字体相关项；在副本中删一个 woff2 再构建，必须失败；字体面板/计算样式确认实际字体；OFL 文件在包内。`runtime/01-title.png`、`02-character-select.png`。 | ☐ PASS　☐ REJECT | |
| M1-P2-05 | `font-display: block` 可能导致文字短暂不可见。【待研发锁死】保留预加载；增加超时兜底，超时后强制显示回退字体；兜底不得改成联网字体。 | `m1MustCheck[]` `id="M1-P2-05"`；`runtime/01-title.png` 标题文字可见；副本中延迟/阻断字体文件，确认超时后文字出现。 | ☐ PASS　☐ REJECT | |
| M1-P2-06 | 针形弹拉伸方向。【待研发锁死】沿速度方向拉长 1.6 倍，传入 `iDir` 旋转 corner；删除或改写 VFX L85「沿屏幕竖直方向」注释。 | 截取灯笼鬼火针，分别找竖直与横向/斜向样本，长轴须与飞行方向一致。`runtime/03-gameplay.png` 或人工截图。源码检索 `iDir`。 | ☐ PASS　☐ REJECT | |
| M1-P2-07 | 弹幕判定半径的「视觉内核」指代不清。【待研发锁死】判定半径 = L1 内核半径 × 0.8；标准敌弹 = 0.55 × 0.30 × 0.8 = **0.132 m**；不得把含色晕外圈当内核；主角受击核心仍为 0.38 m。 | 读实现或调试绘制碰撞半径；实机擦边：擦过色晕但未进内核 0.8 倍范围不应判中弹。提审说明须写明「视觉内核」= L1 内核。 | ☐ PASS　☐ REJECT | |
| M1-P2-08 | 结算页 `Y` 与战斗近战 `Y` 同键。【待研发锁死】结算页忽略进入后 300 ms 内的 `Y`（及会触发结算重开的手柄近战键）；300 ms 后 `Y` 才可重开/确认；战斗中 `Y` 仍是近战。 | 战斗末尾连按 `Y` 直到结算，确认 300 ms 内不重开；超过 300 ms 后再按 `Y` 确认生效；手柄 `Y` / `RB` 同样测试。 | ☐ PASS　☐ REJECT | |

27 条小计：PASS ____ / 27　　REJECT ____ / 27　　未填 ____ / 27

---

## 三、「3D 主角模型精致度」专项审查标准

背景：云端研发已自认第一版英雄模型偏粗糙。本专项对四名主角逐角、逐视角把关，结论并入红线 #1 与 #4。**本专项任一项 REJECT，红线 #1（材质/面部/服饰）或 #4（剪影/差异）同步 REJECT，整版 REJECT。**

### 3.1 两个必查视角

| 视角 | 要求 | 证据 |
|---|---|---|
| 选人展示视角 | 3D 近景实时旋转。必须实际旋转 360°，至少截正面、左 90°、背面、右 90° 四张；静态一张不算完成。确认有实时旋转（视觉对照卡把「无实时旋转」列为一票否决）。左右信息面板不得遮挡头冠、武器或全身轮廓。 | `runtime/02-character-select.png` + 人工 360° 旋转截图（四角 × 4 角度，文件名建议 `hero-<角色>-select-<角度>.png`） |
| 战斗追尾视角 | 第三人称自由飞行，看角色背影与侧后方。须覆盖巡航、蓄力/近战、保险大招三种状态，并确认次级物理件（翎、披风、念珠、缎带、云雾）在运动中有飘动。 | `runtime/03-gameplay.png`、`runtime/04-charge-melee.png`、`runtime/05-bomb-ult.png` + 四角各自的战斗截图（建议 `hero-<角色>-combat-<状态>.png`） |

对照锚点：`/workspace/xiyou-art/hero-wukong.png`、`hero-bajie.png`、`hero-shaseng.png`、`hero-bailongma.png`、`hero-portraits-sheet.png`、`ready/portrait-wukong.png`、`ready/portrait-bajie.png`、`ready/portrait-shaseng.png`、`ready/portrait-bailongma.png`。

### 3.2 四种失败模式裁决表

| 失败模式 | 判定标准 | 选人展示视角 | 战斗追尾视角 | 级别 | 打回时必须写给研发的修改要求 |
|---|---|---|---|---|---|
| 1. 缺面部 | 选人近景看不到清晰面部、头冠、面具或眼部自发光特征，或脸只是光球、光柱、白模脸 | **直接 P0 打回** | 战斗背影若缺头部识别件（悟空紫金冠与双雉鸡翎、火眼金睛；八戒头部特征与宽肩；沙僧颈前念珠；白龙马龙角）→ **直接 P0 打回** | P0 | 按 3.3 对照卡补齐该角色面部与头部识别件，挂到 `HeadGroup` / `FaceFxAnchor` / `CrownMount`；选人正面近景须能看清五官或面具与眼部自发光，并给出自发光色与 Bloom 强度。附选人正面与战斗背影截图复验。 |
| 2. 缺服饰层次 | 没有铠甲、护肩、战袍、披风、腰带、念珠、缎带等分层结构，退化为单块圆柱/方块，或贴皮纯色 | **直接 P0 打回** | **直接 P0 打回** | P0 | 按圣经补分层：至少躯干甲/衣、肩部、腰部、背部挂件或披风/缎带各成独立网格或独立材质区，并挂在 `SecondaryPhysicsRoot` 下做次级运动。附选人与战斗两视角截图。 |
| 3. 剪影分不清角色 | 去色成纯黑剪影后，无法在 1 秒内区分悟空 / 八戒 / 沙僧 / 白龙马；缺肩宽 1.45× 比例差、标志武器、动态拖尾或坐骑云雾 | **直接 P0 打回**（撞红线 #1 与 #4） | **直接 P0 打回**（撞红线 #1 与 #4） | P0 | 提交四角同机位去色剪影拼图；八戒肩宽须为悟空 1.45 倍；每人标志武器与脚下云雾必须在剪影中可辨（悟空筋斗云 + 双翎，八戒钉钯 + 雷云，沙僧宝杖 + 念珠环 + 流沙气旋，白龙马双缎带 + 玉龙虚影 + 冰晶祥云）。 |
| 4. 材质发灰 | 缺金属度/粗糙度 PBR 层次、无 Rim Light 边缘光勾边、无 Bloom 自发光焦点，整体灰暗或廉价塑料反光 | **直接 P0 打回**（撞红线 #1） | **直接 P0 打回**（撞红线 #1） | P0 | 按圣经写入各材质 metalness / roughness / 色值；接入 inkRim（VFX §3.4，各角色 uRimPower / uInkStrength / uGoldStrength 见 3.3）；自发光焦点按圣经 Bloom 强度。选人打光不得让角色陷进背景。 |

剪影检查做法：把四角同机位截图去色并压成纯黑（阈值化），并排比较。任一角色与另一角色剪影无法区分，即失败模式 3 成立。

### 3.3 四主角 3D 精致度逐角打回对照卡

数值来源：圣经 §二；骨骼规范 §0、§2、§3.4；inkRim 参数来自 VFX §3.4。打回时把对应角色整行「研发必改指标」原样复制进工单。

#### 孙悟空（齐天大圣）

| 检查点 | 圣经 / 规范指标 | 选人 ☐ PASS ☐ REJECT | 战斗 ☐ PASS ☐ REJECT | 缺陷号 |
|---|---|---|---|---|
| 比例与身形 | 修长矫健战身，比例 1.8 m | | | |
| 头部识别 | 紫金冠（`CrownMount`）+ 双根长 2.2 m 动态物理雉鸡翎（各 6 节，节长 0.367 m，左右相位差 0.15 s，速度 > 30 m/s 时拉直）；火眼金睛自发光 `#FFE066`，Bloom 1.8（`FaceFxAnchor`） | | | |
| 服饰层次 | 锁子黄金甲 `#D9A13B`（金属度 0.88，粗糙度 0.24）；火红披风 `#B82318`（边缘透光，`CapeRoot` 5 节，拖尾 18 段）；玄黑内衬 `#1B181C` | | | |
| 武器 | 金箍棒，静止长度 1.6 m，近战视觉暴涨至 8 m | | | |
| 坐骑云雾 | 体积烟雾筋斗云（`JindouCloud`），金边自发光 + 动态粒子拖尾；起伏振幅 0.12 m、周期 1.6 s，高速时降到 0.06 m | | | |
| 边缘光 | inkRim：uRimPower 3.0，uInkStrength 0.70，uGoldStrength 0.85 | | | |
| 使魔 | 毫毛分身 ×2，左右悬浮金红气旋，延迟 0.15 s 跟随 | | | |

研发必改指标（孙悟空）：「孙悟空须为 1.8 m 修长战身；头戴紫金冠，双根 2.2 m 雉鸡翎各 6 节链式飘动、高速拉直；火眼金睛 `#FFE066` 自发光 Bloom 1.8；锁子黄金甲 `#D9A13B` 金属度 0.88 / 粗糙度 0.24，火红披风 `#B82318` 带边缘透光与 5 节物理，玄黑内衬 `#1B181C`；金箍棒静止 1.6 m；脚下体积烟雾筋斗云金边自发光并带粒子拖尾；inkRim uRimPower 3.0 / uInkStrength 0.70 / uGoldStrength 0.85。选人正面须看清面部与金睛，战斗背影须看清紫金冠、双翎与披风。」

#### 猪八戒（天蓬元帅）

| 检查点 | 圣经 / 规范指标 | 选人 ☐ PASS ☐ REJECT | 战斗 ☐ PASS ☐ REJECT | 缺陷号 |
|---|---|---|---|---|
| 比例与身形 | 魁梧重甲剪影，肩宽为悟空 1.45 倍 | | | |
| 头部识别 | 猪头面部特征在选人近景须清晰可辨（对照 `hero-bajie.png`）；不得为白模脸或光球 | | | |
| 服饰层次 | 玄铁云纹半身铠；乌金重甲 `#2C3038`（金属度 0.82，粗糙度 0.35）；朱砂战袍 `#9E2A2B`；硕大铜铃腰带（`BeltRoot`，左右各 3 枚铜铃，每枚 2 节，摆角 ±35°） | | | |
| 武器 | 背后斜挂带熔岩暗纹的九齿钉钯，鎏金钯首 `#C89B3C` | | | |
| 自发光 | 紫电符文自发光 `#A855F7`，Bloom 1.6 | | | |
| 坐骑云雾 | 厚重翻滚的暗紫雷云（`ThunderCloud`），翻涌速度 0.6，垂直振幅 0.18 m，周期 2.2 s，拖尾 14 段 | | | |
| 边缘光 | inkRim：uRimPower 2.8，uInkStrength 0.75，uGoldStrength 0.60 | | | |
| 使魔 | 天河水雷 ×2，双侧环绕玄铁莲花灯 | | | |

研发必改指标（猪八戒）：「猪八戒须为魁梧重甲剪影，肩宽为悟空 1.45 倍；选人近景猪头面部清晰；玄铁云纹半身铠，乌金重甲 `#2C3038` 金属度 0.82 / 粗糙度 0.35，朱砂战袍 `#9E2A2B`，硕大铜铃腰带左右各 3 枚会摆动的铜铃；背后斜挂带熔岩暗纹的九齿钉钯，鎏金钯首 `#C89B3C`；紫电符文 `#A855F7` 自发光 Bloom 1.6；脚下厚重翻滚暗紫雷云带 14 段拖尾；inkRim uRimPower 2.8 / uInkStrength 0.75 / uGoldStrength 0.60。」

#### 沙和尚（卷帘大将）

| 检查点 | 圣经 / 规范指标 | 选人 ☐ PASS ☐ REJECT | 战斗 ☐ PASS ☐ REJECT | 缺陷号 |
|---|---|---|---|---|
| 比例与身形 | 高大冷峻道袍剪影 | | | |
| 头部识别 | 选人近景面部清晰（对照 `hero-shaseng.png`）；颈挂 9 颗泛青光骷髅念珠，独立公转（`BeadOrbit`，常态半径 0.42 m、倾角 18°、70°/s，单珠自转 40°/s） | | | |
| 服饰层次 | 深黛僧衣 `#1E3A4C`（粗糙度 0.75）；鎏金护肩 `#C5A059`；道袍下摆 4 节（`RobeHemRoot`） | | | |
| 念珠材质 | 念珠骨白 `#E2E8F0` + 幽青符文 `#38BDF8` | | | |
| 武器 | 背负双头降妖宝杖 | | | |
| 坐骑云雾 | 青玉流沙气旋（`SandVortex`），青玉流沙光效 `#2DD4BF`，Bloom 1.5，拖尾 16 段 | | | |
| 边缘光 | inkRim：uRimPower 3.2，uInkStrength 0.70，uGoldStrength 0.50（金边偏青，可混 `#2DD4BF` 30%） | | | |
| 使魔 | 九星念珠阵 · 3 主珠，三角阵悬停身侧 | | | |

研发必改指标（沙和尚）：「沙和尚须为高大冷峻道袍剪影；选人近景面部清晰；颈挂 9 颗泛青光骷髅念珠并独立公转，念珠骨白 `#E2E8F0` + 幽青符文 `#38BDF8`；深黛僧衣 `#1E3A4C` 粗糙度 0.75，鎏金护肩 `#C5A059`，道袍下摆有次级摆动；背负双头降妖宝杖；脚下青玉流沙气旋 `#2DD4BF` Bloom 1.5；inkRim uRimPower 3.2 / uInkStrength 0.70 / uGoldStrength 0.50。」

#### 白龙马（玉龙三太子）

| 检查点 | 圣经 / 规范指标 | 选人 ☐ PASS ☐ REJECT | 战斗 ☐ PASS ☐ REJECT | 缺陷号 |
|---|---|---|---|---|
| 比例与身形 | 飘逸仙侠剑仙剪影；待机侧身 `SpinePivot.rotation.y` 常驻 +12° | | | |
| 头部识别 | 龙角，龙角剑芒 `#BAE6FD`，Bloom 1.7；选人近景面部清晰（对照 `hero-bailongma.png`） | | | |
| 服饰层次 | 月白龙鳞轻甲 `#E8F1F5`（Clearcoat 0.9，金属度 0.65）；冰湖青披帛 `#38BDF8` → `#0284C7` 渐变透明 | | | |
| 动态件 | 双肩 2.6 m 半透明冰蓝龙须缎带（`RibbonRootL/R`，各 8 节，节长 0.325 m，双层流动着色器，拖尾 24 段 × 2 层） | | | |
| 武器 | 龙角剑，悬于右手侧 | | | |
| 伴生物与云雾 | 身周盘旋半透明迷你玉龙虚影（`DragonOrbit`，轨道半径 1.15 m，倾角 24°，95°/s）；脚下冰晶祥云（`IceCloud`） | | | |
| 边缘光 | inkRim：uRimPower 3.4，uInkStrength 0.60，uGoldStrength 0.55（金边混 `#BAE6FD` 50%） | | | |
| 使魔 | 双龙戏珠 · 2 条水龙 | | | |

研发必改指标（白龙马）：「白龙马须为飘逸仙侠剑仙剪影；头有龙角，龙角剑芒 `#BAE6FD` Bloom 1.7，选人近景面部清晰；月白龙鳞轻甲 `#E8F1F5` Clearcoat 0.9 / 金属度 0.65，冰湖青披帛 `#38BDF8`→`#0284C7` 渐变透明；双肩 2.6 m 半透明冰蓝龙须缎带各 8 节、双层流动；身周盘旋半透明迷你玉龙虚影；脚下冰晶祥云；inkRim uRimPower 3.4 / uInkStrength 0.60 / uGoldStrength 0.55。」

### 3.4 专项汇总

| 角色 | 缺面部 | 缺服饰层次 | 剪影分不清 | 材质发灰 | 角色结论 |
|---|---|---|---|---|---|
| 孙悟空 | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT |
| 猪八戒 | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT |
| 沙和尚 | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT |
| 白龙马 | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT | ☐ PASS ☐ REJECT |

四角剪影并排图路径：________________　　专项结论：☐ PASS　☐ REJECT

---

## 四、缺陷工单模板与多轮复验闭环表

### 4.1 缺陷工单模板（每条 REJECT 复制一份）

```text
【缺陷工单】
工单编号：XYB-M1-R<发现轮次>-<三位序号>        例：XYB-M1-R1-003
对应红线/M1 编号：#__ / P0-_ / M1-FAV-01 / M1-P1-__ / M1-P2-__ / 3D专项-<角色>-<失败模式>
严重级别：P0 / P1 / P2   （3D 专项四种失败模式一律 P0；M1-FAV-01 为 P0）
发现轮次：R__
复现步骤：
  1.
  2.
  3.
截图与日志证据：<out-dir>/runtime/....png ；<out-dir>/runtime/console-log.txt ；JSON 字段路径 = 值
问题现象：
研发必改要求与验收 PASS 标准：（写可复现的判定条件，引用 m1-must-check.md 该条的口径或本底稿 3.3 的必改指标）
研发回复与提交哈希：
复验轮次与结果：R__ → PASS / REJECT
闭环状态：OPEN / FIXED_PENDING_RETEST / CLOSED_PASS / REOPENED
```

状态规则：研发回复「已改」只能进入 `FIXED_PENDING_RETEST`；只有独立质检复验通过才能 `CLOSED_PASS`。复验不通过记 `REOPENED`，工单号不变，进入下一轮。

### 4.2 多轮回归汇总追踪表（Round 1 → Round 2 → Round N）

每一轮把上一轮所有未 `CLOSED_PASS` 的工单原样带入，不得删除。

| 工单编号 | 对应编号 | 级别 | 发现轮次 | R1 结果 | R2 结果 | R3 结果 | R__ 结果 | 研发提交哈希 | 闭环状态 |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |
| | | | | | | | | | |
| | | | | | | | | | |

### 4.3 逐轮条目状态总表（防止跨轮漏项）

| 编号 | R1 | R2 | R3 | R__ |
|---|---|---|---|---|
| #1 | | | | |
| #2 | | | | |
| #3 | | | | |
| #4 | | | | |
| #5 | | | | |
| #6 | | | | |
| #7 | | | | |
| #8 | | | | |
| #9 | | | | |
| #10 | | | | |
| #11 | | | | |
| #12 | | | | |
| P0-1 | | | | |
| P0-2 | | | | |
| P0-3 | | | | |
| P0-4 | | | | |
| P0-5 | | | | |
| M1-FAV-01 | | | | |
| M1-P1-01 | | | | |
| M1-P1-02 | | | | |
| M1-P1-03 | | | | |
| M1-P1-04 | | | | |
| M1-P1-05 | | | | |
| M1-P1-06 | | | | |
| M1-P1-07 | | | | |
| M1-P1-08 | | | | |
| M1-P1-09 | | | | |
| M1-P1-10 | | | | |
| M1-P1-11 | | | | |
| M1-P1-12 | | | | |
| M1-P1-13 | | | | |
| M1-P2-01 | | | | |
| M1-P2-02 | | | | |
| M1-P2-03 | | | | |
| M1-P2-04 | | | | |
| M1-P2-05 | | | | |
| M1-P2-06 | | | | |
| M1-P2-07 | | | | |
| M1-P2-08 | | | | |
| 3D-悟空 | | | | |
| 3D-八戒 | | | | |
| 3D-沙僧 | | | | |
| 3D-白龙马 | | | | |

整版结论：☐ PASS（上表本轮全部 PASS，且追踪表无未关闭工单）　☐ REJECT（返工）
