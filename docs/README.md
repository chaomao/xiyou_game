# 设计与规范

这里只放设计、美术、音频、特效、平衡和返修规范。任务状态在 `tasks/`，质检结论在 `qa/`。

规范原文如果和 `tasks/LOCKED_DECISIONS.md` 冲突，以锁定裁决为准，并把规范改到与裁决一致。

## bible/

- [`xiyou-blade-bible.md`](bible/xiyou-blade-bible.md)：火焰山标杆关美术与玩法圣经。含操控、四主角、关卡三段、四妖兵、牛魔王三阶段，以及 12 条硬性红线。

## specs/

| 文件 | 内容 |
|---|---|
| `ui-calligraphy-spec.md` | 国风 UI、书法、HUD 安全区、选人台、结算印 |
| `audio-cue-sheet.md` | 程序化国风音频与音效分轨 |
| `vfx-shader-and-bullet-spec.md` | 弹幕可读性、GLSL、Bloom、溶解。着色器写法以锁定裁决为准 |
| `stage1-wave-and-balance-table.md` | 第一关逐秒波次与数值。生存模型以 §3.6 为准 |
| `hero-3d-rig-and-animation-spec.md` | 四主角骨骼、飞行动态、镜头。顿帧范围以骨骼规范的分层方案为准；不设撞车的独立 Focus 键 |
| `boss-bull-king-attack-patterns.md` | 牛魔王 9 组弹幕与安全走廊 |
| `hero-3d-model-fix-spec.md` | 四主角 3D 模型返修 |
| `boss-and-enemies-3d-fix-spec.md` | 牛魔王三阶段与四妖兵 3D 返修 |
| `visual-review-rubric.md` | 首版视觉联合复审对照卡 |
| `roadmap-stages-2-3.md` | 第 2、3 关扩展蓝图。标杆关通过前不要开工 |

- `environment-3d-fix-spec.md`：火焰山场景 3D 精修规范，09:32（UTC+8）写出，已一并入库。它与两份角色/Boss 返修规范一起用于第二轮精修。

`docs/specs/hero-3d-model-fix-spec.md` 与 `boss-and-enemies-3d-fix-spec.md` 已被质检交叉审查打回，见 `qa/reports/model-fix-spec-audit.md`（P0=2、P1=6、P2=7，结论 REJECT）。在这些条目改到与锁定裁决一致之前，不要按返修规范原文实现着色器。

## research/

- `zhulong__build__win__说明.txt`：参考作《烛龙》Windows 版说明，用来对照离线 `exe` 的交付形态。
- `REFERENCE.md`：参考仓库与没有入库的原始抓取说明。

《烛龙》源码来自公开仓库 https://github.com/stofancy/creative_workshop 的 `zhulong/`。本仓库不复制那份第三方源码。需要对照实现时直接打开该仓库。
