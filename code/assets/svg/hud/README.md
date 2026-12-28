# 战斗 HUD 离线矢量图标

目录：`/workspace/xiyou-art/ready/svg/hud/`

全部为纯 `<path>` 矢量，零 `<text>`、零 `@font-face`、零外部 URL / 外部字体。每个文件的 `<defs>` id 都以文件名作前缀，内联到同一页面时不会和 `ready/svg/` 下的印章、标题饰框、大招卷轴互相覆盖。

统一 `viewBox="0 0 64 64"`，根节点不写 `width` / `height`，尺寸完全交给 CSS。

## 文件清单

| 文件 | 用途 | 画面要点 |
| --- | --- | --- |
| `hud-life-jade.svg` | 残机玉佩 | 青绿玉璧（`#2DD4BF` → `#0F766E`），鎏金云纹外框（`#FFF3B0` → `#D9A13B`），下方朱红流苏结（`#B82318`） |
| `hud-spirit-lotus.svg` | 元神莲灯 | 金红莲灯：灯芯 `#FFE066`，莲瓣 `#D9A13B`，底座 `#B82318` |
| `hud-bomb-orb.svg` | 乾坤宝珠（保险） | 朱红金珠（`#D62828` / `#FFB703`），外绕金焰，珠心太极旋纹 |
| `hud-power-bead.svg` | 法宝灵珠（火力升级） | 灵珠由 `#FFFDF5` 热核过渡到 `#FFB703`、`#D9A13B`，两侧新月灵光 |
| `hud-graze.svg` | 擦弹（Graze） | 电光金擦过弧线加星芒（`#FFE066` / `#38BDF8`） |
| `hud-combo.svg` | 连击（Combo） | 交叉金刃叠在上升墨焰冠上（`#FF6B00` / `#FFE066` / `#B82318`） |
| `hud-skill-wukong.svg` | 孙悟空技能 | 斜置鎏金如意金箍棒，两侧凤翅火焰弧（`#FFB703` / `#B82318`） |
| `hud-skill-bajie.svg` | 猪八戒技能 | 九齿钉耙耙头剪影，两侧紫电（`#A855F7` / `#C89B3C`） |
| `hud-skill-shaseng.svg` | 沙和尚技能 | 月牙铲居中，外圈九颗骨白与玉青骷髅念珠（`#2DD4BF` / `#E2E8F0`） |
| `hud-skill-bailongma.svg` | 白龙马技能 | 双银蓝灵剑，两侧冰蓝龙须浪带（`#38BDF8` / `#E8F1F5`） |

## 推荐内联尺寸

| 类别 | 1080p | 720p |
| --- | --- | --- |
| 状态图标（残机、元神莲灯、宝珠、灵珠、擦弹、连击） | 28–36 px | 20–26 px |
| 主角技能徽章（四张 `hud-skill-*.svg`） | 44–52 px | 32–38 px |

24 px 与 32 px 下轮廓仍可分辨。不要低于 20 px，否则流苏、念珠和耙齿会糊成一团。

示例：

```html
<img class="hud-icon" src="svg/hud/hud-life-jade.svg" alt="">
```

```css
.hud-icon { width: 32px; height: 32px; display: block; }
.hud-skill { width: 48px; height: 48px; display: block; }
@media (max-height: 800px) {
  .hud-icon { width: 22px; height: 22px; }
  .hud-skill { width: 34px; height: 34px; }
}
```

内联 `<svg>` 时保留各自的 `id` 前缀，不要改成共用 id。

## 明暗状态

用 CSS 控制，不要改 SVG 填色。

```css
.hud-icon.is-active {
  opacity: 1;
  filter: drop-shadow(0 0 4px rgba(255, 224, 102, 0.55));
}
.hud-icon.is-dimmed {
  opacity: 0.32;
  filter: grayscale(0.65) brightness(0.7);
}
.hud-icon.is-empty {
  opacity: 0.18;
  filter: grayscale(1) brightness(0.55);
}
.hud-skill.is-ready {
  opacity: 1;
  filter: drop-shadow(0 0 6px rgba(255, 183, 3, 0.7));
}
.hud-skill.is-cooldown {
  opacity: 0.4;
  filter: grayscale(0.8) brightness(0.65);
}
```

- 残机：剩余命数用 `is-active`，已损失的槽位用 `is-empty`，不要直接删掉图标以免 HUD 跳动。
- 保险乾坤宝珠：可用 `is-active`，已消耗 `is-dimmed`。
- 技能徽章：就绪 `is-ready`，冷却 `is-cooldown`。

## 锁定口径：元神灯数

**元神灯数 = 火力等级 − 1**

| 火力等级 | 点亮的元神莲灯 |
| --- | --- |
| Lv1 | 0 |
| Lv2 | 1 |
| Lv3 | 2 |
| Lv4 | 3 |

HUD 固定预留 3 个莲灯槽。未点亮的槽位保留 `hud-spirit-lotus.svg` 并加 `is-empty`，不要按火力等级直接画 1–4 盏。
