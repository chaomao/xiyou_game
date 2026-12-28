# 《西游之刃》牛魔王三阶段 Boss 与火焰山四妖兵 3D 模型返修对照规范 v1.0

> 对象：云端研发自报「3D 模型仍偏粗糙」。本文把牛魔王三阶段与火焰山 4 种妖兵从基础几何体拼装，返修到可对照概念图验收的国风仙侠 3A 质感，并守住 1080p 稳定 ≥ 60 FPS。
> 依据（数值、名称、颜色、uniform 以此为准，本文不另立一套）：
> - 《西游之刃·火焰山标杆关美术与玩法圣经》v1.0 `/workspace/xiyou-blade-bible.md` §三.2、§三.3、§四
> - `/workspace/xiyou-art/vfx-shader-and-bullet-spec.md`（inkRim §3.4、受击闪白 §4.1、消散 §4.2–4.3、破甲 §4.4、预算 §5.1、uniform §5.2）
> - `/workspace/xiyou-art/boss-bull-king-attack-patterns.md`（锁定常量 §0.1、破甲反馈 §2.4、发射挂点相关招式）
> - `/workspace/xiyou-art/stage1-wave-and-balance-table.md` §2、§3.4
> - `/workspace/xiyou-art/hero-3d-model-fix-spec.md`（PMREM 环境图、程序化凹凸、合并规则，Boss 与妖兵沿用同一套）
> 视觉锚点：`boss-bull-king-p1p2.png`（左 P1 大力王战身 + 避水金睛兽，右 P2 烈焰魔尊 + 背后青铜八卦战旗）、`boss-bull-king-p3-white-ox.png`（P3 45 m 白玉熔岩白牛）、`enemies-flaming-mountain.png`（左起：火鸦斥候、焦岩牛头兵、炼丹火炉精、业火灯笼鬼）。
> 技术基线：Three.js r160+，WebGL2。单位米。世界前进轴 `-Z`，`+Y` 向上。Boss 与妖兵面向玩家，模型正面朝 `+Z`。**左右一律指模型自身左右**：正面朝 `+Z` 时，自身左侧为世界 `+X`，自身右侧为世界 `-X`。破甲判定按节点名 `ShoulderArmorL` / `ShoulderArmorR`，不按屏幕左右。
> 帧约定：1 F = 1/60 s。
>
> **P2 命名对齐说明**：P2 一律称 **烈焰魔尊**，造型为碎甲 + 背后 6 面燃烧的青铜八卦烈火战旗 + 暴涨赤金雷角，与圣经 §三.3、`boss-bull-king-p1p2.png` 右半幅、9 组弹幕手册 §3 完全一致；P2 不额外制作芭蕉扇网格（芭蕉扇属于后续关卡设想，不进入本标杆关）。

---

## 0. 锁定值速查（本文所有章节引用，不得改动）

| 项 | 锁定值 | 出处 |
|---|---|---|
| 本体总 HP | 36,000 | 平衡表 §3.4 |
| P1 大力王战身 | HP 100%–65%，本体 12,600，身高 14 m，混铁棍，避水金睛兽虚影 | 圣经 §三.3 |
| 左 / 右赤铜兽首肩甲 | 各 2,800 HP，独立部位，不计入 36,000，仅 P1 存在 | 平衡表 §3.4 |
| 肩甲受损 | 部位 HP 降到 50% 时播一次 SFX_BOSS_ARMOR_CRACK | 手册 §2.4 |
| 单侧破甲 | 顿帧 50 ms，闪白 3 F，预切 5–7 块飞散，冲击环扩至 12 m / 12 F，震屏 0.30 m 衰减 200 ms，+10,000 分，掉大补给，踉跄硬直 1.8 s | VFX §4.4、手册 §2.4 |
| 破左肩弱化 | P1-A 外层弧弹 9 → 6 枚 | 手册 §2.4 |
| 破右肩弱化 | P1-C 角距 20° → 28° | 手册 §2.4 |
| 双肩全破 | 合计 +20,000；本体首次 ≤ 65% 时先给 2.4 s 延长输出窗口，再播变形 | 手册 §2.4 |
| 未破肩甲 | P2 变形中碎落，不加分、不掉大补给 | 手册 §2.4 |
| P2 烈焰魔尊 | HP 65%–30%，本体 12,600，变形 1.8 s，无肩甲 | 圣经 §三.3 |
| P3 太古大力白牛真身 | HP 30%–0%，本体 10,800，变形 2.2 s，体长 45 m，无肩甲 | 圣经 §三.3 |
| P3 狂暴 | HP < 10% 终末陨星雨 | 圣经 §三.3 |
| 击杀 | 0.6 s 慢动作碎裂 + 水墨金光大爆炸 | 圣经 §三.3 |
| 变形期间 | Boss 无敌，清掉场上可削敌弹 | 平衡表 §2.4 |
| 受击闪白 | `uHitFlash`，`#FFFFFF`，emissiveIntensity 1.0，50 ms（3 F） | VFX §4.1 |
| 击破消散 | `uDissolve` 0 → 1，`uEdgeWidth` 0.08，`uDissolveScale` 0.35–0.8 | VFX §4.2 |
| 妖兵消散时长 | 火鸦 0.35 s，牛头兵 0.55 s，灯笼鬼 0.5 s，火炉精 0.9 s | VFX §4.2 |
| 妖兵 HP | 火鸦 40，牛头兵 180，火炉精 460，灯笼鬼 140 | 圣经 §三.2 |
| inkRim P1/P2 | `uRimPower` 2.8，`uInkStrength` 0.85，`uGoldStrength` 0.80 | VFX §3.4 |
| inkRim P3 | 3.2 / 0.90 / 0.65 | VFX §3.4 |
| inkRim 火鸦 / 牛头 / 火炉 / 灯笼 | 2.6·0.80·0.70 ／ 2.5·0.85·0.55 ／ 2.8·0.80·0.75 ／ 3.6·0.65·0.80 | VFX §3.4 |
| Bloom | threshold 0.85，strength 0.52，radius 0.42；ACES，exposure 1.08 | VFX §3.1 |
| 全场预算 | Draw call ≤ 120，三角面 ≤ 1.2 M，粒子 ≤ 1,800，1080p ≥ 60 FPS，1% Low ≥ 45 FPS，战斗中 0 次新建 GPU 资源 | VFX §5.1 |

---

## 一、平天大圣·牛魔王三阶段 3D 程序化建模精修规格

### 1.1 全局 `THREE.Group` 节点树与形态切换策略

#### 1.1.1 节点树

```
BossRoot                         // 世界位置；Boss 逻辑原点 = 胸口（P1/P2）或躯干中心（P3）
├─ BossP1Group                   // 预构建，池化
│  ├─ P1_Body                    // 合并后的静态身体（黑曜甲 + 鎏金边 + 牛首细节，按材质分组）
│  ├─ P1_Head                    // 牛首，可独立点头 / 怒吼张口
│  │  ├─ HornL / HornR           // TubeGeometry 弯角（可并入 P1_Head）
│  │  ├─ NoseRing
│  │  └─ EyeL / EyeR             // 灼金双目
│  ├─ P1_Jaw                     // 下颌，怒吼时张开
│  ├─ P1_ArmR ─ StaffPivot ─ Staff（混铁棍）─ Socket_StaffTip
│  ├─ P1_ArmL
│  ├─ ShoulderArmorL             // 独立 Mesh + 独立 Hitbox，2,800 HP
│  │  └─ ShoulderShardsL[0..6]   // 预切 7 块，默认隐藏
│  ├─ ShoulderStumpL             // 破甲断口，默认隐藏
│  ├─ ShoulderArmorR / ShoulderShardsR[0..6] / ShoulderStumpR
│  ├─ SkirtPlates                // 腰甲垂片，次级摆动
│  └─ BishuBeastPhantom          // 避水金睛兽半透明水墨虚影 ─ Socket_BeastMouth
├─ BossP2Group                   // 预构建，池化，默认 visible = false
│  ├─ P2_Body（碎甲 + 熔岩肌理胸膛）
│  ├─ P2_Head ─ ThunderHornL / ThunderHornR ─ Socket_HornL / Socket_HornR
│  ├─ LightningArcs               // 缠角闪电，1 个合并网格
│  ├─ P2_ArmR ─ Staff
│  └─ BannerRig
│     └─ Banner_0 .. Banner_5    // 每面：旗杆 + 旗面布料 + Socket_BannerTip_i
├─ BossP3WhiteOxGroup            // 预构建，池化，默认 visible = false
│  ├─ P3_Body（白玉躯干 + 熔岩裂纹 shader）
│  ├─ P3_Neck ─ P3_Head
│  │  ├─ JadeHornL / JadeHornR ─ Socket_HornTipL / Socket_HornTipR
│  │  ├─ EyeL / EyeR
│  │  └─ P3_Jaw ─ Socket_Mouth
│  ├─ ManeStrips                 // 赤焰长鬃，PlaneGeometry 火焰带
│  ├─ LegFL / LegFR / LegBL / LegBR
│  └─ Tail
└─ BossMorphMask                 // 变形遮罩：火雾粒子球 + 熔岩光晕壳，默认隐藏
```

**原点**：P1 / P2 的 `BossRoot` 原点放在胸口中心，与主角「胸口原点」口径一致，Boss 血条锚点、锁定框、近战判定都以它为基准。P3 原点放在躯干几何中心，体长 45 m 沿 Z 轴（鼻尖到臀），四足向下。

#### 1.1.2 预构建与池化（硬性）

1. 关卡加载阶段（标题页或选人页之后、进入关卡之前）一次性构建三组形态子树，并完成 `mergeGeometries`、材质编译（`renderer.compile(scene, camera)`）和肩甲碎块预切。三组都挂在 `BossRoot` 下，P2 / P3 初始 `visible = false`。
2. **战斗中严禁 `new THREE.*Geometry`、`new THREE.*Material`、`geometry.clone()`、`mergeGeometries`**。变形只改 `visible`、`scale`、uniform 和已池化粒子的发射参数。
3. 肩甲碎块、断口、闪电弧、旗面全部预建。碎块飞散只写 `position` / `quaternion`，用预分配的 `Vector3` 临时量，不在 `update` 里 `new`。
4. 三组形态的材质实例在加载时创建；同一材质可被多个合并网格共享，但 `uHitFlash`、`uDissolve` 若需要各形态独立，就在加载时 `clone()` 材质，战斗中不再克隆。

#### 1.1.3 变形演出时序

**P1 → P2，1.8 s（108 F），SFX_BOSS_TRANSFORM_P2**

| 时间 | 帧 | 演出 | 实现 |
|---|---|---|---|
| 0.00–0.35 s | 0–21 | 怒吼，P1 仰头张口，残甲出现发光裂纹 `#FF6B00` | `P1_Jaw` 旋转 −22°；身体材质 `uCrackGlow` 0 → 1 |
| 0.35–0.70 s | 21–42 | 残甲向外崩裂；若仍有未破肩甲，此时碎落（不加分、不掉落） | 预切甲片沿法线外飞 4–7 m/s，旋转；未破肩甲直接走碎块飞散，跳过 +10,000 与掉落 |
| 0.55–0.95 s | 33–57 | 爆炸火雾粒子球从胸口膨胀，遮住全身 | `BossMorphMask`：池化粒子 160–220 颗，`#FF4500` → `#FFB703`，加法混合；外加一个半径 0 → 9 m 的熔岩光晕壳（背面剔除关闭，加法，不透明度 0.0 → 0.75，`renderOrder = 15`，`depthWrite = false`，低于敌弹墨环 40 与预警线 50） |
| 0.80 s | 48 | **遮罩最浓的一帧切换显隐** | `BossP1Group.visible = false`，`BossP2Group.visible = true`；P2 初始 `scale = 0.92`，战旗收拢在背后 |
| 0.95–1.45 s | 57–87 | 火雾散开，P2 放大到 1.0，6 面战旗依次展开成扇形，赤金雷角从角根向角尖点亮 | `scale` 用 easeOutBack；战旗每面间隔 0.06 s 展开；雷角 `emissiveIntensity` 0.4 → 2.2 |
| 1.45–1.80 s | 87–108 | 天色骤暗、熔岩海升高（场景侧），P2 定格，对齐 BOSS_P2 第 1 拍 | 遮罩粒子回收进池 |

**P2 → P3，2.2 s（132 F）**

| 时间 | 帧 | 演出 | 实现 |
|---|---|---|---|
| 0.00–0.50 s | 0–30 | 火山云海剧震，P2 战旗燃烧加剧并向内收拢 | 震屏 trauma 0.35；旗面火焰 uniform 增强 |
| 0.50–1.00 s | 30–60 | 巨型火雾与墨烟球包裹 P2，半径扩到 26 m | 池化粒子 260–320 颗（火雾 + `#120B18` 墨烟），光晕壳半径 0 → 26 m；光晕壳 `renderOrder = 15`，`depthWrite = false`，不透明度峰值 ≤ 0.75 |
| 0.90 s | 54 | **切换显隐** | `BossP2Group.visible = false`，`BossP3WhiteOxGroup.visible = true`；P3 初始 `scale = 0.85`，裂纹 emissive 从 0 起 |
| 1.00–1.80 s | 60–108 | 火雾散开，白牛从墨烟中显形，熔岩裂纹由暗到亮，赤焰鬃毛燃起，相机切入宏大仰拍环绕 | `scale` 0.85 → 1.0 easeOutCubic；`uCrackIntensity` 0 → 1（显形系数，终点为 1；裂纹亮度由 `peak` 2.6 / 狂暴 3.0 决定，见 1.4.6） |
| 1.80–2.20 s | 108–132 | 白牛仰首长哞，双目灼金，定格进入 P3 循环 | 下颌开合一次 |

规则：
- 切换显隐必须发生在遮罩不透明度 ≥ 0.7 的帧内，任何一帧截图都不能看到两套形态同时清晰可见，也不能看到空帧。
- 双肩全破时，P1 在 2.4 s 延长输出窗口结束后才开始上面的 1.8 s 变形；窗口内保持 P1 形态和断口状态。
- 变形期间 Boss 无敌，模型不响应 `uHitFlash`。

---

### 1.2 P1 大力王战身（身高 14 m）

#### 1.2.1 对照 `boss-bull-king-p1p2.png` 左半幅必须具备的特征

- 黑褐色牛首，粗壮外弯再上挑的双角，角面有横向生长环；灼金双目；宽鼻，鼻孔外张。概念图中鼻部有金属鼻环，必须做出。
- 全身黑曜色重甲，甲面有浮雕兽面与卷草纹，边缘鎏金；胸前一块大兽面浮雕胸甲。
- 双肩是巨大的**赤铜兽首肩甲**，兽首张口，獠牙外露，体积接近头部的 1.2 倍，是 P1 剪影最宽的部位。
- 右手（画面右侧）握一根粗长混铁棍，棍身暗铁，两端有鎏金箍和凸起的箍钉。
- 腰间深色战裙垂片，边缘破损。
- 脚下是**避水金睛兽**，狮首龙身，鬃毛与鳞片被水浪托起，双眼灼金，整体呈半透明水墨虚影。
- 背景是灰墨风暴云，P1 整体偏冷暗，只有眼睛、金边和熔岩反光是暖色。

#### 1.2.2 比例（身高 14 m = 脚底到角尖）

| 部位 | 尺寸 | 说明 |
|---|---|---|
| 总高 | 14.0 m | 脚底（不含避水兽虚影）到角尖 |
| 牛首高（含角） | 3.6 m | 角尖高出头顶 1.4 m |
| 双角展开宽 | 5.2 m | 两角尖之间 |
| 肩宽（含肩甲） | 8.6 m | 剪影最宽处 |
| 肩甲单侧 | 宽 2.6 m × 高 2.4 m × 深 2.2 m | 兽首朝前 |
| 胸宽 | 5.4 m | |
| 躯干厚 | 3.6 m | |
| 臂长 | 5.6 m | 肩到拳 |
| 腿长 | 5.2 m | |
| 混铁棍 | 长 16.0 m，棍身直径 0.9 m，两端箍直径 1.15 m | 斜持，棍尾低于脚底约 1 m |
| 避水金睛兽虚影 | 长 11 m，高 5 m | 位于脚底下方并向前伸出，半透明 |

#### 1.2.3 部件层级与几何体

| 节点 | 几何体与分段 | 三角面估算 | 要点 |
|---|---|---|---|
| 牛首颅骨 | `SphereGeometry(1.35, 24, 18)` 非均匀缩放 `(1.15, 0.95, 1.25)` | ≈ 830 | 顶点沿鼻梁方向拉伸 |
| 吻部 | `CylinderGeometry(0.95, 1.15, 1.5, 20, 3)` 压扁 | ≈ 160 | 前端加两个 `SphereGeometry(0.22, 10, 8)` 鼻孔凹陷用深色内嵌球 |
| 鼻环 | `TorusGeometry(0.42, 0.07, 8, 24)`，缺口朝上 | ≈ 380 | 鎏金 |
| 双角 ×2 | `TubeGeometry(curve, 28, 0.42, 10, false)`，曲线为 4 控制点 `CatmullRomCurve3`：角根向外、向后弯，再向上挑；半径沿管长用自定义函数从 0.42 收到 0.06 | ≈ 560 ×2 | 角面生长环交给程序化凹凸，`bumpScale` 0.02 |
| 耳 ×2 | `ConeGeometry(0.35, 1.1, 8)` 压扁 | ≈ 16 ×2 | |
| 灼金双目 ×2 | `SphereGeometry(0.24, 12, 10)` | ≈ 220 ×2 | emissive `#FFC233`，intensity 2.4 |
| 下颌 | `SphereGeometry(0.9, 16, 10)` 缩放 | ≈ 300 | 独立节点，怒吼张开 |
| 胸腹躯干 | `LatheGeometry(profile, 28)`，profile 为 9 个点的胸腹轮廓（上宽下收） | ≈ 450 | 外覆胸甲 |
| 兽面胸甲 | `LatheGeometry` 截取前半（`phiLength = Math.PI`）或 `SphereGeometry` 半球缩放，浮雕兽面用 256×256 程序化高度图做法线 | ≈ 300 | 兽面眉、鼻、獠牙必须在法线里可读 |
| 腹甲横带 ×3 | `TorusGeometry` 半环，压扁 | ≈ 200 ×3 | 鎏金边 |
| 上臂 / 前臂 ×2 | `CapsuleGeometry(0.85, 1.8, 6, 14)` | ≈ 400 ×4 | 外覆臂甲 `CylinderGeometry` |
| 拳 ×2 | `SphereGeometry(1.0, 14, 10)` 缩放 + 指节 4 个小球 | ≈ 400 ×2 | |
| 大腿 / 小腿 ×2 | `CapsuleGeometry(1.05, 2.0, 6, 14)` + 胫甲 | ≈ 500 ×4 | |
| 腰甲垂片 ×6 | `PlaneGeometry(1.1, 2.6, 2, 6)`，`DoubleSide` | ≈ 24 ×6 | 顶点 shader 摆动，频率 0.8 Hz，幅度 0.12 m |
| 混铁棍 | `CylinderGeometry(0.45, 0.45, 16, 16, 1)` + 两端箍 `CylinderGeometry(0.575, 0.575, 1.3, 16)` + 箍钉 `SphereGeometry(0.09, 6, 5)` × 16 | ≈ 700 | 棍端 `Socket_StaffTip` 位于上端箍中心，P1-A 预警光点挂这里 |
| 肩甲 ×2 | 见 1.2.5 | ≈ 1,400 ×2 | 独立 |
| 避水金睛兽 | 见 1.2.6 | ≈ 2,200 | 半透明 |

P1 合计目标 **11,000–14,000** 三角面。

#### 1.2.4 P1 材质

| 材质 | 基色 | metalness | roughness | 其他 | 用于 |
|---|---|---|---|---|---|
| 黑曜重甲 | `#1C1517` | 0.55 | 0.42 | 程序化锤纹法线，`envMapIntensity` 0.9；边缘磨损处混 `#3A2A24` | 胸甲、臂甲、胫甲 |
| 甲下毛皮 / 皮肤 | `#2A1E1A` | 0.0 | 0.85 | 短毛噪声凹凸 `bumpScale` 0.01 | 颈、关节内侧 |
| 鎏金边饰 | `#C8963E` | 1.0 | 0.30 | `envMapIntensity` 1.1 | 甲缘、鼻环、棍箍 |
| 暗铁棍身 | `#3B3638` | 0.85 | 0.48 | 纵向拉丝凹凸 | 混铁棍 |
| 牛角 | `#4A3B30` 角根 → `#1A1412` 角尖 | 0.05 | 0.55 | 生长环凹凸 | 双角 |
| 灼金双目 | `#FFC233` | 0 | 0.3 | emissive `#FFC233`，intensity 2.4（> Bloom 阈值） | 眼 |
| 赤铜肩甲 | `#8C4A2F` | 0.90 | 0.36 | 铜绿斑 `#4F6B5A` 噪声混入 10–18%，`envMapIntensity` 1.0 | 肩甲 |
| 避水兽虚影 | `#2B3A44` | 0 | 0.6 | 见 1.2.6 | 虚影 |

inkRim：`uRimPower` 2.8，`uInkStrength` 0.85，`uGoldStrength` 0.80。所有 P1 不透明材质挂 `uHitFlash`（50 ms）与 `uDissolve`（击杀演出用）。

#### 1.2.5 双肩可破坏赤铜兽首肩甲（独立 Mesh + 独立 Hitbox）

**挂载**
- `ShoulderArmorL` 挂在左肩关节，位置约 `(+2.9, +1.6, 0)`（自身左侧 = `+X`）；`ShoulderArmorR` 镜像 `(-2.9, +1.6, 0)`。
- 每侧是独立 `Mesh`，**不参与身体合并**，有自己的材质实例（`uHitFlash`、裂纹 uniform 独立）。
- 独立 Hitbox：`Sphere` 半径 1.6 m，跟随肩甲节点。命中检测先测肩甲 Hitbox，再测本体；肩甲存在且射线 / 弹体先碰到肩甲时，伤害只计肩甲，不计入本体 36,000。肩甲被破坏后关闭该 Hitbox。
- 兽首造型：颅部 `SphereGeometry(1.1, 18, 14)` 缩放；眉弓 `TorusGeometry` 弧段；张口上颌 / 下颌；獠牙 `ConeGeometry(0.12, 0.55, 6)` ×4；鬃毛卷 `TorusGeometry` ×3；甲裙下缘铆钉一圈。单侧约 1,400 三角面。

**预切碎块**：建模阶段把每侧肩甲切成 7 块（允许 5–7），命名 `ShoulderShardsL0..L6`，默认 `visible = false`，与完整肩甲同位。禁止运行时切割。

**状态机**

| 状态 | 进入条件 | 视觉 | 实现 |
|---|---|---|---|
| 完好 | 部位 HP ≥ 1,401（> 50%） | 赤铜完整，兽首清晰，无裂纹 | `uCrackAmount = 0`，无烟 |
| 受损 | 部位 HP ≤ 1,400（≤ 50%） | 兽首表面出现 3–5 条熔岩裂纹，亮 `#FF4500` → `#FFB703`，缓慢呼吸；甲缝冒黑烟 | 进入瞬间播一次 SFX_BOSS_ARMOR_CRACK；`uCrackAmount` 0 → 1，用 0.2 s；裂纹 emissive 强度 1.6 + 0.4·sin(2π·1.2·t)；黑烟从池中取，每侧持续 6 颗/s，`#120B18`，NormalBlending，寿命 0.9 s，上升 1.2 m/s |
| 破甲断口 | 部位 HP ≤ 0 | 外甲碎裂飞散，露出焦黑残茬，断口持续高频火星与电弧 | 见下方逐帧 |

受损态裂纹 shader（与 P3 共用噪声函数）：

裂纹 shader 的声明与注入（**加载期完成**，左右肩甲各一份材质实例、各自一套 uniform；缺任何一项都会在 r160 报 undeclared identifier）：

```js
// 肩甲受损裂纹：MeshPhysicalMaterial + onBeforeCompile
const SHOULDER_VERT_PARS = `
varying vec3 vLocalPos;
`;
const SHOULDER_FRAG_PARS = `
varying vec3 vLocalPos;
uniform float uCrackAmount;   // 0 = 完好，1 = 受损；进入受损态时 0.2 s 内 0 → 1
uniform float uCrackGlow;     // 1.6 + 0.4·sin(2π·1.2·t)，范围 1.2–2.0

// 与 P3 共用的噪声函数
float hash31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }

// 3D Voronoi：返回 F2 - F1，越小越靠近细胞边界
float voronoiEdge(vec3 x){
  vec3 n = floor(x), f = fract(x);
  float f1 = 8.0, f2 = 8.0;
  for (int k = -1; k <= 1; k++)
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++){
    vec3 g = vec3(float(i), float(j), float(k));
    vec3 o = vec3(hash31(n + g), hash31(n + g + 17.1), hash31(n + g + 31.7));
    float d = length(g + o - f);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
  }
  return f2 - f1;
}

float fbm3(vec3 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++){ s += a * hash31(floor(p)); p *= 2.02; a *= 0.5; }
  return s;
}

// 裂纹遮罩：返回 F2 - F1，0 = 裂纹内，越大越远离裂纹
float crackMask(vec3 p){
  vec3 q = p + (fbm3(p * 0.9) - 0.5) * 0.6;   // FBM 扰动，裂纹弯曲
  return voronoiEdge(q);
}
`;

// 下方 glsl 代码块中的肩甲裂纹主体，原样作为字符串
const SHOULDER_CRACK_BODY = `
float c = crackMask(vLocalPos * 1.8);          // 0 = 裂纹内，1 = 完整表面
float crack = (1.0 - smoothstep(0.0, 0.06, c)) * uCrackAmount;
vec3 crackCol = mix(vec3(1.0, 0.271, 0.0), vec3(1.0, 0.718, 0.012), crack); // #FF4500 → #FFB703
totalEmissiveRadiance += crackCol * crack * uCrackGlow;   // uCrackGlow ≈ 1.6–2.0
`;

function applyShoulderCrack(material) {
  const u = { uCrackAmount: { value: 0 }, uCrackGlow: { value: 1.6 } };
  material.userData.crack = u;                 // 运行时只改 value
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);         // 绑定同一组 uniform 对象
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + SHOULDER_VERT_PARS)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalPos = position;'); // 肩甲不是 InstancedMesh，不乘 instanceMatrix
    shader.fragmentShader = SHOULDER_FRAG_PARS + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n' + SHOULDER_CRACK_BODY
    );
    // 若该材质同时挂 inkRim：inkRim 插在 '#include <opaque_fragment>' 之前（M1 P0-3），两段注入可共存。
  };
  material.customProgramCacheKey = () => 'shoulderCrack_v1';
  material.needsUpdate = true;
  return material;
}
```

`SHOULDER_CRACK_BODY` 为下面这段，注入 `#include <emissivemap_fragment>` 之后（此处 `totalEmissiveRadiance` 已声明，注入点本身可用）：

```glsl
// 肩甲材质 onBeforeCompile，emissivemap_fragment 之后
float c = crackMask(vLocalPos * 1.8);          // 0 = 裂纹内，1 = 完整表面
float crack = (1.0 - smoothstep(0.0, 0.06, c)) * uCrackAmount;
vec3 crackCol = mix(vec3(1.0, 0.271, 0.0), vec3(1.0, 0.718, 0.012), crack); // #FF4500 → #FFB703
totalEmissiveRadiance += crackCol * crack * uCrackGlow;   // uCrackGlow ≈ 1.6–2.0
```

**破甲逐帧（沿用 VFX §4.4 与手册 §2.4）**

| 帧 | 演出 | 实现 |
|---|---|---|
| F0 | 顿帧 50 ms，肩甲整体闪白 3 F | 该侧肩甲 `uHitFlash = 1`，3 F 后归 0 |
| F1–F4 | 沿预设裂纹分成 5–7 块，裂纹发光 `#FFB703` | 隐藏完整肩甲，显示 7 块碎块；碎块边缘 emissive `#FFB703` |
| F1 | 显示断口 | `ShoulderStumpL/R.visible = true`；关闭肩甲 Hitbox |
| F5–F20 | 碎块向外飞散，初速 6–10 m/s，带旋转，拖火星尾迹；震屏 0.30 m，衰减 200 ms | 每块预分配速度与角速度；重力 −9 m/s²；F20 后 0.4 s 淡出并回收 |
| F6 | 冲击环：赤铜金色圆环扩散至 12 m，12 F | 池化圆环 |
| F10–F40 | 烟尘与墨烟 30 颗 | 粒子峰值 ≤ 120 |
| F20 | 掉落大补给，+10,000 弹出 | 逻辑层 |
| 顿帧结束后 | 踉跄 1.8 s：Boss 向破甲一侧倾斜 12°，单膝下沉，不开火、不做攻击位移，本体仍可受伤 | 骨骼 / 节点动画，见下 |
| 持续到 P1 结束 | 断口持续高频火星 + 电弧 | 火星每侧 18 颗/s，`#FFB703` → `#FF4500`，寿命 0.25–0.45 s；电弧为 1 条折线 `LineSegments`，每 3–5 F 重生成折点，`#BFE9FF`，加法 |

**断口 `ShoulderStumpL/R`**：焦黑断面 `#140E0C`，roughness 0.9，断面边缘一圈暗红余温 emissive `#FF4500`，intensity 1.2，缓慢脉动 0.8 Hz；露出的肩部肌肉 / 毛皮 `#2A1E1A`。约 300 三角面。

**踉跄动作（1.8 s）**：0–0.15 s 向破侧倾斜到 12°；0.15–1.3 s 保持并小幅抖动（±1.5°，9 Hz）；1.3–1.8 s 回正。左右先后破坏时，第二次重新计 1.8 s，倾斜方向改为新破的一侧。

**P1 结束仍未破的肩甲**：在 P1 → P2 变形 0.35–0.70 s 内碎落，走 F1–F20 的碎块飞散，但不顿帧、不加分、不掉落。

---

### 1.3 P2 烈焰魔尊（身高 15.5 m）

#### 1.3.1 对照 `boss-bull-king-p1p2.png` 右半幅必须具备的特征

- 残甲震碎后，胸膛与肩臂露出**赤红熔岩肌理**：黑色焦壳之间是橙红裂纹，胸口中央裂纹最亮，呈放射状。
- 双角暴涨，角身被火焰包裹，呈赤金到橙红的燃烧态；双眼灼金。
- 背后呈扇形展开多面**青铜八卦烈火战旗**：旗面为竖长方形，青铜暗底，中央一个圆形八卦 / 太极纹章，旗杆顶端有矛尖状装饰，旗顶与旗缘燃烧。图中可见 5–6 面，实装固定为 **6 面**。
- 身体周围有大团旋转火焰与火星，下半身仍有残甲与战裙。
- 仍持混铁棍。

#### 1.3.2 比例

| 部位 | 尺寸 |
|---|---|
| 总高（脚底到雷角尖） | 15.5 m |
| 雷角 | P1 角长的 **1.6 倍**；双角展开宽约 7.4 m |
| 肩宽（无肩甲，含肩部肌肉） | 7.2 m |
| 6 面战旗扇形展开宽 | 约 22 m |
| 单面战旗 | 旗面宽 2.6 m × 高 5.2 m；旗杆长 7.4 m，直径 0.22 m |
| 混铁棍 | 16.0 m，同 P1 |

#### 1.3.3 部件层级与几何体

| 节点 | 几何体与分段 | 三角面估算 | 要点 |
|---|---|---|---|
| 胸膛熔岩肌理 | 复用 P1 躯干 `LatheGeometry(profile, 28)`，外层碎甲为若干 `LatheGeometry` 半壳碎片，边缘用噪声扰动顶点形成断口 | ≈ 1,600 | 熔岩裂纹用 shader，不建几何 |
| 残甲碎片 | 8–12 片，挂在肩、腹、腿，边缘焦黑 | ≈ 1,200 | 与身体同材质组合并 |
| 牛首 | 复用 P1 牛首，角替换为雷角 | ≈ 1,800 | |
| 赤金雷角 ×2 | `TubeGeometry(curve, 36, 0.55, 12, false)`，曲线比 P1 更外张、更高挑 | ≈ 860 ×2 | 材质见下 |
| 闪电弧 | 每角 2 条，共 4 条；每条为沿角表面螺旋的折线带 `TubeGeometry` 或三角带，12–16 段 | ≈ 400 合计 | 合并为 1 个网格，顶点 shader 抖动 |
| 手臂 / 腿 | 复用 P1，去掉部分臂甲，露出熔岩肌理 | ≈ 3,000 | |
| 混铁棍 | 复用 P1 | ≈ 700 | |
| 战旗 ×6 | 旗杆 `CylinderGeometry(0.11, 0.11, 7.4, 8)`；顶端矛尖 `ConeGeometry(0.22, 0.8, 6)`；旗面 `PlaneGeometry(2.6, 5.2, 8, 14)`，`DoubleSide`；横杆 `CylinderGeometry(0.06, 0.06, 2.8, 6)` | ≈ 260 ×6 | 旗面八卦纹用程序化贴图或 shader 画圆与卦爻 |

P2 合计目标 **12,000–15,000** 三角面。

#### 1.3.4 战旗排布与发射挂点

- 6 面旗以背部中心为轴，扇形展开，角度相对竖直方向为 **−75°、−45°、−15°、+15°、+45°、+75°**，编号 `Banner_0` 到 `Banner_5` 从自身左到自身右。旗根位于背后 `y ≈ +1.0`，旗杆向外上方伸出。
- `Socket_BannerTip_i` 位于每面旗杆顶端矛尖，是 **P2-A 旋转莲花螺旋弹**的发射点：6 面旗依次展开（预警 0.8 s，旗面八卦纹亮起霓虹紫 `#C026D3`），随后从旗顶发射紫重弹。
- **P2-C 三道交叉炼狱扫射激光**：第 1 道从 `Socket_HornL` 与 `Socket_HornR`（两角尖中点亦可，取双角之间的额前点 `Socket_HornsCenter`）发出；第 2、3 道分别从 `Socket_BannerTip_1` 与 `Socket_BannerTip_4`（内侧两面旗顶）发出。激光起点必须跟随挂点世界坐标，旗面摆动时起点随之移动，但扫射方向由招式逻辑决定，不被布料摆动带偏超过 1°。
- P2 喘息（16.0–18.0 s）「战旗回收一半」：6 面旗向中心收拢到原展开角的 50%，用 0.4 s，easeInOut。

#### 1.3.5 旗面布料

- 不用物理引擎。顶点 shader：`offset = sin(uv.x * 6.0 + uTime * 5.0 + i * 0.9) * 0.18 * uv.x + sin(uv.y * 3.0 - uTime * 3.2) * 0.08 * uv.x`，沿旗面法线方向位移，靠旗杆一侧 `uv.x = 0` 固定。
- 旗缘燃烧：旗面外缘 `uv` 边缘 12% 区域用 FBM 噪声做火焰侵蚀，边缘色 `#FF6B00` → `#FFB703`，emissive 最高 2.0；不额外加粒子，每面旗顶可挂 4 颗/s 火星。

#### 1.3.6 P2 材质

| 材质 | 基色 | metalness | roughness | emissive | 用于 |
|---|---|---|---|---|---|
| 熔岩肌理焦壳 | `#231614` | 0.10 | 0.78 | 裂纹 `#FF4500` → `#FFB703`，强度 2.2，呼吸 0.9 Hz | 胸膛、肩臂 |
| 残甲 | `#1C1517` | 0.55 | 0.45 | 断口边缘 `#FF6B00`，强度 1.2 | 残甲碎片 |
| 赤金雷角 | `#B8732A` 角根 → `#FFB703` 角尖 | 0.85 | 0.28 | 角尖 `#FF8C2B`，强度 1.8；P2-C 预警时升到 2.6 | 双角 |
| 闪电弧 | — | — | — | `#BFE9FF` 核心 + `#7DD3FC` 外晕，加法，强度 2.4，每 2–4 F 随机明灭 | 缠角闪电 |
| 青铜战旗 | `#5E4A2E` | 0.80 | 0.50 | 八卦纹在 P2-A 预警时 `#C026D3`，强度 1.8 | 旗面 |
| 旗杆 | `#2B2320` | 0.6 | 0.55 | 无 | 旗杆 |
| 灼金双目 | `#FFC233` | 0 | 0.3 | intensity 2.6 | 眼 |

inkRim：`uRimPower` 2.8，`uInkStrength` 0.85，`uGoldStrength` 0.80。熔岩肌理的 emissive 不得把胸膛整体冲成橙色亮块：裂纹面积占比控制在 12–18%，其余保持焦黑，保证暗墨轮廓仍可读。

---

### 1.4 P3 太古大力白牛真身（体长 45 m）

#### 1.4.1 对照 `boss-bull-king-p3-white-ox.png` 必须具备的特征

- 巨型四足白牛，白玉色身躯，表面布满**熔岩裂纹**，裂纹在肩、胸、前腿最密，发出橙红到金黄的光。
- 粗壮的牛颈，颈背与头顶是**赤焰长鬃**，向上与向后飘动，如燃烧的火焰。
- 一对**巨型弯曲双角**，向外上方大幅弯曲，角根深褐近黑，角身赤红，角尖亮橙，带熔岩纹理。
- 灼金双目，目光朝向左下方的主角。
- 宽鼻，鼻孔，口部微张，下颌有白色短须。
- 四足粗壮，蹄部深色；身体悬在翻涌的云海上，云被熔岩映红。
- 画面左侧主角在金色筋斗云上，体量对比体现 45 m 的压迫感。

#### 1.4.2 比例（体长 45 m = 鼻尖到臀部后端，不含尾）

| 部位 | 尺寸 |
|---|---|
| 体长 | 45 m |
| 肩高（蹄底到肩背） | 26 m |
| 角尖最高点 | 约 38 m |
| 躯干 | 长 30 m，最宽 16 m，最高 15 m |
| 颈长 | 9 m |
| 头长 | 10 m，头宽 7 m |
| 双角 | 单角弧长约 16 m，角根直径 3.2 m，两角尖间距约 30 m |
| 腿 | 长 13 m，直径 4.5–5.5 m |
| 鬃毛带 | 长 6–12 m，宽 1.2–2.4 m，共 14–18 条 |
| 尾 | 长 12 m |

#### 1.4.3 姿态

- 宏大四足悬空 / 盘踞：前腿略向前伸，后腿收在腹下，身体略前倾，头低下约 10° 俯视主角，呈蓄势冲抵的姿态。
- 悬空呼吸：整体上下浮动 ±0.8 m，周期 3.2 s；胸腔缩放 1.0 ± 0.015，周期 3.2 s。
- 四腿做缓慢的踏云动作，幅度小（±4°），蹄下各挂一团云雾。

#### 1.4.4 部件层级与几何体

| 节点 | 几何体与分段 | 三角面估算 | 要点 |
|---|---|---|---|
| 躯干 | `SphereGeometry(1, 40, 28)` 缩放 `(8, 7.5, 15)`，再用低频噪声沿法线位移 ±0.6 m 形成肌肉起伏；或 `LatheGeometry` 沿 Z 轴的躯干轮廓（24 段）与肩部 `SphereGeometry` 融合 | ≈ 2,200 | 肩峰隆起，腹线下收 |
| 颈 | `CylinderGeometry(4.2, 5.6, 9, 28, 4)`，向前下弯曲 | ≈ 300 | 与躯干、头部交界处用重叠遮盖，不留缝 |
| 头颅 | `SphereGeometry(3.6, 28, 20)` 缩放 `(1.0, 0.95, 1.3)` | ≈ 1,100 | |
| 吻部 | `CylinderGeometry(2.2, 2.8, 4.2, 24, 3)` | ≈ 200 | 鼻孔两个内嵌深色球 |
| 下颌 `P3_Jaw` | `SphereGeometry(2.4, 20, 12)` 缩放压扁 | ≈ 460 | 独立节点，P3-A 张口 |
| 白须 | 6–8 条 `PlaneGeometry` 细条 | ≈ 100 | 顶点摆动 |
| 双角 ×2 | `TubeGeometry(curve, 48, 1.6, 14, false)`，曲线 5 控制点：角根向外、略向后，再向前上方大弧度弯曲，角尖内收；半径 1.6 → 0.15 | ≈ 1,350 ×2 | 角面熔岩纹理用 shader |
| 双目 ×2 | `SphereGeometry(0.9, 16, 12)` | ≈ 350 ×2 | 灼金 |
| 耳 ×2 | `ConeGeometry(1.0, 3.0, 10)` 压扁 | ≈ 20 ×2 | |
| 腿 ×4 | `CapsuleGeometry(2.4, 8, 6, 18)` + 蹄 `CylinderGeometry(2.6, 2.3, 1.6, 18)` | ≈ 700 ×4 | |
| 鬃毛带 ×16 | `PlaneGeometry(1.8, 9, 3, 10)`，`DoubleSide` | ≈ 60 ×16 | 合并为 1 个网格，顶点 shader 火焰摆动 |
| 尾 | `TubeGeometry(curve, 20, 0.7, 8)` + 尾端毛束 | ≈ 400 | 摆动 |

P3 合计目标 **12,000–16,000** 三角面。

#### 1.4.5 发射挂点

| 挂点 | 位置 | 招式 |
|---|---|---|
| `Socket_Mouth` | 上下颌之间口腔中心，张口时位于口部前沿 | **P3-A 焚天牛息**：预警 0.9 s 口部聚焰由暗到亮，随后中路宽 14 m 吐息；两侧慢速浮火球也从口部两侧 `Socket_MouthL` / `Socket_MouthR`（偏移 ±3 m）发出 |
| `Socket_HornTipL` / `Socket_HornTipR` | 两角尖 | **P3-B 万丈妖角雷**：预警 0.8 s 双角与灼金双目亮起，光环从双角尖之间的中点扩散 |
| 背部上空 | 不挂在模型上，由场景生成 | P3-C 终末陨星雨（HP < 10%） |

P3-A 张口：预警开始时下颌张开 0° → 18°，出手时张到 28°，吐息结束合拢。口内做一个 emissive 球 `#FFB703`，预警期间 intensity 0.6 → 3.0。

#### 1.4.6 白玉身躯 + 熔岩裂纹自发光 Shader 配方

| 参数 | 值 |
|---|---|
| 白玉基底 | `#EAE6DF` |
| metalness | 0.0 |
| roughness | 0.32 |
| clearcoat（`MeshPhysicalMaterial`） | 0.45 |
| clearcoatRoughness | 0.25 |
| 次表面近似 | 背光侧与薄边（耳、鼻翼）混入 `#F3D9C4`，强度 0.15，用 `pow(1 - ndv, 2.0) * (1 - ndl)` 近似，不做真实 SSS |
| 玉石纹理 | 低频 FBM 云絮，明度 ±4%，`bumpScale` 0.004 |
| 裂纹遮罩 | 3D Voronoi 边缘距离（F2 − F1）叠加 3 层 FBM 扰动 |
| 裂纹内部颜色 | `#FF4500`（裂纹边缘）→ `#FFB703`（裂纹中心） |
| 裂纹 HDR 亮度 | **2.6**（触发 Bloom，阈值 0.85） |
| 裂纹宽度 | Voronoi 边缘距离 < 0.045 为裂纹核心，< 0.09 为热晕 |
| 裂纹分布 | 肩、胸、前腿权重 1.0，腹与后腿 0.6，头部 0.5，角 0.8 |
| 常态脉动 | 0.6 Hz，亮度 2.3–2.6 |
| HP < 10% | 脉动频率**翻倍**到 1.2 Hz，亮度上限 3.0，鬃毛火焰高度 ×1.3 |
| inkRim | `uRimPower` 3.2，`uInkStrength` 0.90，`uGoldStrength` 0.65 |

P3 裂纹 shader 的声明与注入（**加载期完成**；`P3_Body` 合并网格、下颌、双角、蹄若共用这套裂纹，各自材质实例绑定同一组 uniform 对象）：

**坐标口径**：`vLocalPos` 必须是 `BossP3WhiteOxGroup` 局部坐标（原点 = 躯干几何中心，`+Z` 朝玩家 / 鼻尖，`+Y` 向上，单位米），否则 `crackRegionWeight` 的分区会错位。合并网格在合并前已把子网格变换烘焙进顶点（§1.5 合并规则），其 `position` 即该坐标；下颌、双角、蹄等独立节点的 `position` 是节点自身局部坐标，加载期按下式烘焙出属性 `aCrackPos`，顶点里改写 `vLocalPos = aCrackPos;`。

```js
// 加载期：把独立节点的顶点变换到 BossP3WhiteOxGroup 局部空间
function bakeCrackPos(mesh, root /* = BossP3WhiteOxGroup */) {
  root.updateWorldMatrix(true, true);
  const m = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
  const src = mesh.geometry.attributes.position;
  const arr = new Float32Array(src.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < src.count; i++) {
    v.fromBufferAttribute(src, i).applyMatrix4(m);
    arr.set([v.x, v.y, v.z], i * 3);
  }
  mesh.geometry.setAttribute('aCrackPos', new THREE.BufferAttribute(arr, 3));
}

const P3_VERT_PARS_MERGED = `
varying vec3 vLocalPos;
`;
const P3_VERT_PARS_BAKED = `
attribute vec3 aCrackPos;
varying vec3 vLocalPos;
`;
const P3_FRAG_DECL = `
varying vec3 vLocalPos;
uniform float uCrackIntensity;  // 0 → 1 显形系数；P3 显形 1.00–1.80 s 从 0 升到 1，之后保持 1
uniform float uEnraged;         // 本体总 HP < 10%（低于 3,600）时置 1
uniform float uTime;            // 秒

// 分区权重（1.4.6 表）：肩、胸、前腿 1.0；腹与后腿 0.6；头部 0.5；角 0.8
float crackRegionWeight(vec3 p){
  float w = 1.0;                                                   // 肩、胸、前腿
  float legBand = 1.0 - smoothstep(-11.0, -8.5, p.y);               // 腿部：明显低于腹底
  float rear    = 1.0 - smoothstep(-4.0, 0.0, p.z);                 // 躯干后半
  float hindLeg = legBand * rear;                                  // 后腿
  float belly   = (1.0 - legBand) * (1.0 - smoothstep(-7.2, -4.0, p.y)); // 腹底一带
  w = mix(w, 0.6, clamp(max(hindLeg, belly), 0.0, 1.0));            // 腹与后腿 0.6
  float horn = smoothstep(8.5, 10.5, p.y) * smoothstep(12.0, 15.0, p.z); // 头部上方的双角
  float head = smoothstep(16.0, 19.0, p.z) * (1.0 - horn);              // 颈前至鼻尖
  w = mix(w, 0.5, head);                                           // 头部 0.5
  w = mix(w, 0.8, horn);                                           // 角 0.8
  return w;
}
`;

const p3CrackUniforms = {
  uCrackIntensity: { value: 0 },
  uEnraged:        { value: 0 },
  uTime:           { value: 0 },
};

// 下方 glsl 代码块中的三个噪声函数与裂纹主体，原样作为字符串
const P3_NOISE_FUNCS = `
float hash31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }

// 3D Voronoi：返回 F2 - F1，越小越靠近细胞边界
float voronoiEdge(vec3 x){
  vec3 n = floor(x), f = fract(x);
  float f1 = 8.0, f2 = 8.0;
  for (int k = -1; k <= 1; k++)
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++){
    vec3 g = vec3(float(i), float(j), float(k));
    vec3 o = vec3(hash31(n + g), hash31(n + g + 17.1), hash31(n + g + 31.7));
    float d = length(g + o - f);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
  }
  return f2 - f1;
}

float fbm3(vec3 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++){ s += a * hash31(floor(p)) ; p *= 2.02; a *= 0.5; }
  return s;
}
`;
const P3_CRACK_BODY = `
vec3 q = vLocalPos * 0.22;                         // 裂纹尺度：约每 4–5 m 一个细胞
q += (fbm3(vLocalPos * 0.35) - 0.5) * 0.6;          // FBM 扰动，裂纹弯曲如熔岩河
float e = voronoiEdge(q);
float core = 1.0 - smoothstep(0.0, 0.045, e);      // 裂纹中心
float halo = 1.0 - smoothstep(0.0, 0.090, e);      // 热晕
float region = crackRegionWeight(vLocalPos);       // 肩胸 1.0 … 头部 0.5

float pulseHz = uEnraged > 0.5 ? 1.2 : 0.6;         // HP < 10% 翻倍
float pulse = 0.94 + 0.06 * sin(uTime * 6.2831853 * pulseHz);
float peak  = uEnraged > 0.5 ? 3.0 : 2.6;

vec3 crackCol = mix(vec3(1.0, 0.271, 0.0), vec3(1.0, 0.718, 0.012), core); // #FF4500 → #FFB703
totalEmissiveRadiance += crackCol * (core * peak + halo * 0.35) * region * pulse * uCrackIntensity;
// 裂纹处白玉变暗，形成焦边
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.09, 0.07), halo * 0.55 * region);
`;

// baked = false：合并网格，vLocalPos = position；baked = true：独立节点，vLocalPos = aCrackPos
function applyP3Crack(material, baked) {
  material.userData.p3Crack = p3CrackUniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, p3CrackUniforms);   // 绑定同一组 uniform 对象
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + (baked ? P3_VERT_PARS_BAKED : P3_VERT_PARS_MERGED))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (baked ? 'vLocalPos = aCrackPos;' : 'vLocalPos = position;'));
    shader.fragmentShader = P3_FRAG_DECL + P3_NOISE_FUNCS + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n' + P3_CRACK_BODY
    );
    // inkRim（P3：3.2 / 0.90 / 0.65）若同材质注入，插在 '#include <opaque_fragment>' 之前（M1 P0-3）。
  };
  material.customProgramCacheKey = () => (baked ? 'p3Crack_baked_v1' : 'p3Crack_v1');
  material.needsUpdate = true;
  return material;
}
```

`P3_NOISE_FUNCS` 为下方 `hash31` / `voronoiEdge` / `fbm3` 三个函数；`P3_CRACK_BODY` 为「在 emissivemap_fragment 之后」注释下面的裂纹主体。分区阈值按 §1.4.2 比例推定（躯干长 30 m、腿长 13 m、头在 `+Z` 前方、角在头上方）；若实际建模比例不同，只按模型实测范围等比调整阈值，四个权重值 1.0 / 0.6 / 0.5 / 0.8 不变。

```glsl
// P3 白玉材质：MeshPhysicalMaterial + onBeforeCompile
// 顶点阶段传入 vLocalPos（模型局部坐标，避免随 Boss 移动而游动）

float hash31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }

// 3D Voronoi：返回 F2 - F1，越小越靠近细胞边界
float voronoiEdge(vec3 x){
  vec3 n = floor(x), f = fract(x);
  float f1 = 8.0, f2 = 8.0;
  for (int k = -1; k <= 1; k++)
  for (int j = -1; j <= 1; j++)
  for (int i = -1; i <= 1; i++){
    vec3 g = vec3(float(i), float(j), float(k));
    vec3 o = vec3(hash31(n + g), hash31(n + g + 17.1), hash31(n + g + 31.7));
    float d = length(g + o - f);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
  }
  return f2 - f1;
}

float fbm3(vec3 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++){ s += a * hash31(floor(p)) ; p *= 2.02; a *= 0.5; }
  return s;
}

// 在 emissivemap_fragment 之后：
vec3 q = vLocalPos * 0.22;                         // 裂纹尺度：约每 4–5 m 一个细胞
q += (fbm3(vLocalPos * 0.35) - 0.5) * 0.6;          // FBM 扰动，裂纹弯曲如熔岩河
float e = voronoiEdge(q);
float core = 1.0 - smoothstep(0.0, 0.045, e);      // 裂纹中心
float halo = 1.0 - smoothstep(0.0, 0.090, e);      // 热晕
float region = crackRegionWeight(vLocalPos);       // 肩胸 1.0 … 头部 0.5

float pulseHz = uEnraged > 0.5 ? 1.2 : 0.6;         // HP < 10% 翻倍
float pulse = 0.94 + 0.06 * sin(uTime * 6.2831853 * pulseHz);
float peak  = uEnraged > 0.5 ? 3.0 : 2.6;

vec3 crackCol = mix(vec3(1.0, 0.271, 0.0), vec3(1.0, 0.718, 0.012), core); // #FF4500 → #FFB703
totalEmissiveRadiance += crackCol * (core * peak + halo * 0.35) * region * pulse * uCrackIntensity;
// 裂纹处白玉变暗，形成焦边
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.09, 0.07), halo * 0.55 * region);
```

`uCrackIntensity` 在 P3 显形阶段 1.00–1.80 s 从 0 升到 1。`uEnraged` 在本体总 HP < 10%（低于 3,600）时置 1。

**赤焰鬃毛**：`MeshBasicMaterial` 或自定义 shader，加法混合，`DoubleSide`，深度写入关闭。颜色根部 `#FFB703`，中段 `#FF6B00`，尖端 `#FF4500` 渐隐；FBM 噪声沿长度方向滚动（速度 1.4），边缘用噪声侵蚀成火舌。顶点摆动：`sin(uTime * 3.0 + 沿长度 * 4.0 + 条带编号) * 0.6 m * 沿长度²`。

**双角**：角根 `#2A1A14`，角身 `#B8321A`，角尖 `#FF8C2B`；roughness 0.40，metalness 0.05；角面熔岩纹理 emissive `#FF4500`，强度 1.4；P3-B 预警时双角整体 emissive 升到 2.6。

**灼金双目**：emissive `#FFC233`，intensity 2.8；HP < 10% 升到 3.2。

#### 1.4.7 击杀演出

击杀触发 0.6 s 慢动作碎裂 + 水墨金光大爆炸。P3 材质 `uDissolve` 在慢动作期间从 0 走到约 0.35（裂纹先亮到 3.2，身体沿裂纹裂开），慢动作结束后 0.8 s 内 `uDissolve` 走到 1，同时爆出水墨金光。`uDissolveScale` 对 45 m 体型取 0.08–0.12，使碎裂块尺度与身体匹配；这是 P3 专用值，妖兵仍用 0.35–0.8。

---

### 1.5 Boss 低 Draw Call 合并策略

| 阶段 | 合并方案 | draw call 目标 | 三角面目标 |
|---|---|---|---|
| P1 | 黑曜甲 + 毛皮 + 牛首静态件按材质合并；鎏金边饰合并为 1；双目合并为 1；混铁棍（含箍）1；腰甲垂片 1；下颌 1；`ShoulderArmorL` 1；`ShoulderArmorR` 1；避水兽虚影 2（身体半透明 + 水浪） | **≤ 16**（含 2 个独立肩甲） | 11,000–14,000 |
| P1 破甲后 | 每侧碎块飞散期间，7 块碎块合成 1 个 `InstancedMesh`（每侧 +1）；断口与身体同材质可合并，或 +1 | 峰值 ≤ 18，碎块回收后回到 ≤ 16 | — |
| P2 | 身体熔岩肌理 1；残甲 1；雷角 + 双目合并（发光材质）1；闪电弧 1；混铁棍 1；旗杆 + 矛尖 + 横杆 6 面合成 1 个 `InstancedMesh`；旗面 6 面合成 1 个 `InstancedMesh`（实例属性传编号与相位）；手臂 1–2 | **≤ 18** | 12,000–15,000 |
| P3 | 白玉躯干 + 颈 + 头 + 腿合并 1；下颌 1；双角 1；双目 1；鬃毛火焰带 1；白须 + 尾 1；蹄 1；口内聚焰球 1 | **≤ 14** | 12,000–16,000 |

规则：
- 同一材质、同一父节点、不需要独立动画的静态子网格，用 `BufferGeometryUtils.mergeGeometries` 合并。需要独立动画的节点（下颌、手臂、混铁棍、肩甲、旗面）保持独立或用 `InstancedMesh`。
- 合并前把各子网格的局部变换 `applyMatrix4` 烘焙进顶点，合并后网格位于父节点原点。
- 三阶段合计三角面控制在 **12,000–18,000**（任一时刻只显示一个阶段）。
- 变形遮罩粒子属于全局粒子系统，不计入 Boss draw call，但计入全场粒子 ≤ 1,800。
- 统计方法：只渲染 Boss 时读取 `renderer.info.render.calls` 与 `renderer.info.render.triangles`，阴影 pass 若开启需单独记录。Boss 建议不投射实时阴影，用脚下云面暗斑代替。

---

## 二、火焰山 4 种妖兵 3D 轮廓精修与 InstancedMesh / LOD 规范

### 2.0 共同规则

- 四种妖兵都必须有可辨认的剪影、面部或正面特征、材质层次、inkRim、自发光细节。禁止用单个方块、单个球或纯色胶囊代替。
- 全部接入 `scene.environment`（PMREM，见主角返修规范），金属 `envMapIntensity` 0.9–1.2。
- 统一着色器钩子：`uHitFlash`（命中帧起 `#FFFFFF`，emissiveIntensity 1.0，持续 50 ms = 3 F；连续命中每 6 F 至少 2 F 非闪白）、`uDissolve`（0 → 1，`uEdgeWidth` 0.08）、inkRim。`InstancedMesh` 的 `uHitFlash` 与 `uDissolve` 改为**实例属性** `aHitFlash`、`aDissolve`，否则一只受击会让整批闪白。
- 发射口挂点用 `Object3D` 空节点，名字统一 `Socket_Muzzle`。
- 妖兵朝向玩家，正面朝 `+Z`。

### 2.1 火鸦斥候（集群炮灰，HP 40）

**对照图**：通体赤红的乌鸦，双翼大幅展开上扬，翼尖与翼缘燃着火焰，尾羽拖出燃烧的长尾迹；头部前伸，喙张开喷出橙白火球；羽毛层次分明，眼为亮点。

**尺寸**：翼展 3.2 m，体长（喙到尾羽尖）2.4 m，身高 0.9 m。

**程序化部件**

| 部件 | 几何体与分段 | 三角面 |
|---|---|---|
| 躯干 | `SphereGeometry(0.42, 12, 8)` 缩放 `(0.8, 0.75, 1.5)` | ≈ 180 |
| 头 | `SphereGeometry(0.24, 10, 8)` | ≈ 150 |
| 喙（上下） | `ConeGeometry(0.09, 0.42, 6)` ×2，上喙固定，下喙张合 | ≈ 12 ×2 |
| 眼 ×2 | `SphereGeometry(0.05, 6, 5)` | ≈ 50 ×2 |
| 翼 ×2 | `PlaneGeometry(1.5, 0.8, 6, 3)`，外缘顶点按羽毛轮廓做锯齿位移，`DoubleSide` | ≈ 36 ×2 |
| 尾羽 | `PlaneGeometry(0.6, 0.9, 3, 3)`，扇形展开 | ≈ 18 |
| 燃焰尾迹 | 1 条 ribbon，6 段，加法 | ≈ 12 |
| 合计 | | ≈ 600（LOD0） |

`Socket_Muzzle`：喙尖，位置 `(0, 0, +1.25)`。火球为敌方标准弹（白核 + 绯红洋红 `#FF1E56` 外晕 + 暗墨环），不把火球做成橙色识别色。

**动画**：振翅 6 Hz，翼绕身体纵轴旋转 −35° → +40°；身体随振翅上下浮动 ±0.08 m；S 型编队时身体向转弯内侧滚转，最大 30°。

**材质**

| 材质 | 基色 | metalness | roughness | emissive |
|---|---|---|---|---|
| 羽毛 | `#8E1B14`，翼缘 `#C8321E` | 0.0 | 0.72 | 翼尖 `#FF6B00`，强度 1.4 |
| 喙与爪 | `#1E1412` | 0.1 | 0.5 | 无 |
| 眼 | `#FFD166` | 0 | 0.3 | `#FFB703`，强度 2.0 |
| 尾迹火焰 | — | — | — | `#FF4500` → `#FFB703`，加法，强度 1.8 |

inkRim：`uRimPower` 2.6，`uInkStrength` 0.80，`uGoldStrength` 0.70。羽毛用程序化细条纹凹凸，`bumpScale` 0.006。

**受击与击破**：受击火花 6 颗 + 羽毛碎片 2 片。击破 `uDissolve` 0.35 s，同时爆出 24 颗水墨火星，击破粒子 ≤ 30。

**InstancedMesh 与 LOD**
- 同屏最多 **16** 只（B5 波火鸦 ×10 为编排峰值，留余量到 16）。
- 强烈推荐 `InstancedMesh`：1 个不透明实例网格（躯干、头、喙、眼、翼、尾羽按材质合并；若喙与羽毛材质不同，允许 2 个）+ 1 个尾迹火焰实例网格，**合计 2 个 draw call**。
- 振翅在顶点 shader 中完成：实例属性 `aPhase`（每只相位错开 0–2π）、`aFlapAmp`。翼顶点按到身体中线的距离加权旋转，CPU 每帧只更新实例矩阵。
- 每实例属性：`aHitFlash`、`aDissolve`、`aPhase`。

| LOD | 条件 | 做法 | 三角面/只 |
|---|---|---|---|
| LOD0 | `Z ≥ -65 m` | 完整部件，振翅，尾迹 ribbon | ≈ 600 |
| LOD1 | `Z < -65 m` | 躯干降到 `SphereGeometry(0.42, 8, 6)`，翼 `PlaneGeometry(1.5, 0.8, 3, 1)`，去掉眼与爪，尾迹改为单片加法面片 | ≈ 220 |

### 2.2 焦岩牛头兵（中速截击，HP 180）

**对照图**：黑曜焦岩构成的魁梧牛头人身妖兵，双角外弯，双眼橙红发光，颈部与肩部披暗铜甲，胸腹有熔岩裂纹；双手高举一柄巨斧，斧刃呈燃烧的橙红弧形，斧柄粗重；脚下碎岩与火星。

**尺寸**：身高 4.6 m（脚底到角尖），肩宽 2.8 m，巨斧长 3.8 m，斧刃宽 1.6 m。

**程序化部件**

| 部件 | 几何体与分段 | 三角面 |
|---|---|---|
| 牛首 | `SphereGeometry(0.55, 16, 12)` 缩放 `(1.1, 0.95, 1.2)` + 吻部 `CylinderGeometry(0.32, 0.42, 0.6, 12)` | ≈ 480 |
| 双角 ×2 | `TubeGeometry(curve, 16, 0.14, 8, false)` | ≈ 260 ×2 |
| 躯干 | `LatheGeometry(profile, 18)`，焦岩块状起伏用噪声位移 | ≈ 300 |
| 肩甲 ×2 | `SphereGeometry(0.5, 12, 8)` 半球 | ≈ 90 ×2 |
| 手臂 ×2 | `CapsuleGeometry(0.28, 1.1, 4, 10)` | ≈ 200 ×2 |
| 腿 ×2 | `CapsuleGeometry(0.34, 1.2, 4, 10)` + 蹄 | ≈ 240 ×2 |
| 巨斧 | 柄 `CylinderGeometry(0.09, 0.11, 3.8, 8)` + 斧刃 `ExtrudeGeometry`（弧形刃轮廓，`depth` 0.08，`bevelEnabled` true）或压扁的半圆柱 | ≈ 400 |
| 腰裙 | `CylinderGeometry(0.7, 0.9, 0.9, 12, 1, true)` | ≈ 50 |
| 合计 | | ≈ 3,000（LOD0） |

`Socket_Muzzle`：巨斧斧刃中心，位置在斧头节点下 `(0, 0.2, 0.3)`；3 向扇形弹从斧刃挥出方向发出。发射前斧刃 emissive 从 1.4 升到 2.2，持续 0.25 s，作为出手提示。

**动画**：悬停时身体上下浮动 ±0.15 m，周期 2.2 s；攻击时巨斧绕肩关节后摆 40° 再前劈，0.45 s；受击时躯干后仰 6°，80 ms 回正。

**材质**

| 材质 | 基色 | metalness | roughness | emissive |
|---|---|---|---|---|
| 焦岩躯体 | `#241A1A` | 0.05 | 0.88 | 裂纹 `#FF4500`，强度 1.6，占比 ≤ 15% |
| 暗铜甲 | `#6B4330` | 0.85 | 0.45 | 无；铜绿 `#4F6B5A` 混入 12% |
| 角 | `#3A2C24` | 0.05 | 0.6 | 无 |
| 斧刃 | `#3B2A24` | 0.7 | 0.4 | 刃口 `#FF6B00` → `#FFB703`，强度 2.0 |
| 眼 | `#FF6B00` | 0 | 0.3 | `#FF6B00`，强度 2.2 |

inkRim：`uRimPower` 2.5，`uInkStrength` 0.85，`uGoldStrength` 0.55。焦岩用 256×256 程序化岩石凹凸，`bumpScale` 0.03。

**受击与击破**：受击火花 10 颗 + 岩屑 3 个，命中金属部位加 2 颗金属亮点。击破：0.15 s 裂纹发光 `#FF6B00`，随后 `uDissolve` 0.55 s 从脚向上侵蚀，掉落 4–6 块黑曜碎块；近战一击必杀时碎块 ×1.5 并必掉灵珠。击破粒子 ≤ 45。

**InstancedMesh 与 LOD**
- 同屏最多 4 只（B1 三角阵 ×3 为峰值，留 1）。
- 方案：躯干、头、角、腿、肩甲合成 1 个 `InstancedMesh`（按材质最多 2 个）；双臂与巨斧需要挥砍，做成每只一个轻量 `Group`，手臂 + 斧合并为 1 个网格，绕肩枢轴旋转。每只 3 个 draw call，4 只 ≤ 6；若把挥斧也烘进顶点 shader（实例属性传挥砍相位），可降到全批 2–3 个 draw call。

| LOD | 条件 | 做法 | 三角面/只 |
|---|---|---|---|
| LOD0 | `Z ≥ -65 m` | 完整 | ≈ 3,000 |
| LOD1 | `Z < -65 m` | 牛首 `SphereGeometry(0.55, 10, 8)`，角 `TubeGeometry(curve, 8, 0.14, 5)`，四肢分段减半，斧刃不倒角 | ≈ 1,200 |

### 2.3 炼丹火炉精（重型炮台，HP 460）

**对照图**：悬浮的青铜八卦炼丹炉，圆腹，顶部为带宝珠纽的炉盖；炉盖下方一圈环形开口，排列着多个圆形发光炉口，呈橙红螺旋纹；正面中央一只赤红独眼，射出红色激光；炉腹有兽面浮雕；炉底三足；炉身下方环绕两层旋转的火焰环。

**尺寸**：炉身直径 4.2 m，总高 5.6 m（含炉盖宝珠），火环外径 6.4 m。

**程序化部件**

| 部件 | 几何体与分段 | 三角面 |
|---|---|---|
| 炉腹 | `LatheGeometry(profile, 32)`，profile 为圆腹轮廓 10 点 | ≈ 640 |
| 炉盖 | `LatheGeometry(lidProfile, 32)` + 宝珠 `SphereGeometry(0.35, 14, 10)` | ≈ 500 |
| 环形炉口 ×8 | 每个 `TorusGeometry(0.32, 0.07, 8, 18)` + 内部发光圆盘 `CircleGeometry(0.28, 16)` | ≈ 300 ×8 |
| 独眼 | `SphereGeometry(0.38, 16, 12)` 嵌入炉腹正面 | ≈ 350 |
| 兽面浮雕 | 不做几何，用 256×256 程序化高度图法线 | 0 |
| 三足 | `CylinderGeometry(0.28, 0.36, 1.2, 10)` ×3，足端兽爪 | ≈ 120 ×3 |
| 火环 ×2 | `TorusGeometry(2.8, 0.16, 6, 48)` 与 `TorusGeometry(3.2, 0.14, 6, 48)`，或用环形 ribbon + 火焰 shader | ≈ 580 ×2 |
| 合计 | | ≈ 4,600（LOD0） |

`Socket_Muzzle`：8 个炉口各一个 `Socket_Port_0..7`，位于炉口圆盘中心，随炉身旋转；螺旋弹从当前朝向玩家一侧的炉口发出，或从 8 个炉口轮流发出。激光从 `Socket_Eye`（独眼中心）发出；预警红线从同一点出发。

**动画**：炉身绕 Y 轴自转 15°/0.22 s（与螺旋弹每 0.22 s 转 15° 同步）；上下浮动 ±0.2 m，周期 2.6 s；两层火环反向旋转，上层 +40°/s，下层 −28°/s；受击炉体震动幅度 0.08 m，80 ms。

**材质**

| 材质 | 基色 | metalness | roughness | emissive |
|---|---|---|---|---|
| 青铜炉身 | `#5A4630` | 0.88 | 0.46 | 无；铜绿 `#4F6B5A` 混入 15–20%，集中在凹陷处 |
| 炉口环 | `#7A5A34` | 0.9 | 0.38 | 无 |
| 炉口内焰 | — | — | — | `#FF6B00` → `#FFB703` 螺旋纹，强度 2.2，旋转 |
| 独眼 | `#FF2A2A` | 0 | 0.2 | `#FF2A2A`，强度 2.4；激光预警期间脉动 4 Hz |
| 火环 | — | — | — | `#FF4500` → `#FFB703`，加法，强度 1.8 |

inkRim：`uRimPower` 2.8，`uInkStrength` 0.80，`uGoldStrength` 0.75。青铜用锤纹凹凸，`bumpScale` 0.01。

**受击与击破**：受击 8 颗金属火花。击破：0.3 s 炉盖弹飞（向上 6 m 翻滚），炉内火光喷出；`uDissolve` 0.9 s 炉身侵蚀，期间 3 次小爆炸（间隔 0.2 s，每次 20 颗火花）；最后八卦火环向外扩散消散；必掉升级灵珠，灵珠在爆炸结束后 0.2 s 出现。击破粒子 ≤ 90。炉盖弹飞需要炉盖是独立网格。

**InstancedMesh 与 LOD**
- 同屏 1–3 只（C1 精英双炉为 2，留 1）。数量少，每只用独立 `Group`：炉身（含炉口环、三足、兽面）合并 1；炉盖 1（击破时弹飞）；8 个炉口内焰合成 1；独眼 1；两层火环合成 1。每只 ≤ 5 个 draw call，3 只 ≤ 15。若同屏 3 只，可把炉身做成 `InstancedMesh`，但炉盖弹飞仍需独立处理，首版不强制。

| LOD | 条件 | 做法 | 三角面/只 |
|---|---|---|---|
| LOD0 | `Z ≥ -65 m` | 完整，炉腹 32 段 | ≈ 4,600 |
| LOD1 | `Z < -65 m` | 炉腹 20 段，炉口环 10 段，火环 28 段，去掉宝珠细节 | ≈ 2,200 |

### 2.4 业火灯笼鬼（隐匿狙击，HP 140）

**对照图**：赤金色六角宫灯，顶部与底部为深色金属灯盖，带尖顶装饰；灯身骨架为深色金属棱条，灯面半透明赤红；两侧垂挂破损的墨色 / 暗赤色丝带流苏，向上飘卷如火焰；灯内有发光的幽魂核心；正面射出三道细长的红色针形光束。

**尺寸**：灯身高 3.4 m（含顶饰与底坠），灯身宽 2.2 m，流苏长 2.6–3.6 m。

**程序化部件**

| 部件 | 几何体与分段 | 三角面 |
|---|---|---|
| 灯身外罩 | `CylinderGeometry(1.1, 1.1, 2.2, 6, 4)`，六棱，中部略鼓，`DoubleSide`，半透明 | ≈ 100 |
| 骨架棱条 ×6 | `CylinderGeometry(0.035, 0.035, 2.3, 5)` | ≈ 20 ×6 |
| 上下灯盖 | `CylinderGeometry(0.75, 1.15, 0.35, 6)` ×2 | ≈ 40 ×2 |
| 顶饰 | `ConeGeometry(0.18, 0.7, 6)` + 吊环 `TorusGeometry(0.16, 0.04, 6, 12)` | ≈ 160 |
| 底坠 | `ConeGeometry(0.2, 0.5, 6)` | ≈ 12 |
| 幽魂核心 | `SphereGeometry(0.55, 14, 10)`，加法发光，内部噪声流动 | ≈ 260 |
| 流苏 ×6 | `PlaneGeometry(0.28, 3.0, 1, 8)`，`DoubleSide`，边缘用噪声裁成破损 | ≈ 16 ×6 |
| 合计 | | ≈ 1,100（LOD0） |

`Socket_Muzzle`：灯身正面中心，`(0, 0, +1.15)`。3 连火针为瞄准狙击弹：电光青 `#00F0FF` 外晕 + 白核 + 暗墨环，沿速度方向拉长 1.6 倍。概念图中的红色光束是画面表现，实装弹体颜色按 VFX §1.3 的狙击弹配色，不用红色。锁定预警 0.7 s 期间，幽魂核心从强度 1.8 升到 3.0，并朝锁定方向偏转。

**动画**：高空盘旋（`ORBIT`）；灯身绕 Y 轴缓慢自转 12°/s，左右轻摆 ±6°，周期 2.8 s；流苏顶点摆动，频率 1.6 Hz，幅度随高度增大到 0.35 m，并向上卷曲。

**材质**

| 材质 | 基色 | metalness | roughness | 其他 |
|---|---|---|---|---|
| 灯面外罩 | `#B3241C` | 0.0 | 0.6 | `transparent`，opacity 0.55，emissive `#FF4500`，强度 0.8；受内部核心照亮 |
| 骨架与灯盖 | `#2A1E1A` | 0.75 | 0.42 | 鎏金边 `#C8963E` |
| 幽魂核心 | — | — | — | emissive `#FFB703` → `#FFF1C2`，强度 2.4，加法 |
| 流苏 | `#3A1418` → `#6E1E1A` | 0.0 | 0.8 | 末端 emissive `#FF4500`，强度 1.0 |

inkRim：`uRimPower` 3.6，`uInkStrength` 0.65，`uGoldStrength` 0.80。半透明外罩也要有暗墨轮廓，否则在熔岩背景上会糊成一团。

**受击与击破**：受击 6 颗火花，灯面出现短暂裂口亮线。击破：0.2 s 灯面从弹孔向外烧穿（溶解噪声沿 UV 扩散），骨架随后 0.3 s 侵蚀，合计 `uDissolve` 0.5 s；幽魂核心向上飘出 1.2 m 后化为一团墨烟；流苏在消散中继续飘动直到消失。击破粒子 ≤ 40。

**绘制顺序**：外罩半透明，`renderOrder = 15`（不透明 0 与前景火星 14 之后、己方拖尾 20 之前），必须 < 敌弹墨环 40 且 < 预警线 50；外罩 `depthWrite = false`，核心先画。

**InstancedMesh 与 LOD**
- 同屏池上限 **4** 只：B5、C3 各 ×2 为编排峰值；C2（`1:54–2:06`）灯笼鬼 ×2 与 C3（`2:02–2:12`）灯笼鬼 ×2 在 `2:02–2:06` 重叠，若 C2 的 2 只未被击破，同屏可达 4 只。4 个实例在加载期一次建满，战斗中不扩容、不新建对象。
- 每只独立 `Group`：骨架 + 灯盖 + 顶饰 + 底坠合并 1；外罩 1；核心 1；6 条流苏合并 1。每只 4 个 draw call。
- **首版即启用 `InstancedMesh` 合批**：把 4 个池位的同类部件各合成 1 个 `InstancedMesh`（`uHitFlash` / `uDissolve` 走实例属性 `aHitFlash` / `aDissolve`），4 只合计仍为 **4** 个 draw call。不合批时 4 只 = 16，会使 C3 重叠峰值超过全场 120，因此不合批不作为首版方案。

| LOD | 条件 | 做法 | 三角面/只 |
|---|---|---|---|
| LOD0 | `Z ≥ -65 m` | 完整 | ≈ 1,100 |
| LOD1 | `Z < -65 m` | 流苏减到 3 条、分段减半，核心 `SphereGeometry(0.55, 8, 6)`，去掉吊环 | ≈ 600 |

### 2.5 妖兵预算汇总

| 妖兵 | 同屏上限 | LOD0 三角面/只 | draw call |
|---|---|---|---|
| 火鸦斥候 | 16 | ≈ 600 | 全批 **2**（`InstancedMesh`） |
| 焦岩牛头兵 | 4 | ≈ 3,000 | ≤ 6（或顶点 shader 挥斧后 2–3） |
| 炼丹火炉精 | 3 | ≈ 4,600 | ≤ 15 |
| 业火灯笼鬼 | 4 | ≈ 1,100 | 合批 **4**（`InstancedMesh`，4 只合计） |
| 合计最坏 | 27 | ≈ 39,800 | **≤ 27**（火鸦 2 + 牛头 6 + 火炉 15 + 灯笼 4，灯笼鬼已合批）；若牛头兵也合批可降到 ≤ 24 |

---

## 三、性能预算与联合复审验收清单

### 3.1 全场景同屏最坏情况预算

最坏情况取四种：① 中段高潮 B5（火鸦 ×10 + 牛头兵 ×2 + 灯笼鬼 ×2）+ 主角；② 第三幕 C1（火炉精 ×2 + 牛头兵 ×2 + 火鸦 ×4）+ 主角；③ 第三幕 C3（火炉精 ×1 + 牛头兵 ×2 + 火鸦 ×4 + 灯笼鬼 ×2），并计入 C2 残留灯笼鬼 ×2 的重叠（`2:02–2:06`，灯笼鬼同屏 4）；④ Boss P2（6 面战旗）+ 主角 + 弹幕峰值。

| 类别 | 预算（VFX §5.1 拆分） | 本文目标 | 说明 |
|---|---|---|---|
| 场景不透明（地形 / 古建合并后） | ≤ 35 | ≤ 35 | |
| 主角 | 计入角色与敌人 ≤ 25 | ≤ 12 | 主角返修规范 |
| 妖兵 | 同上 | ≤ 27（火鸦 2 + 牛头 6 + 火炉 15 + 灯笼 4，灯笼鬼合批）；牛头兵也合批时 ≤ 24 | 含炼丹火炉精 ≤ 15。Boss 段妖兵已撤离，Boss 段不叠加妖兵 |
| Boss | 同上 | P1 ≤ 16，P2 ≤ 18，P3 ≤ 14 | 与妖兵不同时出现：Boss 降临前 C3 波已结束或撤离 |
| 角色与敌人小计 | ≤ 25 | 允许 Boss 段 ≤ 30，超出部分从「其余 ≤ 20」中调剂 | 见下方合计 |
| 体积云 | ≤ 4 | ≤ 4 | |
| 弹幕墨环 + 发光 | ≤ 4 | ≤ 4 | Boss 段同屏敌弹 ≤ 80 |
| 粒子 | ≤ 8 | ≤ 8 | 全局 ≤ 1,800，含变形遮罩 |
| 拖尾 | ≤ 6 | ≤ 6 | |
| 后处理 | ≤ 6 | ≤ 6 | |
| UI | ≤ 12 | ≤ 12 | |
| 其余 | ≤ 20 | ≤ 15 | |
| **合计** | **≤ 120** | **≤ 120** | |

最坏情况估算：
- B5：场景 35 + 主角 12 + 妖兵（火鸦 2 + 牛头 6 + 灯笼 8 = 16，灯笼按未合批上界计；合批后灯笼 4，合计约 109）+ 云 4 + 弹幕 4 + 粒子 8 + 拖尾 6 + 后处理 6 + UI 12 + 其余 10 ≈ **113**。
- C1：场景 35 + 主角 12 + 妖兵（火鸦 2 + 牛头 6 + 火炉 10 = 18）+ 云 4 + 弹幕 4 + 粒子 8 + 拖尾 6 + 后处理 6 + UI 12 + 其余 10 ≈ **115**。
- C3（含 C2 残留，灯笼鬼 4 只合批）：场景 35 + 主角 12 + 妖兵（火炉 5 + 牛头 6 + 火鸦 2 + 灯笼 4 = 17）+ 云 4 + 弹幕 4 + 粒子 8 + 拖尾 6 + 后处理 6 + UI 12 + 其余 10 ≈ **114**。灯笼鬼若不合批，4 只 = 16，合计约 126 > 120，因此必须合批。
- C1 与 C2 重叠（`1:54–1:58`，火炉 ×2 + 牛头 ×4 + 火鸦 ×10 + 灯笼 ×2）：妖兵 2 + 6 + 10 + 4 = 22（灯笼合批），合计约 **119**；灯笼不合批为 8，合计约 123 > 120。
- Boss P2：场景 35 + 主角 12 + Boss 18 + 云 4 + 弹幕 4 + 粒子 8 + 拖尾 6 + 后处理 6 + UI 12 + 其余 10 ≈ **115**。
- P1 破甲碎块飞散峰值：Boss 18，合计约 **115**。
- 变形遮罩期间：两套形态不同时可见，draw call 不叠加；粒子增加但 draw call 不变。

三角面：全场 ≤ 1.2 M。Boss ≤ 18,000，妖兵最坏 ≈ 39,800（16×600 + 4×3,000 + 3×4,600 + 4×1,100），主角 ≤ 6,500，其余为场景与云。

帧率：1080p 稳定 ≥ 60 FPS，1% Low ≥ 45 FPS，单帧 GPU ≤ 14.5 ms，像素比上限 1.5。战斗中 0 次新建 GPU 资源，GC 峰值 < 2 ms。

### 3.2 返修优先级

| 优先级 | 内容 | 理由 |
|---|---|---|
| **P0** | 接 PMREM 环境图 + 全部对象挂 inkRim（注入 `#include <opaque_fragment>` 之前，M1 P0-3）；去掉任何方块 / 纯色占位 | 直接决定是否触发红线 1 |
| **P0** | 三阶段形态预构建池化，变形期间不新建几何；P2 为 6 面青铜八卦烈火战旗 | 防 GC 卡顿；造型对齐锁定概念 |
| **P0** | 双肩肩甲独立 Mesh + 独立 Hitbox + 三态切换（完好 / 受损 / 断口） | 部位破坏是 P1 核心玩法 |
| **P0** | P3 白玉 + 熔岩裂纹 shader，体长 45 m，HP < 10% 脉动翻倍 | P3 是标杆关视觉高潮 |
| **P1** | 四妖兵轮廓精修、发射挂点、火鸦 `InstancedMesh` 振翅 | 前两幕画面密度最高 |
| **P1** | 各阶段 draw call 合并达标 | 60 FPS |
| **P1** | 实例属性 `aHitFlash` / `aDissolve`，避免整批闪白 | 打击感与可读性 |
| **P2** | LOD 两档、避水兽虚影水墨细节、鬃毛火焰细节、灯笼流苏破损边缘 | 首版仍须交付并闭环；本表只表示施工先后，不代表可跳过 |

### 3.3 Boss 验收清单（10 项）

| # | 检查项 | 合格标准 | 不合格表现 | 优先级 |
|---|---|---|---|---|
| B1 | P1 剪影与特征 | 14 m 重甲牛王：弯角、鼻环、灼金双目、黑曜兽面胸甲、双肩巨大赤铜兽首肩甲、16 m 混铁棍两端鎏金箍、脚下避水金睛兽虚影，对照 `boss-bull-king-p1p2.png` 左半幅可一一指出 | 方块拼装、缺肩甲兽首、缺鼻环、棍无金箍、无避水兽 | P0 |
| B2 | 肩甲独立性 | `ShoulderArmorL/R` 为独立 Mesh，各有独立 Hitbox，各 2,800 HP；打肩甲只扣肩甲血，不扣本体 36,000 | 肩甲与身体合并；打肩甲扣本体血 | P0 |
| B3 | 肩甲三态 | HP ≤ 50%（部位 HP ≤ 1,400）出现熔岩裂纹 + 黑烟并播一次 SFX_BOSS_ARMOR_CRACK；破甲时顿帧 50 ms、闪白 3 F、预切 5–7 块飞散、冲击环 12 m、露出焦黑断口并持续火星 / 电弧、踉跄 1.8 s | 肩甲直接消失；无裂纹过渡；运行时切割；无断口 | P0 |
| B4 | 破甲玩法反馈 | 破左肩后下一次 P1-A 外层 9 → 6 枚；破右肩后 P1-C 角距 20° → 28°；+10,000 与大补给；未破肩甲在 P2 变形中碎落且不加分 | 弱化未生效或立即回收已发射的弹 | P1 |
| B5 | P1 → P2 变形 | 1.8 s；火雾遮罩最浓时切换显隐；无两形态同框、无空帧；战斗中无新建几何 | 硬切；变形瞬间卡顿；时长不是 1.8 s | P0 |
| B6 | P2 造型 | 烈焰魔尊：碎甲露出赤红熔岩肌理胸膛，双角暴涨 1.6 倍为赤金雷角并缠闪电，背后扇形 6 面燃烧青铜八卦烈火战旗；无芭蕉扇 | 战旗数量不是 6；出现芭蕉扇；胸膛整体橙色亮块看不出裂纹 | P0 |
| B7 | P2 挂点 | P2-A 紫重弹从 6 个 `Socket_BannerTip_i` 发出；P2-C 三道激光分别来自双角与战旗；喘息时战旗回收一半 | 弹从身体中心凭空出现；激光起点不在角或旗上 | P1 |
| B8 | P2 → P3 变形与 P3 体量 | 2.2 s；P3 体长 45 m 四足白牛，与主角对比有压迫感；相机切入仰拍环绕 | 白牛体量与 P2 相近；变形硬切 | P0 |
| B9 | P3 材质 | 白玉 `#EAE6DF`，roughness 0.32，clearcoat 0.45，不发灰不发塑料；熔岩裂纹 `#FF4500` → `#FFB703`，亮度 2.6 进入 Bloom；HP < 10% 脉动频率翻倍；赤焰长鬃、灼金双目、巨型弯角；inkRim 3.2 / 0.90 / 0.65 | 白牛纯白无裂纹；裂纹不发光；整体发灰 | P0 |
| B10 | Boss 性能 | P1 ≤ 16、P2 ≤ 18、P3 ≤ 14 draw call；单阶段三角面 12,000–18,000；Boss 段全场 ≤ 120 draw call，1080p ≥ 60 FPS | 超预算；为了细节在战斗中创建资源 | P1 |

### 3.4 四妖兵验收清单（8 项）

| # | 检查项 | 合格标准 | 不合格表现 | 优先级 |
|---|---|---|---|---|
| E1 | 火鸦轮廓 | 赤红乌鸦，展开双翼有羽毛锯齿边，翼尖燃焰，燃烧尾迹，张喙；剪影一眼是鸟不是球 | 球或方块加两片三角翼；无尾迹 | P1 |
| E2 | 火鸦合批 | 同屏最多 16 只，`InstancedMesh` 全批 2 个 draw call；顶点 shader 振翅且各只相位不同；单只受击只闪白自己 | 每只多个 draw call；全体同步振翅如复制；一只受击全批闪白 | P1 |
| E3 | 牛头兵轮廓 | 黑曜焦岩牛头人身，弯角，橙红眼，暗铜甲，熔岩裂纹，双手巨斧且斧刃燃烧；挥斧有枢轴动作 | 方块身体；斧是长方体；无铜甲 | P1 |
| E4 | 火炉精轮廓 | 青铜八卦圆腹炉、炉盖宝珠、一圈 8 个发光炉口、赤红独眼、兽面浮雕、三足、双层反向旋转火环；炉身自转与螺旋弹同步 | 圆柱体加球；无炉口；无火环 | P1 |
| E5 | 灯笼鬼轮廓 | 六角赤金宫灯，半透明灯面，深色骨架，幽魂发光核心，破损墨色流苏摆动；半透明外罩仍有暗墨轮廓 | 不透明方盒；无核心；流苏僵直 | P1 |
| E6 | 材质与 inkRim | 四种妖兵都有 PBR 层次（金属 / 粗糙度 / 凹凸）+ 各自 inkRim 参数 + 自发光细节；金属不发灰 | 纯色塑料；无边缘光 | P0 |
| E7 | 受击与击破 | 受击闪白 50 ms（3 F）；击破 `uDissolve` 火鸦 0.35 s、牛头 0.55 s、灯笼 0.5 s、火炉 0.9 s，并有各自特色（水墨火星 / 岩块掉落 / 炉盖弹飞 / 核心飘出化墨烟） | 直接消失；闪白时长不对；火炉炉盖不弹飞 | P1 |
| E8 | 妖兵性能与 LOD | `Z < -65 m` 切换 LOD1；妖兵 draw call ≤ 27（火鸦 2 + 牛头 6 + 火炉 15 + 灯笼 4，灯笼鬼合批）；全场 ≤ 120 draw call，1080p ≥ 60 FPS | LOD 切换明显跳变；超预算 | P2 |

### 3.5 交付记录

第一版截图落地后，研发随截图附一份记录：
1. P1、P2、P3 各自的 draw call 与三角面（只渲染 Boss 时读取）。
2. 四种妖兵各自的 draw call、三角面、同屏峰值数量、是否使用 `InstancedMesh`。
3. B5 波、C1、C3（含 C2 残留灯笼鬼的 `2:02–2:06` 重叠）与 Boss P2 四个最坏场景的全场 draw call、三角面、平均 FPS 与 1% Low；其中 C3 重叠窗口必须附记录。
4. 是否已设置 `scene.environment`。
5. 变形期间是否有 `new Geometry` / `new Material`（可用性能面板的 GC 记录佐证）。
6. 首次加载、P1 肩甲受损态、P3 显形态的 Console 截图，`THREE.WebGLProgram: Shader Error` 必须为 0。

---

## 附：视觉锚点核对摘要

- `boss-bull-king-p1p2.png`（1280×720）：左半幅 P1，黑曜重甲牛王，双肩兽首肩甲，右手混铁棍，脚下避水金睛兽踏浪，背景灰墨风暴云。右半幅 P2，碎甲熔岩胸膛，燃烧双角，背后多面青铜圆纹战旗，周身烈焰。
- `boss-bull-king-p3-white-ox.png`（1280×720）：白玉巨牛悬于云海，熔岩裂纹遍布肩胸与前腿，赤焰鬃毛，赤红巨弯角，灼金双目；左下主角立于金色筋斗云，体现体量差。
- `enemies-flaming-mountain.png`（1280×720）：左起火鸦斥候、焦岩牛头兵、炼丹火炉精、业火灯笼鬼。
