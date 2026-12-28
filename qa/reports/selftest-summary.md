# xiyou-qa-runner 自测摘要

自测时间：2026-12-27 08:42 PT
命令：node /workspace/xiyou-qa-runner.mjs --url http://127.0.0.1:45911/ --fps-seconds 3 --restarts 3 --out-dir /tmp/xiyou-qa-selftest-out
退出码：0

- 6 张关键帧均为 1920×1080，且画面各不相同：标题 → 选人 → 实战 → 蓄力（左键按住 1300ms，方块放大）→ 保险（Q/E）→ Boss（gotoBoss 钩子）
- contact-sheet.png：2992×1470，3×2 标注拼图，由 Puppeteer 页面内 Canvas 合成
- FPS：Avg 60，1% Low 59.52，P95/P99 16.8ms，最大 16.8ms，>50ms 尖刺 0，180 帧；渲染器为 ANGLE llvmpipe（软件渲染）
- 错误：uncaught 0 / console.error 0 / WebGL 0 / HTTP 0
- 3 次重开（通过 __XIYOU_QA__.restart 钩子）：基线堆 1.17MB，之后 1.20MB（+2.06% / +2.13% / +2.22%），监听器 16→16，节点 66→66
- qa-report.json 与 qa-report.md 均有效

反向测试：
- 错误页（主动抛出未捕获异常、console.error、WebGL 警告、404）：全部捕获，D3-08 判 REJECT
- 泄漏页（每次重开保留内存并新增监听器）：堆 +56.6% / +113.1% / +169.6%，监听器 79→129→179→229，D3-09 判 REJECT；加 --strict-exit 时退出码 3
- 无钩子页面：通过按钮文字进入流程，3 次重开均点击“重新开始”按钮
