# 美术资产清单（二进制未入库）

> 生成时间：2026-12-28 上午（UTC+8）
> 原因：本次同步使用的 GitHub 写入接口（`push_files` / `create_or_update_file`）只接受文本内容，接口说明明确要求不要自行 base64。把 PNG/ICO 当 UTF-8 文本推送会损坏文件，因此 **所有 PNG、ICO、tar.gz 都没有写入本仓库**。
> 下表记录原始路径、尺寸、字节数和 SHA-256，便于接手方核对拿到的文件是否就是这一版。SVG 是文本，已完整放在 `art/ready/svg/`。

## 如何取得二进制

这些文件目前只在原协作环境的 `/workspace/xiyou-art/` 下。接手的 AI 如果拿不到那台机器，需要请用户重新提供，或等云端研发把已经拷进游戏工程的副本随源码一起提交到 `code/`。云端研发工作区里已经出现过这些副本路径（来自其操作记录，尚未推送到任何远端）：

- `assets/icons/favicon-32.png`、`assets/icons/favicon-64.png`、`assets/icons/app-icon-256.png`、`assets/icons/app.ico`、`assets/icons/favicon.ico`
- `assets/portraits/portrait-wukong.png`、`portrait-bajie.png`、`portrait-shaseng.png`、`portrait-bailongma.png`
- `assets/title-keyart.png`、`assets/app-icon-512.png`、`assets/svg/`、`assets/svg/hud/`

拿到文件后，用 `sha256sum` 对照下表。哈希不一致说明不是本清单记录的版本（八戒、沙僧头像在 01:39–01:44 返修过，旧版哈希不同）。

## 概念参考图

| 原路径 | 尺寸 | 字节 | SHA-256 | 用途 |
|---|---|---:|---|---|
| `/workspace/xiyou-art/title-keyart.png` | 1280×720 | 1401098 | `cb8cfb690a6231b1a94ff01f31c6523750f9badecfdf2d74985218a8a24aef34` | 标题页水墨鎏金主视觉，左侧暗墨留白给标题饰框 |
| `/workspace/xiyou-art/hero-wukong.png` | 1280×720 | 1669050 | `b5bf44981953c8580ca6d9d1081fb3e07910d17414eea586fff985c769f7353e` | 孙悟空 3D 造型参考 |
| `/workspace/xiyou-art/hero-bajie.png` | 1280×720 | 1613786 | `bdf722aaf7e75b780a2d51a856e984b8f76869dccadad56ddbe634f0d0d927a6` | 猪八戒 3D 造型参考 |
| `/workspace/xiyou-art/hero-shaseng.png` | 1280×720 | 1368188 | `303f30d7f1f18517c41d64087748fe9a0c30d330cbff008215cd3e07d31220bf` | 沙和尚 3D 造型参考 |
| `/workspace/xiyou-art/hero-bailongma.png` | 1280×720 | 1493022 | `5abcd89d11917a8370a741852fad8a2d3f34f4f404bd7918e572357f86465358` | 白龙马 3D 造型参考 |
| `/workspace/xiyou-art/boss-bull-king-p1p2.png` | 1280×720 | 1801258 | `078bd0f5ef05dfc4c7cb7e66323f3da3748b8794b2be26bd7fb048d012c47154` | 牛魔王 P1 大力王战身 / P2 烈焰魔尊 |
| `/workspace/xiyou-art/boss-bull-king-p3-white-ox.png` | 1280×720 | 1587663 | `e6656896edc3009d7e4d3b6857df17b692a76b7c71d254a7dc51ce530b26fa02` | 牛魔王 P3 太古白牛真身 |
| `/workspace/xiyou-art/enemies-flaming-mountain.png` | 1280×720 | 1550585 | `b06d7c9085e1e77efc0c9a5ffd1ee7ca185fa0c6c064d1a91df561cfe72864e8` | 火焰山四妖兵 |
| `/workspace/xiyou-art/env-flaming-mountain.png` | 1280×720 | 1543866 | `6468c99b3d9e849bf398c12cd7c9d753782234591f4a5b2c3de8247378707140` | 火焰山场景与四层纵深 |
| `/workspace/xiyou-art/vfx-bomb-showcase.png` | 1280×720 | 1907803 | `1ea7f8f5897e628df526bd34caa2ce71ed31832124647a9df66f464ec09cf73f` | 越肩实战与敌弹高对比可读性标杆 |
| `/workspace/xiyou-art/hero-portraits-sheet.png` | 1280×720 | 1931159 | `5c540fc0eaf3eee021c3905ccbd5a795e8da097365f8ffd5239c63871adac11e` | 四主角半身头像参考总图（左至右：悟空、八戒、沙僧、白龙马） |
| `/workspace/xiyou-art/app-icon-512.png` | 512×512 | 437409 | `30ce1ec948434e515d3ec3bab6cee6434a28ddaf9131f55f70fea4c5c3e49669` | 应用图标源图，无文字 |

前 10 张是主视觉锚点。头像总图与 512 图标是随后补的参考，一并列出。

## 即插即用成品（`ready/`）

| 原路径 | 尺寸 | 字节 | SHA-256 | 用途 |
|---|---|---:|---|---|
| `/workspace/xiyou-art/ready/portrait-wukong.png` | 320×320 | 217455 | `d657ed4360834a78bf7ff341a5a1cf14ca0a528b60dd77b04acfd7f64f3c67ac` | 选人 / 大招立绘 |
| `/workspace/xiyou-art/ready/portrait-bajie.png` | 320×320 | 205117 | `0ff8d285ee4459083786b9b77d0272121f19e3cbf983ce46bb36e1008886e118` | 返修版，补全顶边头冠 |
| `/workspace/xiyou-art/ready/portrait-shaseng.png` | 320×320 | 215614 | `c49d0d0a2ee74f848dcfacea5ae4585b0fce90e919ef80ff94830910412ff666` | 返修版，长须完整收入方框 |
| `/workspace/xiyou-art/ready/portrait-bailongma.png` | 320×320 | 192178 | `3ca81af2e13db1e8f86f7094b7b07a6f0ce49f8534ce3b508c834ad175daf6cc` | 选人 / 大招立绘 |
| `/workspace/xiyou-art/ready/favicon-32.png` | 32×32 | 2635 | `4520602a84c40ffc6ccc5d59d995f07bb2645c5067d824e5a9812e00da86f0ce` | 网页图标，必须用相对路径声明，禁止 favicon 404 |
| `/workspace/xiyou-art/ready/favicon-64.png` | 64×64 | 9200 | `4443dc275573f996f9658aae99283bf56133c59dabc70f6c3ae3b1fd89ce6d7d` | 网页图标 |
| `/workspace/xiyou-art/ready/app-icon-256.png` | 256×256 | 128262 | `6b8b0b199fae5ac7410b250495ab12e896d80a9b61bb0d605d242ba8fe1cdeea` | Windows 图标中间尺寸 |
| `/workspace/xiyou-art/ready/app.ico` | 16/32/48/64/128/256，6 档 32bpp | 181900 | `1c379416138534855a938f5b11cc8f5cc3b7f64ad13a46157423bc20470222d0` | Windows `.exe` 图标 |
| `/workspace/xiyou-art/ready/verify-portrait-bajie.png` | 680×360 | 434670 | `9d3725ca0a1e11c2c2e974e6d9c9b50cdc4e1508341e5258e8147aafdabf7008` | 八戒头像返修前后对照，左旧右新 |
| `/workspace/xiyou-art/ready/verify-portrait-shaseng.png` | 680×360 | 431039 | `9f1b3ddda5a918bdff2f1d44f39116350ace3e12ce4f58eb870af593f2675b19` | 沙僧头像返修前后对照，左旧右新 |

## 已打包给研发的压缩包（同样未入库）

| 原路径 | 字节 | 内容 |
|---|---:|---|
| `/workspace/xiyou-art/xiyou-ready-assets.tar.gz` | 1156325 | 成品头像与多尺寸图标 |
| `/workspace/xiyou-art/xiyou-svg-ui.tar.gz` | 16816 | 印章、标题饰框、大招卷轴 SVG（SVG 本身已在本仓库） |
| `/workspace/xiyou-art/xiyou-hud-and-portraits-v2.tar.gz` | 431870 | 返修头像 + HUD SVG（SVG 本身已在本仓库） |

## 已入库的矢量资产

`art/ready/svg/`：`seal-s.svg`、`seal-a.svg`、`seal-b.svg`、`seal-c.svg`、`title-ornament-frame.svg`、`ultimate-scroll-frame.svg`、`README.md`。

`art/ready/svg/hud/`：残机玉佩、元神莲灯、乾坤宝珠、法宝灵珠、擦弹、连击、四主角技能图标，共 10 枚，外加 `README.md`。

全部为纯 `<path>`，无 `<text>`、无外部字体、无外链。

## 云端研发首版截图（未入库，且不是终审通过件）

这些图在云端研发产物目录，文件时间停在 2026-12-28 02:34（UTC+8）前后。Boss 图在停机前仍是旧图，第一版尚未正式交付，也还没有经过独立质检。

| 文件 | 尺寸 | 字节 | SHA-256 | 文件时间（UTC+8） |
|---|---|---:|---|---|
| `01-title-select.png` | 1920×1080 | 2810344 | `ef5c856534242254e3f1216fd2d289469ea147ec4c43f553f9470cad177aa9cd` | 01:52 |
| `02-heroes-showcase.png` | 1280×720 | 934291 | `318f8811672a4a064c382c26dea3c04693b3c7dc1a33e87d236977c9dabb5d4a` | 01:58 |
| `03-combat-flight.png` | 1920×1080 | 2233879 | `bbed7ad2a60da3fe9868c3ad891865524cd0b5c384f2c07e70c1b72754c976e5` | 02:00 |
| `04-charge-and-bomb.png` | 1280×360 | 575858 | `0ff209b13be3ce25e93a97f1734b178d817c0866ed30dc4bc11f4f010a6563ab` | 02:34 |
| `05-boss-fight.png` | 1920×360 | 915285 | `a2a1d8fa433eddc1e15590f43e205447d787694ab81586066de4af5aeef1f64c` | 02:22 |
| `06-contact-sheet.png` | 1920×720 | 2012914 | `7a63826cb0b82fec31c6477da5ab16c7886ea2644527f2e205f5d6dad9061f81` | 02:29 |

同目录 `qa-report.json` 是研发自己的截图脚本输出，不是独立质检结论。其中软件渲染采样 FPS 约 4.27，不能当作 60 FPS 达标证据，也不能当作不达标的最终结论。正式性能口径见 `qa/reports/m1-must-check.md` 的 M1-P1-11。
