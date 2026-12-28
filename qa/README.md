# 质检

独立质检的标准、脚本和报告。游戏源码不放这里。

## 铁律

质检提出的每一条都必须改到 PASS。P0、P1、P2、Favicon 专项都不能用「后续再修」或降级豁免跳过。`AUTO_PASS` 不等于人工终审 PASS。空白或 N/A 按 REJECT 计。

## 文件

- [`xiyou-qa-checklist.md`](xiyou-qa-checklist.md)：Pass/Reject 手册，覆盖 12 条红线。

### scripts/

零第三方依赖的 Node 脚本。仓库内路径如下。脚本若写死了 `/workspace/...`，在别的机器上改成仓库内相对路径，或从仓库根目录按下面的参数调用。

| 脚本 | 作用 |
|---|---|
| `scripts/xiyou-qa-runner.mjs` | 运行时：FPS、报错、关键帧、重开内存、像素体检、虚拟手柄 |
| `scripts/xiyou-qa-visual-gamepad.mjs` | 虚拟手柄回归与截图像素体检，可只传截图目录离线跑 |
| `scripts/xiyou-exe-audit.mjs` | 离线零 CDN、相对路径、Windows `.exe` 静态审计 |
| `scripts/xiyou-code-audit.mjs` | 源码静态检查：`#version`、inkRim/dissolve 注入、`sampler3D` 精度、Karplus-Strong、QA 钩子、dispose |
| `scripts/xiyou-qa-all.mjs` | 总控，串联上面的工具，合并 27 条必查骨架，输出 `qa-master-report.md/json` |

```bash
node qa/scripts/xiyou-qa-all.mjs \
  --url <可玩URL> \
  --root <源码或发布目录> \
  --out-dir qa/reports/m1 \
  --require-exe --fps-seconds 60 --restarts 3 --strict-exit
```

满载性能口径是 `--fps-seconds 60`。更短的采样不能用来给红线 #5 判 PASS。

### reports/

- `spec-consistency-audit.md`：开工前规范交叉审计，P0=5、P1=13、P2=8。
- `m1-must-check.md`：首版 27 条必查闭环清单。
- `m1-manual-review-sheet.md`：人工终审底稿，勾选栏留空，等第一版实机。
- `selftest-summary.md`：质检脚本自己的正反自测摘要，不是对游戏的审查结论。

- `model-fix-spec-audit.md`：3D 模型返修规范交叉审查，2026-12-28 09:32（UTC+8）。结论 REJECT，P0=2、P1=6、P2=7。两条 P0 都是按返修规范原文会编译失败的着色器写法。这些条目同样必须改到 PASS，不能跳过。
