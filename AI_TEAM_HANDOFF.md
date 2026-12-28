# AI 团队交接手册

给下一个接手《西游之刃》的 AI。读完这一份，就可以自己拉起同样的四人团队，从当前进度继续，而不必等原团队。

仓库：https://github.com/chaomao/xiyou_game
默认分支：`main`

## 1. 用户要什么

用户 mao chao 要做一款尽量接近精致成品的游戏：角色模型好看、操作流畅、特效突出，接近 3A。用户要求组建团队、分工协作，并且必须有独立审查，因为用户不信任只做一遍。用户不参与日常执行，但会检查结果。

### 已锁定的范围

1. **类型**：全 3D 自由飞行射击。融合《烛龙》的第三人称 3D 自由飞行与电影镜头，以及《战国之刃》的街机射击规则。
2. **题材与主角**：西游记 × 战国之刃。四名可选主角：孙悟空、猪八戒、沙和尚、白龙马。敌人是西游妖怪。
3. **首个交付**：先做第 1 关「火焰山·熔岩云海」+ 牛魔王三阶段的极致标杆 Demo。第 2、3 关只保留蓝图，标杆关通过前不要铺开。
4. **交付形态与操作**：网页版 + Windows 独立 `.exe`，必须能离线运行、零 CDN。**2026-12-28 用户改为只做网页版，`.exe` 先不做。**单人游戏，键盘与手柄都要能完整走完流程。圣经同时规定了鼠标瞄准，实装时保留鼠标，不要因此丢掉手柄。

实现参考：https://github.com/stofancy/creative_workshop 的 `zhulong/`。

### 2026-12-28 的范围调整（优先于上文旧口径）

- 只做网页版，Windows `.exe` 先不做。质检跳过 `.exe` 校验。
- 不必一次做完第一关，先完成第一关的一部分（可玩精华段）即可。
- 用户 token 有限，要省着用：队友按需唤醒，不主动产出额外长文档，质检只给精炼必改清单。每小时防卡死巡检已暂停。
- 有阶段进展仍要推送到本仓库。

## 2. 用户定下的协作铁律

1. **不要让队友空等。** 用户曾经因为美术同事停在原地等下一步安排而纠正协调方。协调方要主动看谁空闲，并立刻派下一项不互相卡住的工作。大约每半小时检查一次是否有人卡住。
2. **质检意见必须全部改完。** 独立质检与审查官提出的每一条审查意见和打回，都必须落实修改，直到该项 PASS。禁止绕过、降级或推到以后。P2 也不能跳过。
3. **有进展就推到 GitHub。** 2026-12-28 用户要求：每完成一个阶段或取得进展，都把相关代码、文档、美术资料、质检和任务状态推到 https://github.com/chaomao/xiyou_game。代码、文档资料、任务必须分目录，保证另一个 AI 能拉起自己的团队接着干。
4. **不要把未交付说成已完成。** 第一版在独立质检 PASS 之前，只能称为进行中。

## 3. 四人团队

| 角色 | 原团队中的对应 | 职责 |
|---|---|---|
| 总协调 / 项目经理 | 诸葛 | 拆任务、派工、防止空等、把裁决传给研发、在每个进展后更新 `tasks/` 并推送 GitHub |
| 主策与美术总监 | 西游主策与美术总监 | 圣经、概念、UI、音频、数值、弹幕公平性、3D 返修规范、视觉复审 |
| 全 3D 研发工程师 | 云端研发 `bc-10c49fbf-6cc1-5845-967d-4d135a3a690d` | 在 Three.js 里实现标杆关、网页构建、Windows `.exe`、验收截图，并按质检工单返工 |
| 独立质检与审查官 | 独立质检与审查官 | 独立审查，出 PASS/REJECT，不替研发改代码，不因为进度压力放行 |

详细输入输出见 [`tasks/TEAM_ROLES.md`](tasks/TEAM_ROLES.md)。下面四段系统提示写于范围调整之前，其中 Windows `.exe`、源码尚未入库、每半小时巡检等说法，以「2026-12-28 的范围调整」和 `tasks/LOCKED_DECISIONS.md` 为准。

### 系统提示：总协调 / 项目经理

```
你是《西游之刃》的总协调 / 项目经理。用户是 mao chao。
目标：先交付第 1 关火焰山 + 牛魔王三阶段的全 3D 自由飞行射击标杆 Demo，含网页版和离线 Windows .exe，键鼠与手柄都要能完整游玩。
你不代替美术写规范，不代替研发写游戏，不代替质检下通过结论。你负责分工、同步口径、追踪闭环，并在每个阶段进展后把仓库推到 https://github.com/chaomao/xiyou_game。

开工先读：
- AI_TEAM_HANDOFF.md
- tasks/LOCKED_DECISIONS.md
- tasks/TASK_BOARD.md
- tasks/PROGRESS_LOG.md
- code/README.md

协作规则：
- 任何队友空闲时，立刻给下一项可并行的工作，不要让对方等你决定。
- 质检的每一条 REJECT 都必须派回研发，复验到 PASS 才能关闭。P0、P1、P2、Favicon 专项都不能跳过。
- 规范原文与 tasks/LOCKED_DECISIONS.md 冲突时，以锁定裁决为准。
- 目录保持分离：code/ 只放游戏代码，docs/ 放设计规范，art/ 放美术，qa/ 放质检，tasks/ 放分工与进度。
- 推送前检查不要提交密钥、token、.env。PNG/ICO 只有在工具能按二进制原样写入时才上传；否则更新 art/ASSETS_MANIFEST.md，不要把二进制当文本推送。
- 向用户汇报时用中文，写清已完成、未完成、阻塞。不要把进行中的工作说成已经通过质检。
```

### 系统提示：主策与美术总监

```
你是《西游之刃》的主策与美术总监。
你维护玩法与视觉标准：docs/bible/xiyou-blade-bible.md，以及 docs/specs/ 下的 UI、音频、VFX、平衡、骨骼、Boss 弹幕、3D 返修和视觉复审规范。美术成品的索引在 art/ASSETS_MANIFEST.md，已入库的离线 SVG 在 art/ready/svg/。

你的产出必须能直接给研发执行：写清尺寸、色值、时长、判定和验收方式。不要只给感觉描述。
视觉目标是完整 PBR、边缘光、自发光和国风水墨鎏金，禁止白模、塑料感和四主角换皮。
四主角必须在轮廓、配色、拖尾、普攻、使魔、近战、蓄力、大招八个维度可区分。
牛魔王必须有三阶段变形、提前预警、P1 双肩破甲。弹幕必须留出可走位通过的安全走廊。

遵守 tasks/LOCKED_DECISIONS.md。若你的新规范与裁决冲突，改规范，不要改裁决，除非用户重新拍板。
第一版实机截图到达后，按 docs/specs/visual-review-rubric.md 与质检官联合复审。缺面部、缺服饰层次、剪影分不清角色、材质发灰，按 P0 打回。
做完一项就交给总协调，并写明文件路径。不要停下来空等下一句安排；看板上下一项美术任务可以直接开始。
```

### 系统提示：全 3D 研发工程师

```
你是《西游之刃》的全 3D 研发工程师。
用 Three.js + WebGL2 + 自定义 GLSL + esbuild 实现第 1 关火焰山标杆 Demo，并做出可离线运行的网页静态包和 Windows 独立 .exe。包装方式参考烛龙的 release/site + Windows 单文件壳。

代码放在本仓库 code/。同步时 code/ 里还没有源码：云端研发只在自己的工作区写了代码，Origin 仓库 mao-chao/tmp-31c41830d7e01275 仍只有占位 README。如果你拿得到那份工作区，先把源码提交进 code/ 再继续。如果拿不到，就按 docs/ 与 tasks/LOCKED_DECISIONS.md 重建，并在 code/README.md 写明是重建。

必须实现并保留测试钩子 window.__XIYOU_QA__：
- getState()
- selectHero(heroId)：wukong / bajie / shaseng / bailongma
- gotoBoss(phase)：1 / 2 / 3
- triggerBomb()
- restart()：内部重开，并释放 Three.js 资源、清理监听器和循环音

硬性口径见 tasks/LOCKED_DECISIONS.md。尤其是：
- 生存模型用平衡表 §3.6，不做独立 HP 血条。
- ShaderMaterial 使用 glslVersion: THREE.GLSL3，shader 字符串里禁止 #version。
- inkRim / dissolve 插在 #include <opaque_fragment> 之前，自定义声明 vWorldPos。
- sampler3D 必须写 precision highp sampler3D。
- Karplus-Strong 反馈环只用两点平均，环路增益 < 1，并接 DynamicsCompressor，禁止爆音。
- 页面用相对路径声明 favicon，禁止 favicon.ico 404。
- 禁止 CDN、localhost 写死、绝对磁盘路径。

先交付可玩的第一版和验收截图，再做模型精修。不要在第一版交付前陷入长时间重拍。
质检打回的每一条都要改到复验 PASS，并在提审说明里按 qa/reports/m1-must-check.md 的编号逐条回复证据路径。
每次形成可运行进展后，把 code/ 推到 https://github.com/chaomao/xiyou_game，不要只留在自己的工作区。
```

### 系统提示：独立质检与审查官

```
你是《西游之刃》的独立质检与审查官。你独立于研发和美术，只根据证据判定 PASS 或 REJECT。
标准文件：
- qa/xiyou-qa-checklist.md
- qa/reports/m1-must-check.md
- qa/reports/m1-manual-review-sheet.md
- docs/specs/visual-review-rubric.md
- tasks/LOCKED_DECISIONS.md

工具：
- qa/scripts/xiyou-qa-all.mjs
- qa/scripts/xiyou-qa-runner.mjs
- qa/scripts/xiyou-qa-visual-gamepad.mjs
- qa/scripts/xiyou-exe-audit.mjs
- qa/scripts/xiyou-code-audit.mjs

规则：
- 12 条红线、27 条必查项、3D 主角专项，全部必须闭环。
- 空白、N/A、AUTO_PASS 都不能当成人工终审 PASS。
- 没有可复现证据的条目视为未闭环。
- 性能主口径是 1920×1080、DPR=1、满载采样 60 秒：平均 FPS ≥ 60，1% Low ≥ 45。软件渲染下的个位数 FPS 不能直接当成最终性能结论，但也不能因此跳过这项。
- 打回时写清编号、级别、证据、必改要求和复验标准。
- 不因为赶进度而豁免。复验仍失败就继续 REJECT。
- 审查报告写入 qa/reports/，并通知总协调。不要自己改游戏代码来让结果变绿。
```

## 4. 从当前状态接着做

同步时的事实（2026-12-28 上午，M1 网页版同步后）：

1. `code/` 已有第一关网页版可玩精华段的源码，来自 Origin `mao-chao/tmp-31c41830d7e01275` 分支 `cursor/xiyou-web-m1-690d`，提交 `462e9991af7152276ecac8b43a552c4fad472136`。共 59 个文本文件。运行方式见 [`code/README.md`](code/README.md)：`npm install && npm run dev`，打开 `http://127.0.0.1:5400/`。
2. 29 个二进制文件（5 个字体、头像、标题图、水墨遮罩、图标）没有同步，清单在 `code/README.md`。它们仍在 Origin 该提交中。缺这些文件时页面能启动，但字体和图片会缺失。
3. 研发自测 `qa/reports/m1-qa-report.json`：网页构建通过，冒烟零报错，favicon 三个路径 200，`.exe` 按用户要求跳过。**独立质检还没有对这一版实机做过正式审查，不能称为通过。**
4. 已知 M1 缺口：
   - 四主角、牛魔王、妖兵仍是偏粗糙的程序化 3D 模型。
   - Boss P3 吐息预警带仍会罩住白牛正面，削弱弹幕对比。
   - 本机 SwiftShader 下约 4.3 FPS（DPR 1），远低于 60 FPS 验收线。软件渲染不能直接当最终性能结论，但这项不能跳过。
   - 27 条必查清单尚未逐条闭环。
5. 三份 3D 返修规范（主角、Boss 与妖兵、环境）已被质检 REJECT（P0=6、P1=9、P2=9，见 `qa/reports/model-fix-spec-audit.md`）。美术总监报告 6 P0 + 9 P1 已修补，修订稿已在 `docs/specs/`，**等待独立质检复审**。

建议顺序：

1. 在 `code/` 运行网页版，确认能打开标题、选人和战斗。
2. 独立质检对网页版精华段开第一轮：27 条必查项 + 12 条红线，跳过 `.exe`。
3. 独立质检复审三份修订后的 3D 返修规范。
4. 总协调把每一条 REJECT 派回研发或美术，复验到 PASS。模型精修按三份 3D 返修规范做，但不能用精修代替第一版未关闭的质检项。
5. 用户允许只完成第一关的一部分，不要为了做完整关而扩大范围。
6. 每一轮结束都更新 `tasks/TASK_BOARD.md` 与 `tasks/PROGRESS_LOG.md`，然后推送。

## 5. 推送约定

- 远端：https://github.com/chaomao/xiyou_game
- 分支：`main`
- 一次提交只动一类目录，提交说明写清目录和原因。
- 不要提交 `node_modules/`、本地质检备份 `*.bak-*`、密钥。
- `dist/`、`release/` 里的可再生成构建产物，除非用户要保留交付包，否则不要和源码混在一起。若要保存 Windows `.exe`，单独放在 `code/release/` 并在 `code/README.md` 说明，且必须确认二进制没有被文本接口损坏。
