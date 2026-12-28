# 《西游之刃》四主角 3D 模型返修对照规范 v1.0

> 对象：云端研发自报问题「3D 主角模型目前仍偏粗糙」。目标：把四位程序化 Three.js 主角从基础几何体拼装，提升到可对照概念图验收的国风仙侠 3A 质感。
> 依据（数值、节点名、颜色以此为准，本文不另立一套）：
> - 《西游之刃·火焰山标杆关美术与玩法圣经》v1.0 `/workspace/xiyou-blade-bible.md`
> - `/workspace/xiyou-art/hero-3d-rig-and-animation-spec.md`（节点层级、次级物理）
> - `/workspace/xiyou-art/vfx-shader-and-bullet-spec.md`（inkRim、Bloom、粒子与拖尾预算、renderOrder）
> - `/workspace/xiyou-art/ui-calligraphy-spec.md` §4（选人展示台相机、法阵、三点光）
> - `/workspace/xiyou-art/visual-review-rubric.md`（选人屏一票否决项）
> 视觉锚点：`hero-wukong.png`、`hero-bajie.png`、`hero-shaseng.png`、`hero-bailongma.png`，以及返修头像 `ready/portrait-wukong.png`、`ready/portrait-bajie.png`、`ready/portrait-shaseng.png`、`ready/portrait-bailongma.png`。
> 技术基线：Three.js r160+，WebGL2。单位米。角色面朝 `-Z`，`+Y` 向上，`+X` 为角色自身的右侧。本文左右一律指角色自身的左右。

---

## 0. 对齐锁定（返修不得改动）

| 项 | 锁定值 | 来源 |
|---|---|---|
| 层级 | `HeroRoot → BankPivot → SpinePivot`，子节点 `TorsoMesh`、`HeadGroup/FaceFxAnchor`、`LeftArmGroup/LeftHandMount`、`RightArmGroup/RightHandMount`、`WeaponMount`、`SecondaryPhysicsRoot`、`CloudMount`、`FamiliarAnchors/FamiliarL/FamiliarR` | 骨骼规范 §1.1 |
| 旋转顺序 | 全部 `rotation.order = 'YXZ'` | 骨骼规范 §1.2 |
| `HeroRoot` 原点 | 胸口发光元神点，Hitbox 半径 `0.38 m` 的球心。**若当前实现把模型原点放在脚底，必须把整棵视觉树下移，使胸口落在 `HeroRoot`，禁止改 Hitbox 去迁就模型** | 骨骼规范 §1.2；圣经判定 |
| `SpinePivot` 相对 `HeroRoot` | 悟空 `(0, -0.42, 0)`，八戒 `(0, -0.50, 0)`，沙僧 `(0, -0.48, 0)`，白龙马 `(0, -0.44, 0)` | 骨骼规范 §1.2 |
| `CloudMount` | 悟空 `(0, -0.95, 0)` 相对 `HeroRoot`；运行时抵消桶滚的滚转分量，只保留 ≤ ±8° 倾斜 | 骨骼规范 §1.2 |
| 身高 / 肩宽 | 悟空 `1.8 m`；八戒肩宽 = 悟空肩宽 × `1.45` | 圣经、骨骼规范 §0 |
| 次级长度 | 悟空双雉鸡翎各 `2.2 m`、各 6 节、节长 `0.367 m`；白龙马双缎带各 `2.6 m`、各 8 节、节长 `0.325 m` | 骨骼规范 §3.4 |
| 拖尾段数 | 雉鸡翎 20 / 披风 18；雷云 14；流沙 16；缎带 24 × 2 层 | 骨骼规范 §0、VFX §2.3 |
| 金箍棒 | 静止长度 `1.6 m`，近战视觉暴涨至 `8 m` | 骨骼规范 §2.1 |
| 专属节点 | 悟空 `CrownMount`、`FeatherRootL/R`、`CapeRoot`、`JindouCloud`；八戒 `BellyPivot`、`BeltRoot`、`ThunderCloud`；沙僧 `BeadOrbit`、`Bead_0…Bead_8`、`RobeHemRoot`、`SandVortex`、`FamiliarC`；白龙马 `RibbonRootL/R`、`DragonOrbit`、`IceCloud` | 骨骼规范 §2 |
| 悟空使魔 | 毫毛分身 ×2，延迟 `0.15 s` 跟随；使魔根节点挂在场景下，不挂 `BankPivot` | 骨骼规范 §1.1 |
| inkRim | 悟空 power 3.0 / ink 0.70 / gold 0.85；八戒 2.8 / 0.75 / 0.60；沙僧 3.2 / 0.70 / 0.50（金边混 `#2DD4BF` 30%）；白龙马 3.4 / 0.60 / 0.55（金边混 `#BAE6FD` 50%） | VFX §3.4 |
| 后处理 | ACES Filmic，曝光 `1.08`，Bloom threshold `0.85` / strength `0.52` / radius `0.42` | VFX §3.1 |
| 选人台 | FOV `42°`，相机 `(0, 1.35, 5.2)`，`lookAt(0, 1.05, 0)`，角色 `x = +1.15`，初始偏航 `-18°`；法阵半径 `1.6 m`、高 `0.12 m` | UI §4.2 |
| 本体粒子上限 | 悟空 90，八戒 110，沙僧 80，白龙马 100。模型返修不得靠堆粒子补造型 | VFX §2.3 |
| 己方拖尾 | `uEmissive ≤ 1.2`，`uOpacity ≤ 0.6`；禁止用敌弹识别色 `#FF1E56` / `#00F0FF` / `#C026D3` 做主色 | VFX §2.2 |

研发日志里出现过的现状，按病灶对号入座，不要只做局部补贴：选人台主角「仍像原始几何体」；战斗里主角「为红色斗篷与简单面部」；自评结论是「仅靠 heroes.js 的细节修补无法根治，必须重写主角构建器以修正比例」。本文按重写构建器来写。

---

## 一、程序化建模「粗糙方块 / 低模占位」五大病灶与 Three.js 根治配方

### 病灶 1：缺面部与头冠立体雕塑（蛋形光头 / 盒体拼脸）

**判定为病灶（任一即成立）**
- 头部是未变形的球、胶囊或盒子，没有眉骨、下颌、吻部或鼻梁。
- 悟空、八戒没有吻部与耳；沙僧、白龙马没有可辨的眉、鼻、眼。
- 头冠是一个圆锥或圆环，雉鸡翎、龙角、发髻缺失或短于规定长度。
- 选人台近景里，脸是一块纯色，眼睛不发光或不存在。

**根治：分层头部，禁止交付光秃球体。**

头部骨架（挂在 `HeadGroup` 下，`HeadGroup` 在颈根；悟空颈根约 `(0, 0.62, 0)` 相对 `SpinePivot`）：

| 层 | 做法 | 最低分段 |
|---|---|---|
| 颅骨 | `new THREE.SphereGeometry(r, 24, 20)`，然后按下表做顶点非均匀缩放与位移，最后 `geometry.computeVertexNormals()` | 24 × 20 |
| 吻部 / 鼻 | 独立网格，不要指望颅骨位移挤出完整吻部 | 见角色 |
| 眉弓 | 左右各一条压扁的 `CapsuleGeometry` 或沿眉弓的短 `TubeGeometry` | 胶囊 radial 8，tubular 6 |
| 眼眸 | 独立小球或贴在眼窝前的小圆片，挂 `FaceFxAnchor` | `SphereGeometry(rEye, 12, 10)` |
| 耳 | 独立网格 | 见角色 |
| 冠冕 / 发髻 | `LatheGeometry(pts, 24)` 做冠座与发髻，`ExtrudeGeometry` 做冠沿浮雕与凤翅 | 旋转 24 |

颅骨半径 `r`（颅骨中心到头顶，不含冠）：悟空 `0.145 m`，八戒 `0.20 m`，沙僧 `0.125 m`，白龙马 `0.118 m`。头身比按「含冠不含翎 / 不含角的身高 ÷ 头高」控制在 6.2–7.0，**八戒除外**；八戒因头大、肩宽、腹厚，头身比锁定约 **5.8**（允许 5.6–6.0），但仍须满足肩宽为悟空 1.45 倍，战斗背面不靠脸识别，选人近景必须能看出五官。

颅骨顶点变形（在几何体局部坐标，颅骨中心为原点，面前为 `-Z`）：

```js
function sculptSkull(geo, r, profile) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ny = THREE.MathUtils.clamp(v.y / r, -1, 1); // -1 下颌，+1 头顶
    // 下颌收窄
    if (ny < -0.10) {
      const t = (-0.10 - ny) / 0.90;
      v.x *= 1 - profile.jawNarrow * t;
      v.z *= 1 - profile.jawFlat * t;
    }
    // 眉骨前推：面前半球、眉线高度
    if (v.z < 0 && ny > 0.08 && ny < 0.42) {
      const band = 1 - Math.abs(ny - 0.24) / 0.18;
      v.z -= profile.browPush * r * Math.max(band, 0);
    }
    // 颧骨外扩
    if (ny > -0.25 && ny < 0.12) {
      v.x *= 1 + profile.cheek * (1 - Math.abs(ny + 0.05) / 0.3);
    }
    // 后脑略扁，避免正圆
    if (v.z > 0) v.z *= profile.backFlatten;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
}
```

| profile | jawNarrow | jawFlat | browPush | cheek | backFlatten |
|---|---|---|---|---|---|
| 悟空（猴相，吻部另做） | 0.18 | 0.08 | 0.10 | 0.06 | 0.92 |
| 八戒（猪相，吻部另做） | 0.10 | 0.04 | 0.08 | 0.10 | 0.94 |
| 沙僧（人面，方颌） | 0.12 | 0.06 | 0.07 | 0.04 | 0.90 |
| 白龙马（人面，尖颌） | 0.26 | 0.10 | 0.05 | 0.02 | 0.93 |

**吻部与五官**

- 悟空：吻部 `SphereGeometry(0.072, 16, 12)`，缩放 `(1.15, 0.78, 1.05)`，中心放在颅骨前方 `(0, -0.045, -0.125)`（相对颅骨中心）。吻部肤色 `#E2B48A`，与面部金褐毛 `#C4A06A` 分开。鼻头两个小凹用深色 `#6B3E32` 小球压进吻部，半径 `0.012 m`。耳：左右 `SphereGeometry(0.038, 12, 10)` 缩放 `(0.45, 1.0, 0.7)`，贴在颅骨两侧，耳内 `#C9897A`。
- 八戒：吻部用 `CylinderGeometry(0.055, 0.078, 0.11, 16, 1)`，轴向转到朝 `-Z`，前端加 `CircleGeometry(0.055, 16)` 做鼻盘，鼻盘 `#C47A72`，两个鼻孔 `#5A3030`。獠牙：左右 `ConeGeometry(0.012, 0.045, 8)`，`#EFE6D2`，从下颌两侧向上露出，长度不超过 `0.05 m`，避免变成象牙。耳：大而下垂，`SphereGeometry(0.09, 14, 10)` 缩放 `(0.35, 1.15, 0.85)`，外耳 `#3A2A28`，内耳 `#8A5348`。鬃毛：沿头顶到后颈排 14–18 片 `ConeGeometry(0.018, 0.09, 5)`，`#1C1614`，形成概念图里的黑色鬃脊。
- 沙僧：鼻梁 `BoxGeometry` 禁止。用 `CapsuleGeometry(0.012, 0.028, 4, 8)` 竖贴面中，颜色比皮肤暗一档。眉：两条，`#1A1412`。眼：细长，上眼睑用一条暗色薄片压住上缘，形成冷峻。长须见第二节，必须完整到胸前，不得在下颌截断。
- 白龙马：鼻梁同样用细胶囊。唇用一条宽 `0.028 m`、高 `0.008 m` 的压扁胶囊，`#C47B78`。眉细而平。银白长发见第二节，发际线要盖住颅骨前缘，不能露出一圈光头接缝。

**眼睛（`FaceFxAnchor`）**

| 角色 | 眼眸 | 自发光 | 说明 |
|---|---|---|---|
| 悟空 | 两颗 `SphereGeometry(0.016, 12, 10)`，虹膜 `#FFE066` | emissive `#FFE066`，emissiveIntensity `1.8` | 圣经：火眼金睛 Bloom `1.8`。Bloom 阈值 0.85，1.8 会进 Bloom，形成金瞳，但不得大到糊掉眉骨 |
| 八戒 | 小而圆，虹膜 `#F0C14A`，外圈深褐 | emissive `#A855F7`，emissiveIntensity `0.35` | 概念图是怒目，不是紫光眼。紫电留给钉钯与雷云 |
| 沙僧 | 深褐近黑 `#2A211C`，细长 | 不自发光 | 青光来自念珠，不来自眼睛 |
| 白龙马 | 浅金褐 `#C6A36A`，清亮 | emissive `#BAE6FD`，emissiveIntensity `0.25` | 只做一点冷光，龙角才是 `#BAE6FD` 主发光 |

眼白不要做成纯白大球。眼白 `#F3E6D4`，面积小于虹膜的 1.4 倍。

**冠冕**

`LatheGeometry` 的轮廓点用 `Vector2(半径, 高度)`，单位米，旋转 24 段：

```js
// 悟空紫金冠座：下沿外撇、中段收、顶沿再外翻
const crownPts = [
  new THREE.Vector2(0.150, 0.00),
  new THREE.Vector2(0.162, 0.02),
  new THREE.Vector2(0.148, 0.055),
  new THREE.Vector2(0.132, 0.090),
  new THREE.Vector2(0.140, 0.115),
  new THREE.Vector2(0.118, 0.130),
];
const crown = new THREE.LatheGeometry(crownPts, 24);
```

冠沿浮雕不要用贴图冒充唯一手段：至少 6 枚 `ExtrudeGeometry` 小云头，挤出厚度 `0.012 m`，bevel `0.003 m`，沿冠座圆周排布。悟空冠身鎏金 `#D9A13B`，中间一圈紫金带 `#6B3A8C`，对照 `ready/portrait-wukong.png` 的紫金冠与额前金饰。

额箍：悟空若加紧箍，用 `TorusGeometry(0.148, 0.008, 8, 28)`，`#E6C15A`，贴在冠下沿与眉骨之间，不得挡住火眼金睛。

验收：选人台把相机临时推到距头部 `1.6 m`，截一张正面与一张四分之三侧脸。四张都必须能指出眉骨、眼睛、以及该角色的吻部或鼻梁。出现光头球、无五官，本病灶不通过。

---

### 病灶 2：缺披风、飘带与衣袍层次（纸片或硬邦邦平板）

**判定为病灶**
- 披风是单面 `PlaneGeometry`，转到背面或侧面时消失、闪烁或变成一条线。
- 披风、缎带、下摆完全不动，或整块刚体跟着身体转。
- 躯干只有一层，看不出内衬、外甲、裙甲、云肩的叠穿。
- 越肩背面看不到披风、双翎、念珠环或双缎带这些大剪影。

**根治**

1. **双面柔布。** 披风、袍摆、缎带一律 `side: THREE.DoubleSide`。分段：

```js
const cape = new THREE.PlaneGeometry(width, height, 8, 16); // 宽 8 段，长 16 段
cape.computeVertexNormals();
```

2. **顶点波浪只做细节，大形由 Verlet 链条驱动。** 链条参数不得改骨骼规范 §3.4。网格顶点按最近的链节做蒙皮式跟随：每个顶点记录所属链节与权重，每帧用链节位置重建，不要每帧 `new` 数组。

```js
// 在已有 position 副本 base 上叠加波浪。u 沿宽度 0..1，v 沿长度 0（根）..1（摆）
function waveCloth(pos, base, time, amp, freq, speed) {
  for (let i = 0; i < pos.count; i++) {
    const x = base.getX(i), y = base.getY(i), z = base.getZ(i);
    const v = /* 0 根 → 1 摆 */ clothV[i];
    const u = clothU[i];
    const w = Math.sin(v * freq * Math.PI * 2 - time * speed + u * 1.7) * amp * v * v;
    pos.setXYZ(i, x, y, z + w); // 沿布面法向的近似：局部 +Z 为背面
  }
  pos.needsUpdate = true;
}
```

| 布件 | 网格 | 波浪 amp | freq | speed | 链条 |
|---|---|---|---|---|---|
| 悟空披风 | `PlaneGeometry(1.15, 1.45, 8, 16)`，下摆撕成 5–7 个缺口（删掉摆缘若干三角，或把摆缘顶点沿长度方向错开 `0.08–0.18 m`） | `0.045 m` | 1.6 | 2.4 | `CapeRoot` 5 节，节长 `0.28 m` |
| 悟空披风拖尾 | 另做 18 段 ribbon，不替代链条 | — | — | — | 视觉拖尾 |
| 八戒背后朱砂战袍下摆 | `PlaneGeometry(0.95, 0.85, 8, 12)`，破边 | `0.030 m` | 1.2 | 1.6 | 可挂 `SecondaryPhysicsRoot`，4 节，参数同沙僧下摆量级，摆幅小于悟空披风 |
| 沙僧道袍下摆 | `PlaneGeometry(0.72, 0.95, 8, 12)` | `0.022 m` | 1.1 | 1.3 | `RobeHemRoot` 4 节，节长 `0.22 m` |
| 白龙马缎带 | 每条用 `TubeGeometry` 或双层带状网格，见下 | 丝绸波振幅 `0.08 m` | 波长 `0.9 m` | `1.4 m/s` | `RibbonRootL/R` 各 8 节 |

3. **流体飘带用管，不用纸片。**

```js
const curve = new THREE.CatmullRomCurve3(chainPoints); // 8 个链节世界点，转到缎带局部
const ribbon = new THREE.TubeGeometry(curve, 32, radius, 10, false);
```

白龙马缎带要「双层」：外层半透明冰湖青，内层更窄、更亮的芯。外层半径根部 `0.055 m`，末端 `0.012 m`；内层半径约为外层的 `0.45`。`TubeGeometry` 半径恒定，所以半径收分在生成后按顶点到根部的弧长比例缩放截面，或改用自定义带状几何：沿曲线两侧展开，宽度从 `0.16 m` 收到 `0.03 m`。推荐带状几何，侧面看仍有宽度，背面剪影才成立。双层都 `transparent: true`，`depthWrite: false`，renderOrder `20`。

4. **叠穿，至少三层可读。**

| 角色 | 内层 | 中层 | 外层 |
|---|---|---|---|
| 悟空 | 玄黑内衬 `#1B181C`，袖与裤 | 锁子黄金甲 `#D9A13B`，胸、腹、臂 | 火红披风 `#B82318` + 兽面吞肩 + 胫甲 |
| 八戒 | 朱砂战袍 `#9E2A2B`，从甲缝与下摆露出 | 乌金云纹半身铠 `#2C3038` | 大肩甲 + 铜铃腰带 + 背后斜挂钉钯 |
| 沙僧 | 深黛僧衣 `#1E3A4C` | 交领与腰带，颜色深一档 `#163040` | 鎏金护肩 `#C5A059` + 颈前念珠 + 背后宝杖 |
| 白龙马 | 月白内袍 `#F4F7F8` | 月白龙鳞轻甲 `#E8F1F5` | 双肩冰蓝缎带 + 鳞片肩甲 |

肩甲、裙甲用独立网格，和躯干之间留 `0.012–0.025 m` 间隙，形成厚度阴影。裙甲片：每片 `ExtrudeGeometry`，厚 `0.018 m`，悟空前后左右共 6–8 片，八戒 8 片且更宽。

5. **背面越肩必须有动态剪影。** 战斗相机在主角后上方，看到的是背。因此：
- 悟空披风从双肩向后下方展开，宽度 ≥ `1.05 m`，并有破边；双翎从冠后向上再向后弯，单根 `2.2 m`。
- 八戒钉钯斜挂背后，钯杆从左肩后伸到右胯后，钯头在一侧肩外。
- 沙僧 9 珠公转半径 `0.42 m`，从背面能看到绕颈的环；宝杖横在背后。
- 白龙马两条缎带从双肩向后飘 `2.6 m`，左右相位差 `0.5π`。

验收：战斗越肩截图转灰度剪影。若披风/缎带/双翎在侧面角度消失，或布料是一块不动的矩形，本病灶不通过。

---

### 病灶 3：武器比例失真与几何简陋（牙签棍 / 矩形木板斧）

**判定为病灶**
- 金箍棒细于 `0.045 m` 直径，或两端没有箍，或长度不是静止 `1.6 m`。
- 钉钯是一块板加几根直线，齿数不是 9，齿不弯曲。
- 降妖宝杖两端造型相同，或没有中段红缨。
- 龙角剑是一根无脊的圆柱，或战斗中完全看不见剑。

**根治：四把武器的世界尺寸与分节。** 武器局部：握持点为 `WeaponMount` 原点，尖端朝 `-Z` 为待机约定；斜背、斜挂时只旋转 `WeaponMount`，不改网格长度。

#### 金箍棒（悟空）— 静止全长 `1.6 m`

| 节 | 长度 | 直径 | 材质 |
|---|---|---|---|
| 前端鎏金箍 | `0.22 m` | `0.078 m`，外箍凸缘 `0.086 m` | 鎏金 `#E0B04A`，metalness `0.92`，roughness `0.22` |
| 中段 | `1.16 m` | `0.062 m` | 赤金 `#D9A13B`，表面暗纹 |
| 后端鎏金箍 | `0.22 m` | 同前端 | 同前端 |

- 杆身 `CylinderGeometry(0.031, 0.031, 1.16, 16, 1)`。两端箍 `CylinderGeometry(0.039, 0.039, 0.22, 16, 1)`，箍口再加 `TorusGeometry(0.040, 0.006, 8, 20)`。
- 中段暗纹：程序化粗糙度贴图上做螺旋细槽，不要另加一圈圈独立圆环（会爆 draw call）。若要立体箍线，中段只允许 2 道细环，位于距两端箍 `0.18 m` 处。
- 发光：箍口内侧一条 `#FFE066` 细环，emissiveIntensity `1.1`，平时不抢火眼金睛；蓄力时中段流动符文，emissiveIntensity 升到 `1.6`。
- 近战暴涨到 `8 m` 时，只缩放沿棒轴的长度，直径最多乘 `1.15`，禁止直径跟着长度乘到变成柱子。缩放写在 `WeaponMount` 的子节点 `StaffMesh` 上。
- 待机：斜背，与脊柱夹角 `28°`（骨骼规范 §2.1）。选人台可以双手横持，对照 `hero-wukong.png` 的横持姿态；战斗默认斜背，避免横棒挡住准星。

#### 九齿钉钯（八戒）

| 部位 | 尺寸 |
|---|---|
| 全长（钯尾到齿尖） | `2.15 m` |
| 钯杆 | 长 `1.62 m`，直径 `0.055 m` |
| 钯头横梁 | 宽 `0.78 m`，厚 `0.07 m`，高 `0.09 m` |
| 9 齿 | 每齿弧长 `0.34 m`，根部直径 `0.028 m`，尖端 `0.008 m`；齿间距约 `0.078 m` |
| 钯尾 | 鎏金镦 `0.12 m` |

- 钯杆 `CylinderGeometry(0.0275, 0.0275, 1.62, 12, 1)`，深褐木/铁 `#3A2A22`，两端鎏金套 `#C89B3C`。
- 横梁 `BoxGeometry` 可以做芯，但外轮廓必须加兽面浮雕（`ExtrudeGeometry`），不能停在矩形木板。
- **9 根齿各自独立。** 每根用 `TubeGeometry(curve, 12, r, 8)`，曲线为向前再向下弯的二次弧，弯曲角约 `35°`。齿数必须能数出 9，禁止用一张带齿的平面。
- 齿与横梁：鎏金钯首 `#C89B3C`。熔岩暗纹：齿面粗糙度贴图里做裂纹，裂纹 emissive `#FF6A1A`，emissiveIntensity `0.7`。紫电 `#A855F7` 是电弧特效，不是把整把钯涂紫；电弧用 2 条细管或粒子，Bloom `1.6` 只给电弧。
- 待机斜挂背后；攻击时换到双手（骨骼规范 §2.2）。

#### 降妖宝杖（沙僧）

| 部位 | 尺寸 |
|---|---|
| 全长 | `2.40 m` |
| 杆 | 直径 `0.048 m`，中段可见长度约 `1.55 m` |
| 一端月牙铲 | 月牙外径 `0.42 m`，刃宽 `0.07 m`，开口朝外 |
| 另一端圆铲 | 铲面宽 `0.28 m`，高 `0.22 m`，圆头 |
| 中段红缨 | 缨长 `0.32 m`，束径 `0.06 m` |

- 月牙：`TorusGeometry(0.18, 0.028, 8, 24, Math.PI * 1.15)` 再压扁厚度，或 `ExtrudeGeometry` 月牙轮廓，挤出 `0.022 m`。圆铲：`CylinderGeometry(0.14, 0.11, 0.04, 18)` 压成铲形，边缘加刃。两端都套鎏金箍 `#C5A059`。
- 杆身深色 `#2A2420`，分段金箍 4 道，每道 `TorusGeometry(0.028, 0.006, 6, 16)`。
- 红缨：`#9E2A2B`，6–8 条细带，挂在杆中点，随 `RobeHemRoot` 同量级摆动，幅度更小。概念图两端是金饰月牙与铲，红缨是本文与任务口径要求的中段识别件，必须做，但不要大到盖住两端造型。
- 待机背负，杆接近水平横在背后，两端从肩两侧露出。这是沙僧背面剪影的横杆。

#### 玉龙飞剑 / 龙角剑（白龙马）

圣经战斗输出是飞剑弹幕；骨骼规范 `WeaponMount` 写的是「龙角剑，悬于右手侧」。两者都要有，不要互相替换：

| 物件 | 尺寸 | 挂点 |
|---|---|---|
| 随身龙角剑 | 全长 `1.05 m`，刃长 `0.78 m`，刃宽 `0.055 m`，脊厚 `0.014 m` | `WeaponMount`，悬于右手侧 |
| 普攻飞剑 | 视觉长 `1.4 m`（VFX §2.3） | 弹幕系统，不计入角色本体三角面，但造型要与随身剑同族 |

- 剑身截面做成菱形多棱：自定义 4 棱或 6 棱柱，中央剑脊隆起。禁止 `CylinderGeometry` 当剑。
- 刃 `#E8F1F5`，脊 `#BAE6FD`，metalness `0.75`，roughness `0.18`，clearcoat `0.6`。
- 剑格为简化龙首，`#D6E4EA`，双眼小点 `#BAE6FD`。
- 冰蓝剑气拖尾：ribbon 或剑身外扩一层透明壳，颜色 `#BAE6FD` → `#0284C7`，`uEmissive ≤ 1.2`。
- 待机剑尖朝前下方，不横在屏幕中央。

验收：选人台侧面截图，用画面中角色身高像素换算。金箍棒静止长度应落在 `1.6 m ± 0.08 m`；钉钯 9 齿可数；宝杖两端形状不同且中段有红缨；龙角剑有剑脊。任一武器仍是无分节圆柱或矩形板，本病灶不通过。

---

### 病灶 4：PBR 材质发灰 / 塑料感（无环境贴图、无微表面纹理、无边缘光）

**原因。** `MeshStandardMaterial` / `MeshPhysicalMaterial` 的金属度接近 1 时，漫反射接近 0，颜色几乎全部来自环境反射。没有 `scene.environment` 时，金属只能反射场景里的直接光，锁子黄金甲 `#D9A13B`、乌金 `#2C3038`、月白龙鳞都会变成发黑、发灰的塑料。只把 `metalness` 降到 0 会变成哑光塑料，也不合格。

**修复三件套，缺一不可。**

#### ① 程序化环境：`PMREMGenerator`

火焰山没有外部 HDR 文件。用程序化场景生成环境图，颜色对准圣经：高空炽金橙 `#FF8C2B`，暮云绛紫 `#3A1C3D`，地面黑曜 `#1C1517`，熔岩 `#FF4500` / `#FFB703`。

```js
function buildHeroEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = new THREE.Scene();

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(20, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        top: { value: new THREE.Color('#3A1C3D') },
        mid: { value: new THREE.Color('#FF8C2B') },
        bot: { value: new THREE.Color('#1C1517') },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vP;
        uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
        void main(){
          float h = normalize(vP).y;
          vec3 c = mix(bot, mid, smoothstep(-0.35, 0.15, h));
          c = mix(c, top, smoothstep(0.25, 0.85, h));
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
  );
  env.add(sky);

  // 两块暖色面光源，给金属一条可辨的高光形状，避免只有均匀灰反射
  const key = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFD9A0') })
  );
  key.position.set(-6, 7, 4);
  key.lookAt(0, 0, 0);
  env.add(key);

  const lava = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#FF6A1A') })
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.y = -4;
  env.add(lava);

  const rt = pmrem.fromScene(env, 0.04);
  pmrem.dispose();
  sky.geometry.dispose(); sky.material.dispose();
  key.geometry.dispose(); key.material.dispose();
  lava.geometry.dispose(); lava.material.dispose();
  return rt; // 返回渲染目标本体，便于登记与释放；贴图取 rt.texture
}

// 环境图在应用启动时生成一次并全局复用；重开、切角、回到选人不重建。
let heroEnvRT = buildHeroEnvironment(renderer);
scene.environment = heroEnvRT.texture;

// 仅在必须重建时调用（例如渲染器上下文丢失后恢复）；先释放旧目标，避免显存逐次增长。
function rebuildHeroEnvironment(renderer) {
  const old = heroEnvRT;
  heroEnvRT = buildHeroEnvironment(renderer);
  scene.environment = heroEnvRT.texture;
  if (old) old.dispose();
}

// 应用退出或整体销毁时：
function disposeHeroEnvironment() {
  scene.environment = null;
  if (heroEnvRT) heroEnvRT.dispose();
  heroEnvRT = null;
}
// 不使用 scene.environmentIntensity：基线 r160 的 Scene 上没有该属性，赋值不报错也不生效。
// 环境强度统一写在材质上：
for (const m of heroMaterials) m.envMapIntensity = 1.05; // heroMaterials = 该角色全部 MeshPhysicalMaterial；金属目标 0.9–1.2，见下
```

金属的 `envMapIntensity` 目标 `0.9–1.2`。低于 `0.6` 会重新发灰。不要用 `scene.background = env` 把环境图直接铺成背景，背景仍是火焰山场景。

选人台三点光保持 UI §4.2：主光 `#FFD9A0` 强度 `3.2`，轮廓光强度 `4.0`（悟空 `#FFB703` / 八戒 `#A855F7` / 沙僧 `#2DD4BF` / 白龙 `#38BDF8`），底部补光 `#FF6A1A` 强度 `1.6`，半球光天空 `#3A1C3D`、地面 `#1C1517`、强度 `0.6`。环境贴图是补反射，不替代这三点光。

#### ② 程序化 256×256 `CanvasTexture`：高度 → 法线，另出粗糙度

四类微表面：锁子甲鳞纹、乌金锤纹、织锦布纹、珠光龙鳞。全部离线或启动时生成一次，禁止每帧重绘。

```js
function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function heightToNormal(heightCanvas, strength = 2.2) {
  const s = heightCanvas.width;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, s, s).data;
  const [out, ctx] = makeCanvas(s);
  const img = ctx.createImageData(s, s);
  const h = (x, y) => src[(((y + s) % s) * s + ((x + s) % s)) * 4] / 255;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const nz = 1;
      const len = Math.hypot(dx, dy, nz);
      const i = (y * s + x) * 4;
      img.data[i]     = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(out);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}
```

高度图内容：

| 纹理 | 画法 | repeat | normalScale | 用于 |
|---|---|---|---|---|
| 锁子甲鳞纹 | 交错半圆鳞片，行距 `14 px`，鳞宽 `16 px`，鳞缘暗、鳞心亮 | `3, 3` | `(0.7, 0.7)` | 悟空黄金甲、肩甲 |
| 乌金锤纹 | 低频噪声 + 稀疏凹坑，坑半径 `3–7 px` | `2, 2` | `(0.55, 0.55)` | 八戒乌金甲 |
| 织锦布纹 | 经纬线，间距 `4 px`，再叠大尺度云纹暗花 | `4, 4` | `(0.35, 0.35)` | 披风、僧衣、战袍、缎带根部 |
| 珠光龙鳞 | 与锁子甲同类但鳞更圆、重叠更多，行距 `12 px` | `4, 3` | `(0.45, 0.45)` | 白龙马鳞甲 |

粗糙度图用同一高度图反相或降对比：鳞缘 roughness 高 `+0.08`，鳞心低 `-0.06`，再夹紧到该材质规定值 ±0.1。`roughnessMap` 的 `colorSpace` 为 `NoColorSpace`。

没有 `CanvasTexture` 条件时，最低限度用 `bumpMap` 指向同一高度图，`bumpScale`：锁子甲 `0.012`，乌金 `0.008`，织锦 `0.004`，龙鳞 `0.006`。不能既无法线也无凹凸。

#### ③ 材质参数与 inkRim

统一用 `MeshPhysicalMaterial`。clearcoat 只给需要清漆/珠光的表面，布料 clearcoat 为 `0`。

| 材质类 | metalness | roughness | clearcoat | clearcoatRoughness | 备注 |
|---|---|---|---|---|---|
| 悟空锁子黄金甲 | `0.88` | `0.24` | `0.25` | `0.30` | 圣经金属度/粗糙度 |
| 八戒乌金重甲 | `0.82` | `0.35` | `0.12` | `0.40` | 圣经 |
| 沙僧深黛僧衣 | `0.02` | `0.75` | `0` | — | 圣经粗糙度 `0.75` |
| 白龙马月白龙鳞 | `0.65` | `0.28` | `0.90` | `0.18` | 圣经 Clearcoat `0.9` |
| 鎏金饰件 | `0.90` | `0.26` | `0.20` | `0.28` | 钯首 `#C89B3C`、护肩 `#C5A059` |
| 皮肤 | `0.00` | `0.55` | `0.04` | `0.6` | |
| 毛发 / 鬃毛 | `0.00` | `0.72` | `0` | — | |
| 云雾 | 不走金属流程 | — | — | — | 透明、噪声、金边，见各角色 |

inkRim 按 M1 P0-3 锁死口径注入 `onBeforeCompile`，插入位置为 `#include <opaque_fragment>` **之前**；禁止插在 `lights_fragment_end` 之后（Three.js r160 中 `outgoingLight` 在 `lights_fragment_end` 之后才声明，插在其后会报 `'outgoingLight' : undeclared identifier`，材质编译失败）。VFX §3.4 只提供 inkRim 的算法与参数表，其代码注释里的注入位置以本条 P0-3 口径为准。四主角参数用第 0 节锁定表，不要四人共用一组。轮廓最外圈要能看到暗墨线 `#120B18`，受光侧有暖金边。熔岩背景上，暗墨线是角色从背景里跳出来的依据。

可直接粘贴的 inkRim 注入（加载期执行一次；四主角各建一份 uniform，参数取第 0 节锁定表）：

```js
// inkRim：插入 #include <opaque_fragment> 之前（M1 P0-3）。禁止 lights_fragment_end 之后。
const INK_RIM_PARS = `
uniform float uRimPower;
uniform float uInkStrength;
uniform float uGoldStrength;
uniform vec3  uRimLightDirView;
uniform vec3  uGoldRimColor;   // 悟空 / 八戒为 #FFB703；沙僧混 #2DD4BF 30%；白龙马混 #BAE6FD 50%
`;
const INK_RIM_BODY = `
{
  float ndv  = max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
  float fres = pow(1.0 - ndv, uRimPower);                 // uRimPower 2.5–4.0
  float ndl  = dot(normalize(normal), normalize(uRimLightDirView));
  float litSide = smoothstep(-0.2, 0.6, ndl);
  vec3 inkLine = vec3(0.071, 0.043, 0.094);               // #120B18
  float inkMask  = smoothstep(0.55, 0.95, fres) * (1.0 - litSide * 0.6);
  float goldMask = smoothstep(0.35, 0.85, fres) * litSide;
  outgoingLight = mix(outgoingLight, inkLine, inkMask * uInkStrength);
  outgoingLight += uGoldRimColor * goldMask * uGoldStrength;
}
`;

function applyInkRim(material, p) {
  const u = {
    uRimPower:        { value: p.power },
    uInkStrength:     { value: p.ink },
    uGoldStrength:    { value: p.gold },
    uRimLightDirView: { value: new THREE.Vector3(-0.4, 0.8, 0.45).normalize() }, // 视图空间主光方向，随主光更新
    uGoldRimColor:    { value: new THREE.Color(p.goldHex) },
  };
  material.userData.inkRim = u;               // 运行时只改 value，不新建对象
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);        // 绑定同一组 uniform 对象
    shader.fragmentShader = INK_RIM_PARS + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      INK_RIM_BODY + '\n#include <opaque_fragment>'
    );
  };
  material.customProgramCacheKey = () => 'inkRim_v1';
  material.needsUpdate = true;
  return material;
}

// 例：悟空
// applyInkRim(wukongArmorMat, { power: 3.0, ink: 0.70, gold: 0.85, goldHex: '#FFB703' });
// 沙僧 goldHex：#FFB703 与 #2DD4BF 按 70/30 混合；白龙马 goldHex：#FFB703 与 #BAE6FD 各 50%。
```

若同一材质还要注入 `uHitFlash` 或 `uDissolve`，在同一个 `onBeforeCompile` 里完成：dissolve 同样插在 `#include <opaque_fragment>` 之前，并使用自定义 varying `vWorldPos`，顶点里写 `vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`，不依赖 `vWorldPosition`（P0-3）。提审时附首次加载 Console 截图，`THREE.WebGLProgram: Shader Error` 必须为 0。

自发光强度对照圣经 Bloom 标注，写入 `emissiveIntensity`，并确认该值高于 Bloom 阈值 `0.85` 时才会泛光：

| 发光 | 颜色 | emissiveIntensity | 圣经 Bloom 标注 |
|---|---|---|---|
| 火眼金睛 | `#FFE066` | `1.8` | `1.8` |
| 八戒紫电 | `#A855F7` | `1.6` | `1.6` |
| 沙僧青玉流沙 | `#2DD4BF` | `1.5` | `1.5` |
| 白龙马龙角剑芒 | `#BAE6FD` | `1.7` | `1.7` |

验收：选人台截图，黄金甲高光应是暖白到金色的条状反射，暗部仍是金色而不是灰褐。把 `scene.environment` 临时设为 `null` 再截一张，若两张几乎一样，说明环境反射没接上。金属区域平均饱和度若明显低于概念图，且呈灰，本病灶不通过。

---

### 病灶 5：背面剪影雷同（越肩视角分不清谁是谁）

**判定为病灶：** 去掉颜色、只留黑色剪影后，两名角色在 1 秒内不能稳定区分；或四人都是「一个身子加一块背后矩形」。

**1 秒背面轮廓识别法则。**（时限以 `qa-reports/m1-manual-review-sheet.md` 失败模式 3 为准：去色剪影无法在 1 秒内区分即直接 P0 打回。） 战斗相机越肩，角色约占画面高度的 18%–28%。识别只靠大形，不靠五官。

| 识别键 | 孙悟空 | 猪八戒 | 沙和尚 | 白龙马 |
|---|---|---|---|---|
| 肩宽比（以悟空含肩甲肩宽为 1.00） | `1.00` | `1.45` | `1.18` | `0.92` |
| 头顶以上剪影 | 双翎向上再向后分成两道弧，单根 `2.2 m`，左右不完全对称（相位差 `0.15 s`） | 黑色鬃脊 + 小冠，高度低，不向两侧展开 | 发髻与金冠，一道竖向突起，无长翎 | 分叉晶莹龙角，左右各一枝，向上分叉，跨度约 `0.42 m` |
| 背后大件 | 宽破披风，向一侧甩开 | 斜挂钉钯，一道斜线 + 一端 9 齿的耙头 | 横贯背后的双头宝杖，一道近水平长杆，两端形状不同 | 两条 `2.6 m` 缎带向后上方飘，呈双飘带 |
| 身周附件 | 左右毫毛分身，金红气旋，延迟跟随 | 左右玄铁莲花灯，块状 | 9 珠绕颈成环，另有 3 主珠三角阵 | 2 条迷你玉龙绕身盘旋，轨道半径 `1.15 m` |
| 脚下 | 蓬松团状筋斗云，宽约 `1.3 m`，金边 | 厚重暗紫雷云，宽约 `1.8 m`，更扁更宽 | 青玉流沙旋涡，扁平螺旋，直径约 `1.6 m` | 冰晶祥云，边缘碎晶，宽约 `1.4 m` |
| 主色块（剪影之外的第二确认） | 金甲 + 红披风 | 乌金 + 朱砂 + 紫电 | 深黛 + 鎏金肩 + 青珠 | 月白 + 冰蓝缎带 |

硬性比例：
- 八戒剪影肩宽 / 悟空剪影肩宽 = `1.45 ± 0.05`。
- 悟空双翎顶端高出冠顶 ≥ `1.1 m`，且两翎之间有可见空隙。
- 白龙马缎带末端落后于身体 ≥ `1.6 m`。
- 沙僧念珠环的外径在背面投影中 ≥ 肩宽的 `0.7`。
- 四人脚下云的外轮廓不得共用同一个椭球：筋斗云是团簇，雷云是宽厚翻滚，流沙是扁螺旋，冰晶云是碎边。

剪影测试做法：
1. 同一战斗相机、同一时刻，分别只显示一名主角，背景换成纯白，角色材质换成纯黑 `MeshBasicMaterial`，关闭 Bloom。
2. 输出四张背面剪影。
3. 打乱顺序，评审在每张图上 1 秒内说出角色。四人都正确才通过。
4. 若失败，先加大上表「头顶以上剪影」和「背后大件」，不要先加颜色。

---

## 二、四主角逐一返修对照规格表

坐标约定：部件位置若无说明，写在其挂接节点的局部坐标。尺寸为世界米。三角面为该角色战斗常态（含武器、脚下云、使魔网格，不含弹幕与大招）。

合并规则：同一材质、同一父节点下、不需要独立摆动的静态子网格，用 `BufferGeometryUtils.mergeGeometries` 合并。会动的链节、眼眸、武器、云、使魔保持独立。合并后单角色 draw call `≤ 12`。

```js
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
```

### 2.1 孙悟空

对照：`hero-wukong.png`、`ready/portrait-wukong.png`。

**比例**
- 身高 `1.80 m`：脚底到紫金冠顶，不含雉鸡翎。
- 头身比约 `6.5`。
- 含肩甲肩宽 `0.58 m`。
- 体型修长矫健，胸厚小于八戒，四肢有肌肉分段，不要一根圆柱手臂。

**核心几何体清单**

| 部件 | 推荐几何体与最低分段 | 挂接节点 | 尺寸要点 |
|---|---|---|---|
| 颅骨 | `SphereGeometry(0.145, 24, 20)` + 病灶 1 变形 | `HeadGroup` | 金褐毛 |
| 吻部、耳、眉 | 见病灶 1 | `HeadGroup` | 吻部肤色与毛发分开 |
| 火眼金睛 | 2 × `SphereGeometry(0.016, 12, 10)` | `FaceFxAnchor` | `#FFE066`，intensity `1.8` |
| 紫金冠 | `LatheGeometry(pts, 24)` + ≥ 6 枚挤出云头 | `CrownMount` | 鎏金 + 紫金带 `#6B3A8C` |
| 双雉鸡翎 | 每根 6 节；每节一片弯曲羽片，羽片 `PlaneGeometry(0.10, 0.40, 2, 6)` 双面，沿长度收窄，边缘做锯齿 | `FeatherRootL` / `FeatherRootR` | 各 `2.2 m`。颜色：根部紫 `#7A3E9A`，中段洋红紫，梢 `#E0B04A`。对照概念图的紫羽金边 |
| 颈甲 / 兽面吞肩 | 左右肩 `SphereGeometry(0.13, 16, 12)` 压成甲壳 + 兽面 `ExtrudeGeometry` | `TorsoMesh` | 兽面鎏金，对照概念图肩上兽首 |
| 胸甲锁子 | `CylinderGeometry(0.20, 0.17, 0.38, 18, 2)` 压扁前后 | `TorsoMesh` | 鳞纹法线 |
| 玄黑内衬袖裤 | 臂 `CapsuleGeometry(0.055, 0.28, 6, 10)`，腿 `CapsuleGeometry(0.065, 0.36, 6, 10)` | 臂挂 `LeftArmGroup` / `RightArmGroup`；腿挂 `SpinePivot` | `#1B181C` |
| 胫甲 / 靴 | `CylinderGeometry(0.07, 0.06, 0.28, 12, 1)` + 金边 | 腿 | 鎏金，概念图小腿有甲 |
| 裙甲 | 6 片 `ExtrudeGeometry` | `SpinePivot` | 金甲片，暗红内衬从片缝露出 |
| 火红披风 | `PlaneGeometry(1.15, 1.45, 8, 16)` 双面，破边 | `CapeRoot` | `#B82318`，边缘可略透，opacity `0.92` |
| 金箍棒 | 三段，见病灶 3 | `WeaponMount` → `RightHandMount` | 静止 `1.6 m` |
| 筋斗云 | 7–9 个 `SphereGeometry(0.28–0.42, 14, 10)` 团簇，或 3 层噪声卡片；外缘金边 | `JindouCloud` / `CloudMount` | 乳白 `#F3E6C8`，金边 `#FFD166` |
| 毫毛分身 ×2 | 缩小的猴形剪影，高约 `0.42 m`，外加金色气旋环 `TorusGeometry(0.28, 0.018, 8, 24)` | 逻辑锚点 `FamiliarL` / `FamiliarR`，网格挂场景 | 延迟 `0.15 s` |
| 元神核心 | `SphereGeometry(0.06, 12, 10)` 可见亮点，半径 `0.06 m`，**不透明度 ≤ 0.5**（VFX §1.6，避免与弹幕混淆）；判定球仍为 `0.38 m`，判定球不要做成不透明实体 | `HeroRoot` | 背面从腰侧或甲缝可读 |

手臂不要只有上臂：上臂、前臂、手掌分开。手掌 `BoxGeometry` 禁止；用 `SphereGeometry(0.045, 10, 8)` 压扁，再加拇指。握棒的手指至少做出包裹感。

**PBR**

| 部位 | Hex | metalness | roughness | clearcoat | emissive | emissiveIntensity | 纹理 |
|---|---|---|---|---|---|---|---|
| 锁子黄金甲 | `#D9A13B` | `0.88` | `0.24` | `0.25` | `#000000` | `0` | 锁子甲鳞纹 |
| 冠与箍 | `#E0B04A` | `0.92` | `0.22` | `0.30` | `#000000` | `0` | 轻锤纹 |
| 紫金冠带 | `#6B3A8C` | `0.45` | `0.38` | `0.20` | `#000000` | `0` | 无 |
| 火红披风 | `#B82318` | `0.00` | `0.68` | `0` | `#3A0A08` | `0.15` | 织锦；边缘透光 |
| 玄黑内衬 | `#1B181C` | `0.05` | `0.70` | `0` | `#000000` | `0` | 织锦 |
| 面部毛 | `#C4A06A` | `0.00` | `0.74` | `0` | `#000000` | `0` | 短毛噪声 |
| 吻部皮肤 | `#E2B48A` | `0.00` | `0.55` | `0.04` | `#000000` | `0` | 无 |
| 火眼金睛 | `#FFE066` | `0.10` | `0.25` | `0.40` | `#FFE066` | `1.8` | 无 |
| 雉鸡翎 | `#7A3E9A` → `#E0B04A` | `0.05` | `0.55` | `0.10` | `#000000` | `0` | 羽枝细纹 |
| 筋斗云体 | `#F3E6C8` | `0` | `1` | `0` | `#FFD166` | `0.35` | 噪声透明 |
| 筋斗云金边 | `#FFD166` | `0` | `1` | `0` | `#FFD166` | `1.0` | 边缘 |

**必须达标的 5 个标志性细节**
1. 火眼金睛 `#FFE066`，emissiveIntensity `1.8`，选人近景有明确 Bloom，但不淹没眉骨。
2. 双雉鸡翎各 `2.2 m`、各 6 节，紫羽金梢，高速（速度 > `30 m/s`）沿速度反方向拉直。
3. 紫金冠完整，有冠沿浮雕，不是光环。
4. 火红破边披风，背面展开宽度 ≥ `1.05 m`，有次级摆动。
5. 筋斗云为团簇体积感，金边自发光，上下起伏振幅 `0.12 m`、周期 `1.6 s`；左右各一毫毛分身带金红气旋。

**预算**
- 三角面目标 `4,800–6,200`，上限 `6,500`。
- draw call `≤ 12`：合并后建议为 金甲、内衬、皮肤毛发、披风、翎、武器、眼睛发光、筋斗云、分身（两分身共用材质可合并或实例化）、核心亮点。翎的 6 节若每节一个 mesh，必须合并为每侧 1 个可变形网格，或用骨骼蒙皮，禁止 12 个独立 draw call。

---

### 2.2 猪八戒

对照：`hero-bajie.png`、`ready/portrait-bajie.png`。返修头像要求冠饰完整，头顶不被截断。

**比例**
- 身高 `1.92 m`：脚底到鬃顶，不含钯头。比悟空更高更厚。
- 含肩甲肩宽 `0.58 × 1.45 = 0.84 m`。
- 头身比约 `5.8`（允许 5.6–6.0；第 1 节头身比 6.2–7.0 的例外），头大、肩宽、腹厚。`BellyPivot` 呼吸幅度大于胸。

**核心几何体清单**

| 部件 | 推荐几何体与最低分段 | 挂接节点 | 尺寸要点 |
|---|---|---|---|
| 猪头颅骨 | `SphereGeometry(0.20, 24, 20)` + 变形 | `HeadGroup` | 深色鬃 |
| 吻、鼻盘、獠牙、垂耳、鬃脊 | 见病灶 1 | `HeadGroup` | 鼻盘粉褐 |
| 完整头冠 | 小冠座 `LatheGeometry(pts, 20)` + 顶珠 + 两侧小翅，总高 `0.16 m` | `HeadGroup` | 鎏金 `#C89B3C`，点缀紫 `#A855F7`。必须完整露出，不得被裁切或埋进鬃毛 |
| 大肩甲 | 左右各一，`SphereGeometry(0.26, 18, 12)` 缩放 `(1.15, 0.72, 1.05)`，外加云纹挤出 | `TorsoMesh` | 乌金底 + 鎏金云纹浮雕 |
| 胸腹甲 | `SphereGeometry(0.32, 20, 16)` 缩放 `(1.15, 1.05, 0.85)` | `BellyPivot` | 腹甲外鼓 |
| 朱砂战袍 | 袖与下摆，下摆 `PlaneGeometry(0.95, 0.85, 8, 12)` | `SecondaryPhysicsRoot` | `#9E2A2B`，背后有飘动袍角 |
| 铜铃腰带 | 腰带环 `TorusGeometry(0.28, 0.035, 8, 24)`；左右各 3 枚铜铃，每枚 `SphereGeometry(0.075, 14, 12)`，底部开口 | `BeltRoot` | 铜 `#B08D57`，每枚 2 节摆，摆角 ≤ ±35° |
| 护臂与拳 | 前臂甲 `CylinderGeometry(0.09, 0.08, 0.26, 12)`；拳 `SphereGeometry(0.08, 12, 10)` | 手臂 | 厚重 |
| 九齿钉钯 | 见病灶 3，9 根独立弯齿 | `WeaponMount` | 全长 `2.15 m`，斜挂背后 |
| 暗紫雷云 | 8–10 团，比筋斗云更宽更暗，夹紫色电弧 | `ThunderCloud` / `CloudMount` | 宽约 `1.8 m` |
| 天河水雷 ×2 | 玄铁莲花灯：莲座 `LatheGeometry(pts, 16)` + 6–8 瓣 `ExtrudeGeometry`，中心紫焰 | `FamiliarL` / `FamiliarR` | 灯高约 `0.38 m` |

**PBR**

| 部位 | Hex | metalness | roughness | clearcoat | emissive | emissiveIntensity | 纹理 |
|---|---|---|---|---|---|---|---|
| 乌金重甲 | `#2C3038` | `0.82` | `0.35` | `0.12` | `#000000` | `0` | 乌金锤纹 |
| 甲上鎏金云纹 | `#C89B3C` | `0.88` | `0.28` | `0.20` | `#000000` | `0` | 浮雕法线 |
| 朱砂战袍 | `#9E2A2B` | `0.00` | `0.72` | `0` | `#000000` | `0` | 织锦 |
| 鬃毛 | `#1C1614` | `0.00` | `0.78` | `0` | `#000000` | `0` | 毛发噪声 |
| 鼻盘 | `#C47A72` | `0.00` | `0.48` | `0.08` | `#000000` | `0` | 无 |
| 铜铃 | `#B08D57` | `0.85` | `0.32` | `0.15` | `#000000` | `0` | 锤纹 |
| 钯首鎏金 | `#C89B3C` | `0.90` | `0.26` | `0.20` | `#000000` | `0` | 熔纹 |
| 钯齿熔纹 | `#FF6A1A` | — | — | — | `#FF6A1A` | `0.7` | 裂纹 |
| 紫电 | `#A855F7` | `0` | `1` | `0` | `#A855F7` | `1.6` | 电弧 |
| 雷云 | `#2A2238` | `0` | `1` | `0` | `#A855F7` | `0.45` | 噪声 |

**必须达标的 5 个标志性细节**
1. 肩宽为悟空的 `1.45` 倍，重甲剪影明显更宽。
2. 铜铃腰带：左右各 3 枚，共 6 枚，会摆，横移时向反方向甩。
3. 完整头冠，对照返修后的 `ready/portrait-bajie.png`，冠顶完整。
4. 九齿钉钯：9 根独立弯曲钯齿，鎏金钯首，齿上熔岩暗纹。
5. 脚下暗紫雷云，紫电 `#A855F7`；左右玄铁莲花灯使魔。

**预算**
- 三角面目标 `5,200–6,500`，上限 `6,500`。9 齿是主要面数来源：每齿约 `12 × 8 × 2 = 192` 三角，9 齿约 `1,730`，可把每齿降到 `TubeGeometry(curve, 10, r, 6)`，约 `120` 三角/齿，仍须保持弯曲。
- draw call `≤ 12`。6 枚铜铃合并为 1 个网格，摆动用顶点或每枚一个骨骼，不要 6 个 draw call。

---

### 2.3 沙和尚

对照：`hero-shaseng.png`、`ready/portrait-shaseng.png`。返修头像要求长须完整，不被正方形底边裁掉。3D 长须同样必须完整。

**比例**
- 身高 `1.90 m`：脚底到发髻顶。
- 含护肩肩宽 `0.68 m`（约为悟空的 `1.18`）。
- 头身比约 `6.8`，高大冷峻，袍摆长。

**核心几何体清单**

| 部件 | 推荐几何体与最低分段 | 挂接节点 | 尺寸要点 |
|---|---|---|---|
| 颅骨 | `SphereGeometry(0.125, 24, 20)` + 变形 | `HeadGroup` | 人面 |
| 发髻 | `LatheGeometry(pts, 20)`，高 `0.14 m` | `HeadGroup` | 黑发 `#1A1614` |
| 发冠金饰 | `LatheGeometry` 小冠 + 正面一块金饰 | `HeadGroup` | `#C5A059`，对照头像额前金饰 |
| 长须 | 下颌 `3` 缕主须 + 两侧鬓，主须用 `TubeGeometry(curve, 16, 0.018, 6)`，末端收尖 | `HeadGroup` | 从下颌到胸前，长度 `0.38–0.46 m`，完整不断 |
| 眉、鼻、眼 | 见病灶 1 | `HeadGroup` / `FaceFxAnchor` | 冷峻，眼不发光 |
| 鎏金护肩 | 左右 `SphereGeometry(0.16, 16, 12)` 压扁 + 兽面挤出 | `TorsoMesh` | `#C5A059` |
| 深黛僧衣 | 躯干 `CylinderGeometry(0.22, 0.26, 0.55, 18, 2)`；宽袖 | `TorsoMesh` | `#1E3A4C` |
| 交领巾 | 颈前一片 `#163A52` 围巾，对照头像 | `HeadGroup` 下或 `TorsoMesh` | 不要做成高领盒子 |
| 道袍下摆 | `PlaneGeometry(0.72, 0.95, 8, 12)` 双面 | `RobeHemRoot` | 4 节 |
| 9 颗骷髅念珠 | 每颗 `SphereGeometry(0.055, 16, 12)`；骷髅浮雕用正面挤出的小颅骨，或法线贴图做出眼窝与齿列，选人近景必须能看出骷髅 | `BeadOrbit` / `Bead_0…Bead_8` | 骨白 `#E2E8F0`，幽青符文 `#38BDF8` |
| 念珠连线 | 珠与珠之间细光线，可选 | `BeadOrbit` | 对照概念图的青色连线，亮度低于珠本身 |
| 双头降妖宝杖 | 见病灶 3 | `WeaponMount` | 全长 `2.40 m`，背负横置 |
| 青玉流沙气旋 | 扁平螺旋：3 条 `TubeGeometry` 螺旋，或圆盘 + 噪声 | `SandVortex` / `CloudMount` | 直径约 `1.6 m` |
| 3 主珠使魔 | 比颈珠略大的发光珠，三角阵 | `FamiliarL` / `FamiliarR` / `FamiliarC` | `FamiliarC` `(0, 0.2, -1.6)` |

念珠公转锁定：常态绕颈前倾斜圆环，倾角 `18°`，半径 `0.42 m`，角速度 `70°/s`，单珠自转 `40°/s`。蓄力收到身前竖直圆环，半径 `0.55 m`，`0.45 s` 内完成，角速度 `110°/s`。

**PBR**

| 部位 | Hex | metalness | roughness | clearcoat | emissive | emissiveIntensity | 纹理 |
|---|---|---|---|---|---|---|---|
| 深黛僧衣 | `#1E3A4C` | `0.02` | `0.75` | `0` | `#000000` | `0` | 织锦 |
| 鎏金护肩 | `#C5A059` | `0.88` | `0.28` | `0.18` | `#000000` | `0` | 浮雕 |
| 皮肤 | `#C9956E` | `0.00` | `0.56` | `0.04` | `#000000` | `0` | 无 |
| 须发 | `#1A1614` | `0.00` | `0.70` | `0` | `#000000` | `0` | 发丝细纹 |
| 念珠骨白 | `#E2E8F0` | `0.08` | `0.42` | `0.25` | `#38BDF8` | `0.35` | 骷髅浮雕 |
| 念珠幽青符文 | `#38BDF8` | `0` | `0.4` | `0` | `#38BDF8` | `1.4` | 符文 |
| 流沙 | `#2DD4BF` | `0` | `1` | `0` | `#2DD4BF` | `1.5` | 螺旋噪声 |
| 宝杖杆 | `#2A2420` | `0.35` | `0.48` | `0` | `#000000` | `0` | 木纹 |
| 宝杖金饰 | `#C5A059` | `0.90` | `0.26` | `0.20` | `#000000` | `0` | 轻锤纹 |
| 红缨 | `#9E2A2B` | `0.00` | `0.75` | `0` | `#000000` | `0` | 织锦 |

**必须达标的 5 个标志性细节**
1. 9 颗绕身念珠，每颗能看出骷髅浮雕，并有幽青符文 `#38BDF8`。
2. 完整长须，从下颌落到胸前，末端不被截断。
3. 双头降妖宝杖：一端月牙铲、一端圆铲、中段红缨，背负横置。
4. 鎏金护肩 + 深黛僧衣，冷色剪影。
5. 脚下青玉流沙旋涡 `#2DD4BF`，扁平螺旋，不是一团圆云。

**预算**
- 三角面目标 `4,600–6,200`，上限 `6,500`。9 珠若每颗 `16 × 12 × 2 = 384` 三角，合计约 `3,456`，会挤爆预算。念珠改用 `SphereGeometry(0.055, 12, 10)`（约 `240` 三角/颗，9 颗约 `2,160`），骷髅细节交给法线/浮雕贴图；或 9 颗共用一个 `InstancedMesh`，draw call 计 1。
- draw call `≤ 12`。

---

### 2.4 白龙马

对照：`hero-bailongma.png`、`ready/portrait-bailongma.png`。

**比例**
- 身高 `1.82 m`：脚底到发顶，不含龙角。龙角再向上 `0.28–0.36 m`。
- 含肩甲肩宽 `0.53 m`（约为悟空的 `0.92`）。
- 头身比约 `7.0`，修长剑仙。常驻侧身 `SpinePivot.rotation.y = +12°`。

**核心几何体清单**

| 部件 | 推荐几何体与最低分段 | 挂接节点 | 尺寸要点 |
|---|---|---|---|
| 颅骨 | `SphereGeometry(0.118, 24, 20)` + 尖颌变形 | `HeadGroup` | 白皙皮肤 `#F0E2D6` |
| 银白长发 | 发壳 `SphereGeometry(0.128, 20, 16)` 只保留后半球与两侧；另加 6–8 缕 `TubeGeometry` 长发，垂到肩胛 | `HeadGroup` | `#E8EEF2`，不要一块白头盔 |
| 弯曲晶莹龙角 | 左右各一主枝，`TubeGeometry(curve, 16, 0.018, 8)`，主枝再分 2 叉；曲线向后上方弯曲 | `HeadGroup` | 冰晶 `#BAE6FD`，半透明，emissiveIntensity `1.7` |
| 眉眼唇 | 见病灶 1 | `FaceFxAnchor` | 清俊 |
| 鳞片肩甲 | 左右叠鳞肩，3 层鳞片 | `TorsoMesh` | 月白 |
| 月白龙鳞轻甲 | 胸甲 `CylinderGeometry(0.17, 0.15, 0.40, 18, 2)` | `TorsoMesh` | 珠光龙鳞 |
| 内袍与裙摆 | 下摆 `PlaneGeometry(0.62, 0.90, 8, 12)` | `SpinePivot` | 月白，比沙僧袍更窄 |
| 双层冰蓝缎带 ×2 | 每条带宽根部 `0.16 m`，长 `2.6 m`，双层 | `RibbonRootL` / `RibbonRootR` | 各 8 节 |
| 龙角剑 | 见病灶 3 | `WeaponMount` | 全长 `1.05 m`，右手侧 |
| 迷你玉龙 ×2 | 每条龙身 8–10 节，节为 `SphereGeometry(0.07, 10, 8)` 沿曲线缩小，加小角与须 | `DragonOrbit` | 半透明，轨道半径 `1.15 m`，倾角 `24°`，角速度 `95°/s`，相位差 `180°` |
| 冰晶祥云 | 云团 + 6–10 片 `OctahedronGeometry(0.08, 0)` 冰晶 | `IceCloud` / `CloudMount` | 白蓝 |

缎带颜色：冰湖青 `#38BDF8` → `#0284C7` 渐变透明。双层指同一条缎带有外层与内芯，不是把两条缎带说成双层。左右仍是两条。

**PBR**

| 部位 | Hex | metalness | roughness | clearcoat | emissive | emissiveIntensity | 纹理 |
|---|---|---|---|---|---|---|---|
| 月白龙鳞 | `#E8F1F5` | `0.65` | `0.28` | `0.90` | `#000000` | `0` | 珠光龙鳞 |
| 内袍 | `#F4F7F8` | `0.00` | `0.62` | `0.05` | `#000000` | `0` | 织锦 |
| 皮肤 | `#F0E2D6` | `0.00` | `0.52` | `0.06` | `#000000` | `0` | 无 |
| 银发 | `#E8EEF2` | `0.04` | `0.48` | `0.15` | `#000000` | `0` | 发丝 |
| 龙角 | `#BAE6FD` | `0.10` | `0.12` | `0.80` | `#BAE6FD` | `1.7` | 冰裂纹 |
| 缎带 | `#38BDF8` → `#0284C7` | `0.00` | `0.35` | `0.20` | `#BAE6FD` | `0.45` | 丝绸；opacity `0.55–0.75` |
| 龙角剑刃 | `#E8F1F5` | `0.75` | `0.18` | `0.60` | `#BAE6FD` | `0.40` | 剑脊 |
| 玉龙虚影 | `#D6F1FA` | `0` | `0.3` | `0.4` | `#BAE6FD` | `0.8` | 半透明 opacity `0.45` |
| 冰晶祥云 | `#EAF6FB` | `0` | `1` | `0` | `#BAE6FD` | `0.40` | 噪声 |

月白龙鳞 clearcoat 必须是 `0.9`。没有 clearcoat 时鳞甲会像白塑料。clearcoat 同样依赖环境反射，所以病灶 4 的 PMREM 对白龙马是硬前置。

**必须达标的 5 个标志性细节**
1. 月白龙鳞，Clearcoat `0.9`，有珠光高光，不发灰。
2. 弯曲分叉的晶莹龙角，`#BAE6FD`，emissiveIntensity `1.7`。
3. 双肩两条 `2.6 m` 双层冰蓝缎带，有丝绸波浪，左右相位差 `0.5π`。
4. 身周 2 条缠绕盘旋的迷你玉龙虚影。
5. 银白长发 + 右手侧龙角剑，脚下冰晶祥云。

**预算**
- 三角面目标 `4,400–6,200`，上限 `6,500`。
- draw call `≤ 12`。两条玉龙可做成一个 `InstancedMesh` 或合并为一个透明网格。缎带双层若材质相同，左右可各合并外层与内层之外的静态件，但左右摆动相位不同，左右不要合成一块刚体。

---

### 2.5 预算汇总

| 角色 | 三角面 | draw call | 本体粒子上限（不因建模增加） |
|---|---|---|---|
| 孙悟空 | `4,800–6,200`，上限 `6,500` | `≤ 12` | 90 |
| 猪八戒 | `5,200–6,500`，上限 `6,500` | `≤ 12` | 110 |
| 沙和尚 | `4,600–6,200`，上限 `6,500` | `≤ 12` | 80 |
| 白龙马 | `4,400–6,200`，上限 `6,500` | `≤ 12` | 100 |

统计方法：`renderer.info.render.calls` 在只渲染该角色时读取；三角面用 `renderer.info.render.triangles`。选人台若另有法阵，法阵不计入角色 draw call，但要在记录里分开写。满载战斗仍须满足红线 5：1080p 稳定 `≥ 60 FPS`，1% Low `≥ 45 FPS`。次级物理不得每帧分配新对象。PMREM 环境渲染目标 `heroEnvRT` 列入 `dispose()` 清理清单；通关、阵亡、切角重开 3 次后，`renderer.info.memory.textures` 不得增长。

---

## 三、选人展示台与战斗越肩视角双重验收

选人台构图沿用 UI §4.2，不改相机。战斗越肩沿用现有战斗相机。每项只判通过 / 不通过。任一「不通过」即该视角返修未完成。

### 表 A：选人展示台（12 项）

| # | 检查 | 通过标准 | 不通过 |
|---|---|---|---|
| A1 | 面部 | 推近到头部后，四人都有眉骨与眼睛；悟空、八戒有吻部与耳；沙僧有完整长须；白龙马有鼻梁与唇 | 蛋形光头、盒体脸、无五官 |
| A2 | 头冠 / 角 / 翎 | 悟空紫金冠完整且双翎各 `2.2 m`；八戒冠饰完整，对照 `ready/portrait-bajie.png`；沙僧发髻金饰完整；白龙马双龙角分叉弯曲 | 冠缺失、翎短于 `1.6 m`、八戒冠被切、龙角是两根直锥 |
| A3 | 甲片层次 | 每人至少能看出内衬、外甲、肩甲三层，甲片之间有缝与厚度 | 单层色块躯干 |
| A4 | 武器 | 金箍棒三段、静止 `1.6 m`；钉钯 9 根独立弯齿；宝杖月牙铲 + 圆铲 + 中段红缨；龙角剑有多棱剑脊 | 牙签棍、木板斧、两端相同的杖、圆柱剑 |
| A5 | 金属不发灰 | `scene.environment` 已接 PMREM；黄金甲、乌金甲、鎏金肩、月白鳞有成形高光，暗部保持本色 | 金属发黑发灰，或关掉环境图前后无差别 |
| A6 | 微表面 | 甲、布、鳞至少有法线或凹凸；近景能看出鳞纹、锤纹或织纹 | 纯色光滑塑料 |
| A7 | 边缘光 | 轮廓有暗墨线，受光侧有角色对应的暖金或偏色边缘，参数符合 VFX §3.4 | 无轮廓分离，角色陷进背景 |
| A8 | 三点打光与法阵 | 主光、角色专属轮廓光、底部熔岩补光都在；脚下青铜八卦法阵半径 `1.6 m`，卦纹缓慢旋转 | 单盏平光；无法阵；法阵是纯色圆盘 |
| A9 | 360° 旋转 | 拖动旋转一整圈，无穿模、无破面、无悬空断节；披风与缎带双面可见；背面能看到该角色的背后大件 | 转到背面披风消失、武器脱离手或背、链节断开 |
| A10 | 脚下云 | 四人云形不同：筋斗云团簇金边、暗紫雷云、青玉流沙螺旋、冰晶祥云 | 四人共用一个圆球或圆盘 |
| A11 | 使魔或标志附件 | 悟空双分身气旋、八戒双莲花灯、沙僧 9 珠加可辨的 3 主珠、白龙马双玉龙，在展示台上处于待机动态 | 附件缺失或静止贴在身上 |
| A12 | 构图不挡造型 | 左侧 `38%` 面板不遮挡头冠、武器或全身轮廓；角色位于右侧展示区 | 面板切掉冠、翎、钯或缎带 |

### 表 B：战斗越肩视角（10 项）

| # | 检查 | 通过标准 | 不通过 |
|---|---|---|---|
| B1 | 背面剪影 | 按病灶 5 的黑剪影测试，1 秒内四人都能区分 | 去色后有两人混淆 |
| B2 | 肩宽 | 八戒 / 悟空肩宽比 `1.45 ± 0.05` | 四人肩宽接近 |
| B3 | 次级动态 | 压坡时双翎、披风、铜铃、念珠、缎带有滞后摆动；悟空速度 > `30 m/s` 时双翎拉直；白龙马缎带有丝绸波浪 | 附件僵硬，像静态摆件 |
| B4 | 压坡 | 满横移 Roll 不超过 ±32°，满升降 Pitch 不超过 ±22°；悟空比八戒更快压到位 | 无压坡，或身体不倾而只有平移 |
| B5 | 不挡准星 | 武器、披风、缎带、使魔不覆盖屏幕中央准星的持续遮挡。中央以主角核心为参照的准星区域保持可读 | 横持武器或缎带长期盖住准星 |
| B6 | 自机核心 | 胸口元神核心可见，视觉亮点半径 `0.06 m`、不透明度 ≤ 0.5，小于判定半径 `0.38 m`；披风不得把核心完全盖死 | 找不到自机位置，或把整个人做成判定大小的光球 |
| B7 | 熔岩背景分离 | 在熔岩云海中，inkRim 暗墨轮廓稳定可见，角色不融进橙红背景 | 轮廓消失，只剩一团与背景同色的色块 |
| B8 | 脚下云跟随 | 云跟随位置，桶滚时云不跟着滚整圈，倾斜 ≤ ±8° | 云随桶滚翻转，或云与脚分离超过 `0.3 m` |
| B9 | 比例与原点 | 胸口位于 `HeroRoot`；Hitbox 仍为 `0.38 m`；模型没有为了入画被整体缩到明显小于 `1.8 m` 身高的可读尺度 | 原点在脚底导致核心错位；角色小到看不清是谁 |
| B10 | 性能 | 该角色 draw call `≤ 12`，三角面 `≤ 6,500`；满载仍 `≥ 60 FPS` | 超预算，或为了细节关掉对象池造成卡顿 |

### 施工顺序建议（不代表验收分级）

以下只是建议的动手顺序，**不是验收分级**。面部与头冠、武器分节、叠穿层次、脚下云与使魔、draw call 合并、三角面与 60 FPS 核对**全部属于首版必交项**，任何一项未完成都不得提审；不存在「可延后」的项目。面部缺失按 `qa-reports/m1-manual-review-sheet.md` 失败模式 1 直接 P0 打回。

**第 1 步 — 材质与背面大形**
1. **接上 PMREM 程序化环境图**，金属 `envMapIntensity` 提到 `0.9–1.2`，并给四主角挂上 inkRim（注入 `#include <opaque_fragment>` 之前）。这一步单独就能去掉发灰塑料感。
2. **补程序化凹凸 / 法线**：锁子甲鳞纹、乌金锤纹、织锦布纹、珠光龙鳞，256×256，启动时生成一次。
3. **补背面轮廓大件**：悟空双翎各 `2.2 m` + 火红破披风；八戒 `1.45×` 宽肩 + 背后斜挂九齿钉钯 + 铜铃；沙僧 9 颗骷髅念珠 + 背后横置双头宝杖；白龙马两条 `2.6 m` 双层冰蓝缎带 + 龙角。没有这些，越肩视角四人仍然分不开。

**第 2 步 — 面部、头冠与武器分节（首版必交）**
- 颅骨变形、吻部、眉眼、完整冠饰、沙僧完整长须、八戒完整头冠。选人正面近景必须能看清五官或眼部自发光。
- 四把武器按病灶 3 的分节重做。
- 叠穿肩甲、裙甲、内衬。

**第 3 步 — 近景细节、附件与预算收口（首版必交）**
- 冠沿浮雕、兽面吞肩、骷髅浮雕、熔岩齿纹、红缨、剑格龙首。
- 脚下四种云的形态差异、使魔造型、缎带双层、筋斗云金边。
- 合并 draw call（单角色 `≤ 12`），核对三角面（§2.5 各角色区间）与 1080p `≥ 60 FPS`、1% Low `≥ 45 FPS`。

第 1 步未完成时，不要把时间花在第 3 步的浮雕上；但这不改变三步全部必须在首版交付。

---

## 四、交付时一并提交的核对记录

研发返修后提交 8 张图，供按本文和 `visual-review-rubric.md` 复审：

1. 选人台：悟空、八戒、沙僧、白龙马各一张正面四分之三侧，含法阵。
2. 选人台：四人各一张背面，证明 360° 无破面。若篇幅紧，至少交悟空背面与白龙马背面。
3. 战斗越肩：四人各一张常态飞行背面。
4. 四张去色背面剪影。
5. 一张记录：每角色三角面、draw call、是否已设置 `scene.environment`、满载 FPS。

缺剪影或缺环境图记录，视为尚未完成病灶 4 与病灶 5 的自证。
