# 任务看板

更新时间：2026-12-28 上午（UTC+8）
状态只反映本次同步时能核实的事实。

## 已完成

| 事项 | 负责 | 位置 |
|---|---|---|
| 美术与玩法圣经，含 12 条红线 | 主策与美术总监 | `docs/bible/xiyou-blade-bible.md` |
| UI 书法规范、音频分轨、VFX/弹幕规范 | 主策与美术总监 | `docs/specs/` |
| 第一关波次平衡表、骨骼与镜头规范、第 2–3 关蓝图 | 主策与美术总监 | `docs/specs/` |
| 标题、四主角、Boss、妖兵、场景、弹幕标杆等概念图 | 主策与美术总监 | 未入库，见 `art/ASSETS_MANIFEST.md` |
| 应用图标、头像总图、牛魔王 9 组弹幕手册 | 主策与美术总监 | 手册在 `docs/specs/boss-bull-king-attack-patterns.md`；图片见清单 |
| 成品头像、多尺寸图标、`app.ico` | 主策与美术总监 | 未入库，见清单。八戒、沙僧头像已返修 |
| 离线 SVG 印章、标题饰框、大招卷轴、HUD 图标 | 主策与美术总监 | `art/ready/svg/` |
| 视觉复审对照卡、四主角 3D 返修规范、Boss 与四妖兵 3D 返修规范 | 主策与美术总监 | `docs/specs/` |
| QA 手册 | 独立质检 | `qa/xiyou-qa-checklist.md` |
| 运行时、手柄/像素、exe、源码审计和总控脚本 | 独立质检 | `qa/scripts/` |
| 规范交叉审计、27 条必查清单、人工终审底稿 | 独立质检 | `qa/reports/` |

## 进行中

| 事项 | 负责 | 状态 |
|---|---|---|
| 第一版标杆关 | 云端研发 | 未正式交付。2026-12-28 02:38（UTC+8）左右停在 Boss 截图重拍。早上额度恢复后已要求从停下处继续。源码仍未推到 Origin，也未进入本仓库 `code/`。 |
| Windows `.exe` | 云端研发 | 工程里已有 `tools/build.mjs` 与 `build/win/Xiyou.cs` 的编写痕迹，但没有确认可交付的安装包。 |
| 模型返修规范复核 | 独立质检 | 已写出 `qa/reports/model-fix-spec-audit.md`。结论 REJECT：P0=2、P1=6、P2=7。返修规范需先纠偏。 |
| 场景 3D 返修规范 | 主策与美术总监 | 已写出 `docs/specs/environment-3d-fix-spec.md`。尚未经过独立质检。 |
| 本仓库备份 | 总协调 | 文档、SVG、质检和任务资料本次入库。代码待研发推送。 |

## 下一步队列

1. 把云端研发工作区中的源码取回并放入 `code/`，然后推送。取不回则按规范重建，并标明是重建。
2. 研发完成第一版：Boss 三阶段新截图、网页包、Windows `.exe`、favicon 不 404、`window.__XIYOU_QA__` 五个钩子。
3. 质检官按 27 条必查项 + 12 条红线开第一轮，填写 `qa/reports/m1-manual-review-sheet.md`。
4. 美术总监按 `docs/specs/visual-review-rubric.md` 做视觉复审，重点看 3D 主角是否仍偏粗糙。
5. 所有 REJECT 返工并复验，直到全部 PASS。
6. 第一版问题关闭后，再按两份 3D 返修规范做模型精修，精修结果同样要过质检。
7. 每个节点更新本看板和进度日志，并推送 GitHub。

## 质检关闭门槛

第一版只有同时满足下面条件，才能称为通过：

- 12 条红线全部人工 PASS。
- `qa/reports/m1-must-check.md` 的 27 条全部 PASS，包括 P2 和 Favicon。
- 3D 主角专项没有「缺面部、缺服饰层次、剪影分不清、材质发灰」。
- 网页包与 Windows `.exe` 离线可运行，零 CDN，零资源 404。
- 1080p、DPR=1、满载 60 秒：平均 FPS ≥ 60，1% Low ≥ 45。
- 提审说明按编号给出证据。缺证据即未闭环。
