# 游戏源码

## 同步状态：源码尚未进入本仓库

核对时间：2026-12-28 上午（UTC+8）。

- 云端研发：`bc-10c49fbf-6cc1-5845-967d-4d135a3a690d`
- 它的 Origin 草稿仓库：`mao-chao/tmp-31c41830d7e01275`
- Origin 分支：只有 `main`
- Origin 提交：只有 `be72a5c4144da2cea69da40d27d33bb1e56a339a`，说明为 Initialize project
- 该提交的树里只有一个 59 字节的 `README.md`，内容是占位的 “New project / This repo was created by a Cursor cloud agent.”
- 研发本地曾创建分支 `cursor/xiyou-blade-flagship-690d`，但 Origin 上没有这个分支。
- 本机没有这份游戏源码的副本。研发操作记录里能看到文件路径和命令，但编辑内容没有保存在记录中，所以不能从记录还原源码。

结论：**代码仍待云端研发推送。** 在源码进入 `code/` 之前，不要把本目录当成可构建的游戏工程。

研发记录的最后时间是 2026-12-28 02:34（UTC+8），停在 Boss 截图重拍。早上已要求它继续。如果之后它把代码推到了 Origin 或本仓库，以更新后的提交为准，并在 `tasks/PROGRESS_LOG.md` 补记。

## 从操作记录看到的工程结构

工作目录是云端环境中的 `/agent/repos/tmp-31c41830d7e01275`。下列路径在其读写记录中出现过，不代表已经过质检，也不代表文件此刻仍完整。

```
index.html
package.json
.gitignore
README.md
src/main.js
src/gfx/engine.js
src/gfx/glsl.js
src/world/world.js
src/actor/heroes.js
src/actor/foes.js
src/actor/mesh.js
src/game/play.js
src/game/input.js
src/game/kit.js
src/game/waves.js
src/game/boss-fight.js
src/game/boss-patterns.config.js
src/game/stage1-balance.config.js
src/game/camera-rig.js
src/game/rig-camera.config.js
src/game/dispose.js
src/fx/vfx.js
src/fx/vfx.config.js
src/audio/audio.js
src/ui/ui.js
src/ui/ui.css
src/ui/svg-pack.js
tools/build.mjs
tools/serve.mjs
tools/qa.mjs
tools/shader-check.mjs
tools/smoke.mjs
tools/chrome.mjs
tools/fps.mjs
tools/shot.mjs
tools/profile.mjs
tools/debug-cam.mjs
tools/real.mjs
build/win/Xiyou.cs
build/win/说明.txt
build/win/icon.ico
assets/fonts/          # 子集 woff2 与 OFL 说明
assets/icons/          # favicon 与 app.ico
assets/portraits/
assets/svg/
assets/ui/
shots/
dist/
release/
```

技术路线：Three.js、WebGL2、自定义着色器、esbuild 打包。本地服务用 `node tools/serve.mjs`，端口由 `PORT` 指定，记录里用过 5400、5433、5444。自检打包用过：

```bash
npx esbuild src/main.js --bundle --format=esm --outfile=/tmp/xiyou-check.js --loader:.css=text --loader:.glsl=text --target=es2022
node tools/qa.mjs
node tools/build.mjs
```

Windows 壳源码是 `build/win/Xiyou.cs`，编译器记录里检查过 `mcs`。构建脚本会检查子集字体是否存在，缺字体时构建失败。这些命令来自研发过程，正式交付命令以源码入库后的 `package.json` 和 `tools/build.mjs` 为准。

## 源码到位后应补的说明

1. 安装与本地启动。
2. 网页静态包输出目录。
3. Windows `.exe` 构建命令和产物路径。
4. `window.__XIYOU_QA__` 是否具备 `getState`、`selectHero`、`gotoBoss`、`triggerBomb`、`restart`。
5. 当前对应的 Git 提交。
6. 尚未关闭的质检项，链接到 `qa/reports/`。

## 验收截图

研发产物里有 `01-title-select.png` 至 `06-contact-sheet.png`。它们没有放进本仓库，哈希见 `art/ASSETS_MANIFEST.md`。这些图不是独立质检通过的证明。
