# 《西游之刃》

全 3D 自由飞行射击游戏。把《西游记》的角色与火焰山，和彩京《战国之刃》的街机射击、近战、蓄力、保险内核合在一起。当前目标是先做出第 1 关「火焰山·熔岩云海」加牛魔王三阶段的标杆 Demo，交付网页版（2026-12-28 起只做网页版，Windows 独立 `.exe` 先不做）。

本仓库是给后续 AI 团队接手用的备份。**代码、设计文档、美术、质检、任务分工分开放。** 接手时先读本页，再读 [`AI_TEAM_HANDOFF.md`](AI_TEAM_HANDOFF.md)。

同步时间：2026-12-28 上午（UTC+8）。

## 目录

| 目录 | 放什么 | 不放什么 |
|---|---|---|
| [`code/`](code/README.md) | 第一关网页版可玩精华段源码（Origin `cursor/xiyou-web-m1-690d` @ `462e9991`）。29 个二进制资源未同步，见该目录说明 | 设计文档、质检报告 |
| [`docs/`](docs/README.md) | 圣经、美术/UI/音频/VFX/平衡/骨骼/Boss/3D 返修规范、参考工程说明 | 任务看板、质检脚本 |
| [`art/`](art/ASSETS_MANIFEST.md) | 已入库的离线 SVG；PNG/ICO 因接口只能写文本，只登记在清单里 | 源码 |
| [`qa/`](qa/README.md) | 质检手册、自动化脚本、审计报告、首版必查清单和人工终审底稿 | 游戏源码 |
| [`tasks/`](tasks/TASK_BOARD.md) | AI 团队角色、任务看板、已锁定裁决、进度日志 | 规范正文 |

```
.
├── README.md
├── AI_TEAM_HANDOFF.md
├── code/
│   └── README.md
├── docs/
│   ├── README.md
│   ├── bible/xiyou-blade-bible.md
│   ├── specs/          # 设计与返修规范
│   └── research/       # 《烛龙》Windows 说明等参考笔记
├── art/
│   ├── ASSETS_MANIFEST.md
│   └── ready/svg/      # 印章、标题饰框、大招卷轴、HUD 图标
├── qa/
│   ├── README.md
│   ├── xiyou-qa-checklist.md
│   ├── scripts/
│   └── reports/
└── tasks/
    ├── TEAM_ROLES.md
    ├── TASK_BOARD.md
    ├── LOCKED_DECISIONS.md
    └── PROGRESS_LOG.md
```

## 另一个 AI 如何立刻接手

1. 读 [`AI_TEAM_HANDOFF.md`](AI_TEAM_HANDOFF.md)，按里面的四份系统提示拉起团队：总协调、主策与美术总监、全 3D 研发、独立质检。
2. 读 [`tasks/LOCKED_DECISIONS.md`](tasks/LOCKED_DECISIONS.md)。用户决定和质检裁决优先于任何规范原文。
3. 读 [`tasks/TASK_BOARD.md`](tasks/TASK_BOARD.md) 和 [`code/README.md`](code/README.md)，确认网页版精华段的交付状态和已知缺口。
4. 不要把「有截图」当成「已通过质检」。27 条必查项和 12 条红线都必须改到 PASS，不能跳过。
5. 每完成一个阶段，就把对应目录的更新推回 https://github.com/chaomao/xiyou_game ，并在 `tasks/PROGRESS_LOG.md` 追加一条带 UTC+8 时间的记录。

## 当前状态（同步时）

- 设计、美术规范和质检工具已经齐备，见 `docs/`、`art/`、`qa/`。
- 云端研发 `bc-10c49fbf-6cc1-5845-967d-4d135a3a690d` 在自己的工作区写出了游戏代码，但 Origin 草稿仓库 `mao-chao/tmp-31c41830d7e01275` 的 `main` 仍只有初始化提交 `be72a5c4144da2cea69da40d27d33bb1e56a339a` 和占位 `README.md`。**游戏源码没有进入本仓库。**
- 该研发在 2026-12-28 02:38（UTC+8）左右停在重拍截图中途。产物目录里有标题选人、主角展示、战斗、蓄力大招、Boss、拼图，但 Boss 图在停机前仍是旧图，Windows 安装包也还没作为交付物确认。第一版标杆关还不能算可玩交付，也还没经过独立质检。
- 早上额度恢复后，原协调方已让云端研发从停下的地方继续。本仓库同步时，Origin 上仍然没有源码提交。

## 二进制说明

PNG、ICO、截图没有放进仓库。GitHub 文本写入接口不能安全保存二进制。路径、尺寸和 SHA-256 见 [`art/ASSETS_MANIFEST.md`](art/ASSETS_MANIFEST.md)。SVG 已完整入库。
