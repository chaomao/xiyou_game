# 《西游之刃》离线国风矢量组件包（ready/svg）

100% 离线、零字体依赖：6 个 SVG 全部由手写 `<path>` 几何构成，**0 个 `<text>`、0 个 `@font-face`、0 个外部链接 / CDN**。Windows `.exe`（Electron / WebView）与任意浏览器离线渲染结果一致。

所有文件只有 `viewBox`，没有写死 `width` / `height`，尺寸完全由 CSS 控制。每个 `<defs>` ID 都带文件前缀（`seal-s-`、`seal-a-`、`seal-b-`、`seal-c-`、`title-frame-`、`ult-scroll-`），6 个文件共 30 个 ID，跨文件零重复，可同时内联进同一个 DOM。

> 接入方式：**推荐内联 `<svg>`**（可被 CSS 变量与动画驱动）。若用 `<img src>` 引用，外部 CSS 无法改变内部颜色，大招卷轴的印台会保持回退金色 `#D9A13B`。

## 文件一览

| 文件 | viewBox | 用途 | 1080p 推荐尺寸 | 720p 推荐尺寸 |
|---|---|---|---|---|
| `seal-s.svg` | `0 0 256 256` | 结算 S 级 · 至尊朱文鎏金边大印（`#C81E1E → #991B1B`，内圈鎏金 `#EAB308`，四角回纹） | `320×320`（规范基准 320） | `214×214` |
| `seal-a.svg` | `0 0 256 256` | 结算 A 级 · 朱文双线圆角方印（`#B82318`） | `320×320` | `214×214` |
| `seal-b.svg` | `0 0 256 256` | 结算 B 级 · 单线朱印（`#A62626`），四角菱形缺口 | `320×320` | `214×214` |
| `seal-c.svg` | `0 0 256 256` | 结算 C 级 · 古朴暗朱印（`#8C2D2D`），石刻崩边 | `320×320` | `214×214` |
| `title-ornament-frame.svg` | `0 0 720 340` | 标题页左上留白区饰框：四角鎏金云纹、上下鎏金笔锋分隔线、羽化暗墨晕底、右下竖式朱砂小印 | `691×302` | `461×202` |
| `ultimate-scroll-frame.svg` | `0 0 360 960` | 保险大招 1200ms 竖排书法切入的斜切水墨卷轴底框 | `315×840` | `210×560` |

印文 S / A / B / C 为朱文（红字），笔画等粗、端头方切，仿篆刻刀味；做旧质感由 `feTurbulence` + `feDisplacementMap` 边缘抖动、颗粒镂空与遮罩崩点共同完成。四枚印各自带 −3° / +2° / −2° / +3° 的轻微落印倾斜。

## 结算大印砸落（stamp-drop）

规范 §5.3：中心 `(300, 420)`，`320×320`，`scale(2.2) → 1.0`，`180ms`，落地微震 + 朱砂飞溅。

```html
<div class="result-seal"><!-- 内联 seal-s.svg / seal-a.svg / seal-b.svg / seal-c.svg --></div>
```

```css
.result-seal{position:absolute;left:300px;top:420px;width:320px;height:320px;
  transform:translate(-50%,-50%);pointer-events:none}
.result-seal > svg{width:100%;height:100%;display:block;transform-origin:50% 50%}
.result-seal.drop > svg{animation:seal-stamp-drop 180ms cubic-bezier(.3,1.6,.5,1) both}
@keyframes seal-stamp-drop{
  0%{transform:scale(2.2) rotate(-8deg);opacity:0}
  70%{transform:scale(.96) rotate(1deg);opacity:1}
  100%{transform:scale(1) rotate(0);opacity:1}
}
```

720p 下容器改为 `214×214`，中心 `(200, 280)`。落地帧可叠加 UI 层 `±4px` 微震 90ms，与切入印章同一套手感。

## 标题饰框叠加坐标

`title-keyart.png` 为 1280×720，Logo 预留区 `x 6%–42%`、`y 18%–46%`。饰框按该区等比铺满：

```css
.title-ornament{position:absolute;left:6%;top:18%;width:36%;height:28%;pointer-events:none}
.title-ornament > svg{width:100%;height:100%;display:block;overflow:visible}
```

- 1080p：区域 `(115, 194)`，尺寸 `691×302`；720p：区域 `(77, 130)`，尺寸 `461×202`。
- 标题「西游之刃」运行时叠在框内中央（规范中心 `23.5%, 31.5%`），副标题在框下缘附近，菜单在 `y 55%` 以下，均不被饰框遮挡。
- 框内右下竖式朱砂小印对应规范印章位 `(40%, 40%)`，标题刷现完成后 `+120ms` 可单独对其做砸落。
- 晕底为 `#0E0A12` 低透明度径向渐变，边缘羽化到 0，不会出现硬边矩形。

## 大招卷轴与主角色

规范 §3：墨带约 `x ∈ [0, 560]`、`y ∈ [120, 960]`（1080p），整组倾斜 8°，整体不透明度 ≤ 0.88，墨带本身 ≤ 0.62（本卷轴墨底已控制在 0.62 以内）。

```html
<div class="ult-cutin" style="--hero-accent:#FFB703"><!-- 内联 ultimate-scroll-frame.svg --></div>
```

```css
.ult-cutin{position:absolute;left:120px;top:120px;width:315px;height:840px;
  transform:rotate(8deg);opacity:.88;pointer-events:none}
.ult-cutin > svg{width:100%;height:100%;display:block}
/* 主角镜像到右侧时 */
.ult-cutin.mirror{left:auto;right:120px;transform:rotate(-8deg) scaleX(-1)}
```

- 左下方形印台（含外发光）使用 `var(--hero-accent, #D9A13B)`。在 `.ult-cutin` 或 `document.documentElement` 上设置 `--hero-accent` 即可按主角换色：悟空 `#FFB703`、八戒 `#A855F7`、沙僧 `#2DD4BF`、白龙马 `#38BDF8`。未设置时回退鎏金 `#D9A13B`。
- 印台是预留底座，角色落款印（齐天 / 天蓬 / 卷帘 / 玉龙）由运行时叠在其上。
- 切入动画沿用规范时序：`0–140ms` 从 `translateX(-110%)` 滑入，`cubic-bezier(0.16, 1, 0.3, 1)`。
- 两侧鎏金笔锋与上下云头端饰固定为鎏金 `#FFE066 → #D9A13B → #8A5A12`，不随主角变色。

## 校验记录

- Python `xml.dom.minidom` 解析：6/6 通过，XML 格式良好。
- `<text>` 元素：0；`@font-face`：0；外部 `href` / `url()`：0（仅内部 `#id` 引用，且全部可解析）。
- `id` 总数 30，文件内与跨文件重复均为 0。
- 无 `width` / `height` 属性锁定。
- 渲染检查：Chrome 157 headless 逐个导出 PNG，在暗墨底与宣纸底上目视核对印章、标题框（叠在 `title-keyart.png` 留白区）与卷轴；主角四色 `--hero-accent` 内联换色已实测生效。
