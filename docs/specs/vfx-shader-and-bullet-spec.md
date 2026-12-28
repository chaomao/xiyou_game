# 《西游之刃·火焰山标杆关》3D 特效、弹幕可读性与 GLSL 着色器参数表 v1.0

> 依据：《西游之刃·火焰山标杆关美术与玩法圣经》v1.0（下称「圣经」）。本文所有敌名、主角招式、配色、弹幕规则与红线编号均与圣经一致。
> 技术基线：Three.js（r160+）· WebGL2 · GLSL ES 3.00（`ShaderMaterial` / `RawShaderMaterial` 中写 `#version 300 es`，或使用 Three 内置 `glslVersion: THREE.GLSL3`）· 线性工作流（`renderer.outputColorSpace = THREE.SRGBColorSpace`）。
> 配套视觉锚点：`/workspace/xiyou-art/enemies-flaming-mountain.png`（4 种妖兵群像）、`/workspace/xiyou-art/vfx-bomb-showcase.png`（越肩视角大招 + 暗墨描边弹幕标杆）。
> 帧率约定：全文「F」= 60 FPS 下的渲染帧，1 F ≈ 16.67 ms。所有时序以**逻辑帧**计，低帧时按 `dt` 折算，不允许按渲染帧漂移。

---

## 0. 总原则（先读）

1. **可读性优先级高于华丽度**：任何一帧，敌弹的视觉权重必须高于己方弹、己方拖尾、大招光效与背景熔岩。实现手段是「分层 + 亮度上限 + 暗墨描边」，不是把敌弹做得更大更亮。
2. **所有特效走对象池 + 实例化**：禁止在战斗循环中 `new` 几何体、材质、纹理或粒子数组（红线 5）。
3. **所有时间参数以秒或逻辑帧写入配置表**（`vfx.config.ts`），不写死在着色器里，方便第二轮精修调参。

---

## 1. 敌我弹幕色彩与暗墨描边分层语法

### 1.1 为什么敌弹会「融进」熔岩背景

- 火焰山主色是炽金橙 `#FF8C2B`、熔岩裂缝 `#FF4500`/`#FFB703`，HDR 亮度 > 2.5，经 Bloom（阈值 0.85）后大面积接近高亮暖色。
- 圣经中火鸦「慢速橙红火球」、牛头兵「赤金弹」、灯笼鬼「火针」若直接用橙/红/金色表现，色相与背景只差 0–25°，且亮度接近，玩家在 0.1 s 内无法分离（违反红线 3）。
- 结论：**敌弹一律不使用橙色系作为识别色**；识别靠「白核 + 非橙色高饱和外晕 + 近黑墨环」三重对比，其中墨环保证在任何亮度背景（包括 Bloom 溢出的白热区）上都有一条暗边。

### 1.2 三层结构（单个 billboard 四边形内一次完成，或拆成两次绘制）

以 billboard 局部半径 `r` 表示，`r = 0` 为弹心，`r = 1` 为四边形内切圆边缘（四边形半边长对应 `r = 1.0`，角落 `r ≈ 1.41` 必须完全透明）。

| 层 | 半径区间 | 颜色 | 亮度 / 不透明度 | 作用 |
|---|---|---|---|---|
| L1 内核 | `r < 0.30` | 纯白偏暖 `#FFFDF5` | emissive ≥ 2.2（HDR，触发 Bloom 形成小亮点） | 锁定「这是一颗弹」的亮点，任何背景下都最亮 |
| L2 色晕 | `0.30 ≤ r < 0.68` | 按弹种分类色（见 1.3） | emissive 1.2–1.6，向外渐隐 | 区分弹种与威胁等级 |
| L3 暗墨环 | `0.68 ≤ r < 0.88`，`0.88 → 1.00` 羽化到 0 | `rgba(10, 6, 14, 0.92)` = `#0A060E` | 不透明覆盖，**不参与加法混合** | 在亮背景上切出暗轮廓，保证 100% 分离 |

半径比例允许 ±0.03 微调，但必须满足：内核直径 : 色晕外径 : 墨环外径 ≈ 1 : 2.3 : 2.9，且墨环宽度 ≥ 弹体视觉直径的 8%。

### 1.3 弹种配色表

| 弹种 | 来源（圣经） | L2 色晕 | L2 emissive | 附加识别 |
|---|---|---|---|---|
| 敌方标准弹 | 火鸦火球、牛头兵 3 向扇形、Boss P1 弧形弹 | 绯红洋红 `#FF1E56` | 1.45 | 无 |
| 敌方瞄准 / 狙击弹 | 灯笼鬼 3 连火针、火炉精预警后激光弹头 | 电光青 `#00F0FF` | 1.50 | 弹体沿速度方向拉长 1.6 倍（针形），仍保留墨环 |
| 敌方重弹 / 螺旋弹 | 火炉精 8 向螺旋、Boss P2 莲花螺旋 | 霓虹紫 `#C026D3` | 1.40 | 半径为标准弹 1.35 倍，色晕内加 1 条缓慢旋转的暗纹 |
| Boss 不可格挡 / 不可削弹 | Boss 冲锋、熔岩柱、P3 吐息核心 | `#FF003C` | 1.60 | 墨环外再加一圈脉冲环（半径 1.00–1.15，频率 4 Hz），并配 ≥ 0.7 s 预警（红线 9） |
| 己方·悟空 | 金箍连射、毫毛金针 | 赤金 `#FFD166` | 1.10 | 整体不透明度 0.65–0.75，外晕半径比敌弹小 25%，**无墨环** |
| 己方·八戒 | 钯风火雷弹 | 暖金 `#FFD166` 偏 `#F59E0B`，但饱和度压到 ≤ 0.75 | 1.05 | 同上；溅射圈用低透明度（≤ 0.35）紫 `#A855F7` |
| 己方·沙僧 | 流沙贯通弹、念珠激光 | 青玉 `#2DD4BF` | 1.10 | 同上 |
| 己方·白龙马 | 玉龙剑雨、冰晶弹 | 冰蓝 `#38BDF8` | 1.10 | 同上 |

规则：
- **己方弹永远没有 L3 墨环**，这是玩家区分敌我的第二信号（第一信号是色相）。
- 己方弹 L1 内核亮度 ≤ 1.6，低于敌弹的 2.2，避免己方火力盖住敌弹。
- 己方弹与敌弹重叠时，敌弹后绘制（见 1.5），敌弹覆盖己方弹。
- 预警线（火炉精激光红线、Boss 红光走廊）不属于弹幕：用 `#FF2A2A`、不透明度 0.55 的细线，宽度 ≤ 0.25 m，发射前 0.15 s 闪烁 2 次。

### 1.4 可直接粘贴的 GLSL（InstancedMesh + 实例属性）

每个弹幕系统一个 `InstancedMesh`（单位 `PlaneGeometry(1,1)`），实例属性：`iCenter`（vec3，世界坐标）、`iRadius`（float，世界半径，标准敌弹 0.55 m，判定半径另算）、`iColor`（vec3，L2 色）、`iParams`（vec4：x=类型 0 敌/1 己，y=形状拉伸，z=脉冲相位，w=整体透明度）。实例上限 512。

顶点着色器（始终面向相机的 billboard）：

```glsl
// bullet.vert — GLSL3
in vec3 iCenter;
in float iRadius;
in vec3 iColor;
in vec4 iParams;

uniform float uTime;

out vec2 vUv;
out vec3 vColor;
out vec4 vParams;

void main() {
  vUv = uv * 2.0 - 1.0;          // [-1,1]
  vColor = iColor;
  vParams = iParams;

  // 取视图空间中实例中心，再在视图平面上展开四边形
  vec4 viewCenter = modelViewMatrix * vec4(iCenter, 1.0);
  vec2 corner = position.xy * 2.0;  // PlaneGeometry 顶点在 [-0.5,0.5]
  float stretch = max(iParams.y, 1.0);
  // 针形弹：沿屏幕竖直方向拉伸即可；若需沿速度方向，另传 iDir 并旋转 corner
  corner.y *= stretch;
  // 墨环与脉冲环需要额外空间，四边形放大 1.2 倍
  viewCenter.xy += corner * iRadius * 1.2;
  gl_Position = projectionMatrix * viewCenter;
}
```

片元着色器：

```glsl
// bullet.frag — GLSL3
precision highp float;

in vec2 vUv;
in vec3 vColor;
in vec4 vParams;

uniform float uTime;
uniform float uPass;   // 0.0 = 墨环通道（NormalBlending），1.0 = 发光通道（AdditiveBlending）

out vec4 fragColor;

const vec3 CORE = vec3(1.0, 0.992, 0.961);   // #FFFDF5
const vec3 INK  = vec3(0.039, 0.024, 0.055); // #0A060E
const float CORE_E = 2.2;

void main() {
  // 半径归一：四边形放大了 1.2 倍，所以乘回来
  float r = length(vUv) * 1.2;
  if (r > 1.18) discard;

  bool enemy = vParams.x < 0.5;
  float alphaAll = vParams.w;

  // ---------- 通道 A：暗墨环（只给敌弹） ----------
  if (uPass < 0.5) {
    if (!enemy) discard;
    float inkIn  = smoothstep(0.62, 0.68, r);   // 内侧从色晕边缘起
    float inkOut = 1.0 - smoothstep(0.88, 1.00, r);
    float ink = inkIn * inkOut * 0.92;
    // Boss 不可格挡：墨环外脉冲环，同样用暗色描边包住亮脉冲
    fragColor = vec4(INK, ink * alphaAll);
    return;
  }

  // ---------- 通道 B：内核 + 色晕（加法） ----------
  float core = 1.0 - smoothstep(0.22, 0.32, r);
  float rim  = smoothstep(0.26, 0.34, r) * (1.0 - smoothstep(0.56, 0.68, r));

  float coreE = enemy ? CORE_E : 1.6;
  vec3 col = CORE * core * coreE + vColor * rim * (enemy ? 1.45 : 1.10);

  // 重弹/螺旋弹暗纹：vParams.z 的整数部分编码花纹，这里用时间旋转
  if (enemy && vParams.z > 0.5 && vParams.z < 1.5) {
    float ang = atan(vUv.y, vUv.x);
    float stripe = 0.85 + 0.15 * sin(ang * 6.0 + uTime * 3.0);
    col *= mix(1.0, stripe, rim);
  }

  // 不可格挡脉冲环（z >= 1.5）
  if (enemy && vParams.z >= 1.5) {
    float pulse = 1.00 + 0.08 * sin(uTime * 25.13); // 4 Hz
    float ring = smoothstep(pulse - 0.05, pulse, r) * (1.0 - smoothstep(pulse, pulse + 0.06, r));
    col += vec3(1.0, 0.0, 0.235) * ring * 1.8;       // #FF003C
  }

  float cover = max(core, rim);
  float a = enemy ? cover : cover * 0.70;            // 己方 0.65–0.75
  fragColor = vec4(col * a, a) * alphaAll;           // 预乘，配合 CustomBlending
}
```

混合设置（两次绘制共用同一几何与实例缓冲，只换材质的 `uPass`）：

```js
// 通道 A：墨环，普通透明混合，负责"压暗"背景
inkMat.transparent = true;
inkMat.depthWrite = false;
inkMat.depthTest = true;
inkMat.blending = THREE.NormalBlending;
inkMat.uniforms.uPass.value = 0;

// 通道 B：发光，预乘加法（Src = ONE, Dst = ONE），避免二次乘 alpha
glowMat.transparent = true;
glowMat.depthWrite = false;
glowMat.blending = THREE.CustomBlending;
glowMat.blendSrc = THREE.OneFactor;
glowMat.blendDst = THREE.OneFactor;
glowMat.uniforms.uPass.value = 1;
```

若要单次绘制完成，可改为预乘 alpha 输出 `vec4(glow + INK * ink * (1 - glowMask), ink + glowMask * (1 - ink))`, 配合 `blendSrc = OneFactor, blendDst = OneMinusSrcAlphaFactor`。推荐两次绘制方案：逻辑更直观，且墨环可以单独排在发光之前。

**Bloom 注意**：墨环是暗色，不会进 Bloom；但 L1 内核 emissive 2.2 会 Bloom。Bloom 半径 0.42 会把亮点向外晕开，必须保证晕开后仍不盖过墨环——验收时截图放大检查墨环可见宽度 ≥ 2 px（1080p）。

### 1.5 绘制顺序（renderOrder）

透明物体按 `renderOrder` 从小到大绘制，数值越大越靠前（后画、覆盖前者）。

| renderOrder | 内容 | 混合 |
|---|---|---|
| 0 | 不透明场景：山体、古建、妖兵、Boss、主角 | 不透明 |
| 10 | 远/中景体积云卡片（深度软化） | Normal |
| 20 | 己方拖尾、飘带、筋斗云 | Additive / Normal |
| 30 | 己方弹幕发光 | 预乘加法 |
| 40 | 敌方弹幕**墨环** | Normal |
| 41 | 敌方弹幕**发光**（内核 + 色晕 + 脉冲环） | 预乘加法 |
| 50 | 预警线、锁定框 | Normal / Additive |
| 60 | 受击火花、击破消散、擦弹火花 | Additive |
| 70 | 保险大招主体（仍须遵守亮度上限，见 2.4） | 混合 |
| 80 | 前景火星与烟缕 | Additive / Normal |
| 之后 | EffectComposer 后处理 | — |

所有弹幕 `depthWrite = false`。敌弹 `depthTest = true`，但为避免被体积云卡片错误遮挡，云卡片同样 `depthWrite = false` 且排在弹幕之前。

### 1.6 判定与视觉分离（红线 7）

- 敌弹**视觉**半径（含墨环）≈ 0.55 m × 1.0，**判定**半径取视觉内核半径的 0.8 倍，不得大于视觉内核。
- 主角中弹核心 0.38 m，以胸口一颗微弱发光元神点显示（不透明度 ≤ 0.5，避免与弹幕混淆）；擦弹圈 1.8 m 不常显，只在擦弹瞬间闪一圈金色细环（6 F）。

### 1.7 弹幕可读性验收

1. 在熔岩最亮区域（熔岩瀑前）截图，随机抽 20 颗敌弹，每颗墨环在 360° 上至少 300° 可见。
2. 敌弹出现后 0.1 s（6 F）内，测试者能指出弹种颜色类别，正确率 ≥ 95%。
3. 己方满火力 Lv4 + 使魔全开时，敌弹仍全部位于己方弹之上且轮廓完整。
4. 灰度化截图后，敌弹仍能凭「亮核 + 暗环」被辨认。

---

## 2. 四主角：粒子上限、拖尾材质与帧级演出时序（60 FPS 预算）

### 2.1 全局粒子预算

- **全局同时存活粒子 ≤ 1,800**，全部为 GPU 实例化粒子（`InstancedMesh` + 环形缓冲，生命周期在顶点着色器里由 `uTime - iBirth` 计算），CPU 只写入出生事件。
- 分配：

| 池 | 上限 | 说明 |
|---|---|---|
| 主角本体 + 普攻 + 拖尾火花 | 420 | 四主角共用一套池，按当前角色切换参数 |
| 使魔 | 160 | 分身 / 莲花灯 / 念珠 / 水龙 |
| 蓄力与近战 | 260 | 蓄力聚能、斩击弧、命中火花 |
| 敌方受击与击破 | 300 | 见第 4 节 |
| 保险大招 | 420 | 大招期间可临时借用环境池 120 |
| 环境（前景火星、烟缕、熔岩飞溅） | 240 | 大招期间可降到 120 |
| **合计** | **1,800** | 超出时按优先级丢弃：环境 > 己方拖尾 > 受击 > 敌弹相关（敌弹相关永不丢） |

- 每帧粒子出生上限 240，防止单帧写入峰值。

### 2.2 拖尾（Ribbon）通用规格

- 几何：沿历史位置采样的三角带，**12–24 段**（悟空雉鸡翎与披风 20 段，八戒暗紫雷云 14 段，沙僧流沙气旋 16 段，白龙马龙须缎带 24 段 ×2 层）。历史点环形缓冲，每逻辑帧记录一次，低速时按距离阈值（0.15 m）记录。
- 材质：`AdditiveBlending`，`depthWrite = false`，UV 沿长度方向滚动噪声：

```glsl
// ribbon.frag 片段
float n = texture(uNoise, vec2(vUv.x * 2.0 - uTime * uScroll, vUv.y)).r; // uScroll 0.6–1.4
float edge = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
float tail = pow(1.0 - vUv.x, uFade);   // uFade 1.2–2.0，尾端渐隐
float a = edge * tail * smoothstep(0.35, 0.75, n) * uOpacity;
fragColor = vec4(uColor * a * uEmissive, a);
```

- 己方拖尾 `uEmissive ≤ 1.2`、`uOpacity ≤ 0.6`，不得使用敌弹识别色 `#FF1E56` / `#00F0FF` / `#C026D3` 作为主色。

### 2.3 各主角参数

| 项目 | 孙悟空 | 猪八戒 | 沙和尚 | 白龙马 |
|---|---|---|---|---|
| 本体粒子上限 | 90 | 110 | 80 | 100 |
| 普攻弹体 | 赤金气刃，月牙片，长 1.2 m | 重型火雷弹，球径 0.9 m + 紫电弧 | 青金梭形弹，长 1.6 m + 中心细束 | 银蓝飞剑，长 1.4 m |
| 普攻每发拖尾粒子 | 2 | 4（带烟） | 1 | 2 |
| 普攻射速（圣经） | 11 发/s | 6.5 发/s | 9 发/s | 10 发/s |
| 拖尾段数 | 雉鸡翎 20 / 披风 18 | 雷云 14 | 流沙 16 | 缎带 24×2 |
| 拖尾主色 | `#FFD166` → `#B82318` | `#A855F7` → `#2C3038` | `#2DD4BF` → `#1E3A4C` | `#BAE6FD` → `#0284C7` |
| 蓄力聚能色 | `#FFE066` | `#A855F7` + `#C89B3C` | `#38BDF8` + `#2DD4BF` | `#BAE6FD` |
| 大招主视觉 | 12 道金红残影 + 36 根金箍棒 + 金莲冲击波 | 天蓬法相 + 星河怒涛 + 九道紫雷 | 9 珠立体青金八卦阵 + 水墨剑气 | 40 m 水墨银蓝真龙 S 型盘旋 |

### 2.4 帧级时序

#### 2.4.1 普攻（每次开火，单发）

| 帧 | 孙悟空 | 猪八戒 | 沙和尚 | 白龙马 |
|---|---|---|---|---|
| F0 | 棒端闪 1 帧 `#FFFDF5` 枪口星（4 角星，半径 0.4 m） | 钯齿间紫电聚点，半径 0.6 m | 杖端青光点亮 | 剑指出 1 柄飞剑，剑身描金边 |
| F1–F3 | 气刃离体，拖尾 3 段内拉满 | 火雷弹出膛，附带 6 颗烟粒 | 梭形弹离体，细束光线连接杖端 2 F | 飞剑离体，若有锁定目标则 F2 开始微偏转（≤ 6°/F） |
| F4–F12 | 气刃飞行，亮度稳定 emissive 1.1 | 火雷弹自旋 720°/s | 梭形弹高速直线 | 飞剑带 2 粒冰屑/F |
| 命中 | 6 颗金色火花，锥形 35° | 2.5 m 溅射环，12 颗紫金火花 | 穿透：命中点 4 颗青色火花，弹体继续 | 8 颗冰晶碎片 |

#### 2.4.2 近战斩击（CD 0.8 s，命中顿帧 45 ms ≈ 3 F）

| 帧 | 孙悟空·如意横扫 | 猪八戒·倒打一钯 | 沙和尚·月牙旋风 | 白龙马·龙尾剑弧 |
|---|---|---|---|---|
| F0–F2 | 金箍棒开始伸长，预备姿势，棒身金光流动 | 钉钯后举过肩，钯首熔岩纹亮起 | 宝杖横置，周身青光收束 | 瞬身预备，龙影残像出现在起点 |
| F3–F8 | 棒暴涨至 8 m，180° 赤金残影弧，弧宽 1.4 m，弧面用 16 段扇形网格 + 墨边 | 前劈，120° 紫金震荡波推出，波前带暗墨边 | 360° 旋转开始，持续到 F21（0.35 s），环形清弹 | 突进 6 m（残像 3 个），双龙交叉剑气 X 形展开 |
| 命中帧 | **顿帧 45 ms**：全场逻辑暂停 3 F，仅相机微震与命中火花继续；命中点 18 颗火花 | 同左，另加破甲倍率反馈：Boss 部位出现裂纹亮线 | 同左，环形冲击 | 同左，并重置 40% 闪避冷却，闪避图标闪白 6 F |
| 命中后 F1–F10 | 残影弧 10 F 内消散为金色墨点 | 震荡波继续前进 6 m 后消散 | 旋转余波 8 F | 剑气 12 F 化为冰雾 |
| 震屏 | 幅度 0.18 m，衰减 120 ms | 幅度 0.26 m，衰减 160 ms | 幅度 0.16 m，衰减 120 ms | 幅度 0.15 m，衰减 100 ms |

顿帧期间：粒子模拟暂停，但输入继续缓存（输入缓冲 100 ms），保证红线 6 的响应。Boss 破甲顿帧同规格，取 50 ms。

#### 2.4.3 蓄力（按住 ≥ 0.45 s = 27 F 进入 Lv1；≥ 1.1 s = 66 F 进入 Lv2）

| 帧 | 孙悟空·法天象地 | 猪八戒·天蓬裂地斩 | 沙和尚·流沙聚能炮 | 白龙马·西海万剑归宗 |
|---|---|---|---|---|
| F0–F26（蓄力中） | 棒端金色粒子向内吸入，每 F 3 颗，FOV 从当前值向 54° 过渡 | 钯身紫电缠绕，电弧 2 条 | 念珠开始向身前聚拢 | 八卦锁定框开始扫描视野 |
| F27（Lv1 达成） | 一圈金色脉冲环扩散（半径 2 m，8 F），音效提示 | 紫色脉冲环 | 青色脉冲环，念珠护盾张开（可吸收 3 发小弹） | 锁定框锁定最多 8 个目标，每目标一个青蓝八卦框 |
| F28–F65 | 吸入粒子增至每 F 5 颗，棒身出现流动符文 | 钯首由紫转紫金 | 念珠成环，环心聚光 | 锁定框边缘旋转加快 |
| F66（Lv2 达成） | 第二圈脉冲环 + 角色短暂描金边 10 F | 同左，双环 | 同左，环心亮度翻倍 | 同左，锁定框变亮金边 |
| 松手 F0–F3 | Lv1：金箍巨柱（宽 3 m、长 45 m）从棒端伸出，3 F 内到达全长 | Lv1：宽 12 m 月牙紫金罡气波推出 | Lv1：直径 2.4 m 青金水墨激光柱开始，持续 1.2 s（72 F） | Lv1：8 条追踪龙影光束齐射 |
| 松手 F4–F30 | 巨柱保持 18 F 后 12 F 消散为金墨 | 罡气波前进，沿途碾碎小型红弹（被碾弹化为墨点） | 激光柱持续，柱身水墨噪声滚动 | 龙影光束追踪，命中爆冰花 |
| Lv2 差异 | 3 根定海神针从画面上方斜贯锁定区，间隔 6 F 依次落下，强震屏 0.35 m | 双浪连斩：第二道月牙在第一道后 10 F 发出 | 激光柱直径 3.0 m，持续 1.2 s，末端爆青金莲 | 16 条龙影光束，分两波间隔 8 F |

蓄力期间 FOV 微缩至 54°，过渡 12 F；释放后 10 F 回到基础 FOV。

#### 2.4.4 保险大招（2.5 s = 150 F；八戒清弹持续 2.8 s = 168 F，演出按 168 F 收尾）

通用结构：F0–F8 发动（时间减速至 0.25 倍，全屏消弹开始）→ F9–F30 切入 → F31–F120 主体 → F121–F150 收束 → 无敌结束。全屏消弹在 F6 完成：被消敌弹转为金色小光珠飞向主角（每颗 1 个粒子，计入大招池）。

| 帧 | 孙悟空·大闹天宫·万棒齐发 | 猪八戒·三十六变·天河倒灌 | 沙和尚·弱水三千·九珠锁魔阵 | 白龙马·真龙现世·西海覆天 |
|---|---|---|---|---|
| F0–F3 | 画面四周墨色晕染向内收，悟空定身 | 八戒举钯，脚下雷云变紫黑 | 9 颗念珠停止公转，悬停 | 白龙马化光，冰蓝雾起 |
| F4–F8 | 镜头拉远 15%（12 F 过渡），消弹完成 | 法相虚影开始显现 | 八卦阵底纹在脚下展开 | 消弹完成，龙吟 |
| F9–F30 | 12 道金红残影依次出现，每 2 F 一道，环绕战场 | 巨型天蓬法相完全显现（半透明，不透明度 0.55） | 9 珠飞向立体阵位，连线逐条点亮 | 40 m 真龙自画面左侧冲入 |
| F31–F60 | 36 根巨型金箍棒分 3 波（每波 12 根，间隔 10 F）交叉轰击 | 钉钯砸开虚空，星河怒涛倾泻 | 阵内敌机减速 70%，万道水墨剑气开始穿刺 | 真龙沿 S 型路径盘旋第一弯，掀起冰蓝云浪 |
| F61–F100 | 金莲冲击波从中心扩散，半径 0 → 60 m，波前金色 + 外缘墨边 | 九道紫雷依次劈落，间隔 4 F | 剑气密度峰值，八卦阵旋转 | S 型第二弯，雷暴，龙身水墨边缘 |
| F101–F120 | 残影回收，棒影碎为金墨 | 怒涛回卷 | 阵法收缩 | 真龙冲向画面深处 |
| F121–F150 | 镜头回位，无敌结束闪光 4 F | 至 F168：法相消散，雷云复原 | 9 珠归位，恢复公转 | 冰雾散尽，人形重现 |
| 粒子峰值 | 400 | 420 | 360 | 420 |

大招亮度约束：大招主体覆盖屏幕时，**敌弹若仍存在（例如消弹后新生成的弹）必须依旧可见**。做法：大招全屏叠层亮度上限为线性空间 0.8，且大招期间敌弹 renderOrder 仍高于大招；大招发动后 0.5 s 内新发射的敌弹延迟生成或直接被无敌状态忽略，由策划二选一，默认延迟生成。

---

## 3. 火焰山体积云、水墨边缘光与 HDR 后处理

### 3.1 渲染器与后处理参数

```js
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // 1080p 上限，保 60 FPS

const composer = new EffectComposer(renderer, hdrTarget); // hdrTarget: HalfFloatType, samples: 4 (MSAA)
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.52, 0.42, 0.85);
// strength = 0.52, radius = 0.42, threshold = 0.85
composer.addPass(bloom);
composer.addPass(inkGradePass);   // 暗角 + 水墨边 + 径向模糊（见 3.2）
composer.addPass(new OutputPass()); // 若使用 HalfFloat 目标，由 OutputPass 统一做 tone mapping 与色彩空间转换
```

注意：使用 EffectComposer 时，色调映射只应发生一次。若 `RenderPass` 输出到 HalfFloat 目标，保持 `renderer.toneMapping` 生效于 `OutputPass`；不要在中间 pass 重复 ACES，否则画面发灰、墨环对比下降。

| 参数 | 值 | 说明 |
|---|---|---|
| toneMapping | ACESFilmicToneMapping | 圣经指定 |
| toneMappingExposure | 1.08 | 熔岩高光不死白，暗部保留墨色 |
| Bloom threshold | 0.85 | 圣经指定；只有 emissive > 0.85 的熔岩裂缝、内核、金光进入 Bloom |
| Bloom strength | 0.52 | 过高会吞掉墨环 |
| Bloom radius | 0.42 | |
| MSAA | 4x（HDR 目标） | 细墨环抗锯齿 |
| 像素比上限 | 1.5 | 4K 屏下降负载 |

### 3.2 指数高度雾与水墨暗角

高度雾在场景材质中或作为深度重建后处理实现。后处理版本：

```glsl
// 由深度重建世界坐标 worldPos
float h = worldPos.y;
float dist = length(worldPos - cameraPosition);
float fogAmount = 1.0 - exp(-dist * uFogDensity * exp(-max(h - uFogBase, 0.0) * uHeightFalloff));
col = mix(col, uFogColor, clamp(fogAmount, 0.0, 0.85));
```

| 参数 | 值 |
|---|---|
| fogColor `uFogColor` | `#241320` |
| `uFogDensity` | 0.0065（入山云海）/ 0.0085（熔岩峡谷）/ 0.0050（祭坛前哨） |
| `uHeightFalloff` | 0.035 |
| `uFogBase` | 峡谷底部高度 − 10 m |

水墨暗角：

```glsl
vec2 p = vUv - 0.5;
float vig = smoothstep(0.42, 0.92, length(p * vec2(1.0, 1.15)));
// 边缘用低频噪声扰动，形成墨迹不规则边
float inkNoise = fbm(vUv * 3.0) * 0.12;
vig = smoothstep(0.0, 1.0, vig + inkNoise * vig);
col = mix(col, vec3(0.071, 0.043, 0.094), vig * 0.55); // #120B18
```

径向模糊：仅在冲刺与大爆炸时启用，中心为屏幕中心，采样 6 次，强度 0.0 → 0.35（冲刺）/ 0.6（爆炸），持续 ≤ 0.4 s。平时关闭该分支（uniform 开关），不占采样。

### 3.3 体积云（轻量分层 FBM 卡片）

方案：不使用全屏 raymarch。用 **48–72 张**面向相机的云卡片，分布在中景可穿行层与远景层；每张卡片在片元里做 4 层 FBM，配合深度软化与相位函数近似。穿行时相机穿过卡片，靠深度软化与近距离淡出避免硬切面。

| 参数 | 值 |
|---|---|
| 卡片数量 | 中景 40，远景 24，前景烟缕 8（合计 ≤ 72） |
| 卡片尺寸 | 中景 30–60 m，远景 120–220 m |
| FBM 层数 | 4（octaves），lacunarity 2.02，gain 0.5 |
| 噪声来源 | 128³ 平铺 3D 噪声纹理或程序化 value noise；优先纹理，省 ALU |
| HG 相位 g | 0.55 |
| 受光边（银边）色 | `#FFB703` |
| 阴影色 | `#2A152E` |
| 云底受熔岩反射 | `#FF4500`，强度 0.25，按卡片底部权重 |
| 深度软化距离 | 6 m |
| 近距离淡出 | 相机距离 < 8 m 开始淡出，< 3 m 完全透明 |

```glsl
// cloud.frag 片段
float hg(float cosT, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(1.0 + g2 - 2.0 * g * cosT, 1.5));
}

float fbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * texture(uNoise3D, p).r; p *= 2.02; a *= 0.5; }
  return s;
}

// 密度
vec3 q = vec3(vUv * uScale, uTime * 0.02);
float d = fbm(q) * vShapeMask;               // vShapeMask：卡片径向软边
d = smoothstep(uCoverage, uCoverage + 0.25, d);

// 简易自阴影：沿光方向偏移采样一次
float dl = fbm(q + uLightDirLocal * 0.08);
float lightTerm = clamp(d - dl + 0.5, 0.0, 1.0);

float cosT = dot(normalize(vViewDir), uLightDir);
float phase = hg(cosT, 0.55);
vec3 lit = vec3(1.0, 0.718, 0.012) * lightTerm * (0.6 + phase * 1.4); // #FFB703
vec3 shadow = vec3(0.165, 0.082, 0.180);                               // #2A152E
vec3 col = mix(shadow, lit, lightTerm);
col += vec3(1.0, 0.271, 0.0) * vBottomWeight * 0.25;                   // 熔岩反射

// 深度软化
float sceneZ = linearDepth(texture(uDepth, vScreenUv).r);
float soft = clamp((sceneZ - vViewZ) / 6.0, 0.0, 1.0);
float nearFade = smoothstep(3.0, 8.0, vCamDist);
fragColor = vec4(col, d * soft * nearFade * uOpacity);
```

深度纹理：由 `DepthTexture` 挂在 composer 的场景渲染目标上，云 pass 读取；或单独做一次深度 prepass。云为 NormalBlending，`depthWrite = false`。

四层纵深对应（红线 2）：前景火星与烟缕（renderOrder 80）→ 中景可穿行体积云（renderOrder 10）→ 近景古建残垣与悬空熔岩瀑（不透明）→ 远景火山脉剪影（不透明 + 高度雾）。

### 3.4 水墨边缘光 inkRim

用于主角、妖兵、Boss、古建。思路：菲涅尔项在轮廓处最强；受光侧染暖金，背光/掠射轮廓压成暗墨线，形成「勾线」效果。

```glsl
// 在 MeshStandardMaterial 的 onBeforeCompile 中，lights_fragment_end 之后加入
float ndv  = max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
float fres = pow(1.0 - ndv, uRimPower);                 // uRimPower 2.5–4.0

// 受光程度：主光方向（视图空间）
float ndl  = dot(normalize(normal), normalize(uRimLightDirView));
float litSide = smoothstep(-0.2, 0.6, ndl);

vec3 goldRim = vec3(1.0, 0.718, 0.012);                 // #FFB703
vec3 inkLine = vec3(0.071, 0.043, 0.094);               // #120B18

// 暗墨轮廓：最外圈（fres 高）且背光侧
float inkMask  = smoothstep(0.55, 0.95, fres) * (1.0 - litSide * 0.6);
// 暖金边缘：中外圈，受光侧
float goldMask = smoothstep(0.35, 0.85, fres) * litSide;

outgoingLight = mix(outgoingLight, inkLine, inkMask * uInkStrength);   // uInkStrength 0.6–0.85
outgoingLight += goldRim * goldMask * uGoldStrength;                   // uGoldStrength 0.4–0.9
```

| 对象 | uRimPower | uInkStrength | uGoldStrength |
|---|---|---|---|
| 孙悟空 | 3.0 | 0.70 | 0.85 |
| 猪八戒 | 2.8 | 0.75 | 0.60 |
| 沙和尚 | 3.2 | 0.70 | 0.50（金边偏青，可混 `#2DD4BF` 30%） |
| 白龙马 | 3.4 | 0.60 | 0.55（金边混 `#BAE6FD` 50%） |
| 火鸦斥候 | 2.6 | 0.80 | 0.70 |
| 焦岩牛头兵 | 2.5 | 0.85 | 0.55 |
| 炼丹火炉精 | 2.8 | 0.80 | 0.75 |
| 业火灯笼鬼 | 3.6 | 0.65 | 0.80 |
| 牛魔王 P1/P2 | 2.8 | 0.85 | 0.80 |
| 白牛真身 P3 | 3.2 | 0.90 | 0.65 |
| 山体 / 古建 | 2.2 | 0.55 | 0.35 |

注意 `vViewPosition` 在 Three.js 标准材质中是「从片元指向相机」的向量，已可直接 normalize。

---

## 4. 四种妖兵受击反馈与击破消散

### 4.1 通用受击反馈（红线 6）

| 项目 | 规格 |
|---|---|
| 受击闪白 | 命中帧起 `emissive = #FFFFFF`，emissiveIntensity 1.0，持续 **50 ms（3 F）**，第 4 F 恢复。通过材质 uniform `uHitFlash` 实现，不替换材质 |
| 连续命中 | 闪白可刷新计时，但每 6 F 至少有 2 F 非闪白，避免敌人长时间纯白看不清轮廓 |
| 方向性火花 | 沿「子弹入射方向的反方向」锥形 40° 喷出 **6–10 颗**，初速 8–14 m/s，寿命 0.18–0.28 s，颜色 `#FFE7A3` → `#FF6B00`，受重力 −6 m/s² |
| 受击音效 | 每次命中触发，同类音效 40 ms 内合并（见 audio-cue-sheet） |
| 血条反馈 | 中型以上敌人受击时血条白条延迟 0.25 s 追赶 |

闪白实现：

```glsl
// 在 emissive 计算后
totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1.0) * 1.0, uHitFlash);
// 若希望闪白时仍保留暗墨轮廓，inkRim 的 inkMask 部分在闪白期间不混合
```

### 4.2 通用击破消散（3D 噪声侵蚀）

```glsl
// dissolve：加入所有妖兵材质
float n = texture(uNoise3D, vWorldPos * uDissolveScale).r;   // uDissolveScale 0.35–0.8
float edge = n - uDissolve;                                  // uDissolve 0 → 1
if (edge < 0.0) discard;

float edgeBand = 1.0 - smoothstep(0.0, uEdgeWidth, edge);    // uEdgeWidth = 0.08
// 边缘颜色：前沿亮橙 #FF6B00，靠后转暗墨 #120B18
vec3 emberEdge = mix(vec3(0.071, 0.043, 0.094), vec3(1.0, 0.420, 0.0), smoothstep(0.0, 0.5, edgeBand));
outgoingLight = mix(outgoingLight, emberEdge * 2.4, edgeBand * step(0.001, uDissolve));
```

`uDissolve` 从 0 到 1 的时长按敌人大小：火鸦 0.35 s，牛头兵 0.55 s，灯笼鬼 0.5 s，火炉精 0.9 s。消散同时喷出墨烟团（`#120B18`，NormalBlending，寿命 0.8 s，向上飘 1.5 m/s）与余烬粒子。

### 4.3 分敌规格

| 敌人 | HP（圣经） | 受击火花 | 击破消散特色 | 粒子数 |
|---|---|---|---|---|
| 火鸦斥候 | 40 | 6 颗，羽毛碎片 2 片（红色面片，翻滚下落 0.6 s） | 圣经：爆裂化作水墨火星。身体 0.35 s 侵蚀，同时向外爆出 **24 颗**水墨火星（黑芯橙边，放射状，初速 10 m/s，0.5 s 熄灭） | 击破 ≤ 30 |
| 焦岩牛头兵 | 180 | 10 颗，偏岩屑（灰色小块 3 个），命中金属部位加 2 颗金属亮点 | 铠甲先裂：0.15 s 内裂纹发光 `#FF6B00`，随后 0.55 s 从脚向上侵蚀；掉落 4–6 块黑曜碎块（刚体简化：抛物线 + 旋转，落地 0.4 s 后淡出）；近战一击必杀时碎块数量 ×1.5，并必定掉灵珠 | 击破 ≤ 45 |
| 炼丹火炉精 | 460 | 8 颗金属火花 + 炉体短暂震动（幅度 0.08 m，80 ms） | 0.3 s 炉盖弹飞（向上 6 m 翻滚），炉内火光喷出；0.9 s 炉身侵蚀，期间 3 次小爆炸（间隔 0.2 s，每次 20 颗火花）；最后八卦火环向外扩散消散；必掉升级灵珠，灵珠在爆炸结束后 0.2 s 出现 | 击破 ≤ 90 |
| 业火灯笼鬼 | 140 | 6 颗，命中时灯笼纸面出现短暂裂口亮线 | 灯笼纸先燃：0.2 s 纸面从弹孔向外烧穿（溶解噪声沿 UV 扩散），骨架随后 0.3 s 侵蚀；幽魂核心向上飘出 1.2 m 后「噗」地化为一团墨烟；流苏在消散中继续飘动直到消失 | 击破 ≤ 40 |

### 4.4 Boss 肩甲破坏（P1 赤铜兽首肩甲）

| 帧 | 演出 |
|---|---|
| 命中破坏帧 F0 | 顿帧 **50 ms**，肩甲整体闪白 3 F |
| F1–F4 | 肩甲沿预设裂纹分成 5–7 块，裂纹发光 `#FFB703` |
| F5–F20 | 碎块向外飞散（初速 6–10 m/s，带旋转），拖出火星尾迹；震屏幅度 0.30 m，衰减 200 ms |
| F6 | 冲击环：赤铜金色圆环扩散至 12 m，12 F |
| F10–F40 | 烟尘与墨烟 30 颗；Boss 露出部位持续冒烟 |
| F20 | 掉落大补给，分数 +10000 弹出（UI 层） |
| 粒子 | 峰值 ≤ 120 |

肩甲碎块使用预先切开的网格（建模阶段分件），不要运行时切割。

---

## 5. GPU / 性能预算与 Uniform 速查（对应红线 1、2、3、5、6）

### 5.1 预算表

| 项目 | 预算 | 对应红线 |
|---|---|---|
| Draw calls（满载） | **≤ 120** | 5 |
| 实例化敌我弹幕 | **≤ 512**（同屏 ≥ 80 为常态压力测试值） | 3、5 |
| 全局存活粒子 | **≤ 1,800** | 5 |
| 体积云卡片 | ≤ 72 | 2、5 |
| 拖尾 ribbon | 每条 12–24 段，全场 ≤ 24 条 | 5 |
| 三角面（全场） | ≤ 1.2 M | 5 |
| 纹理显存 | ≤ 384 MB | 5、12 |
| 帧率 | 1080p ≥ 60 FPS，1% Low ≥ 45 FPS | 5 |
| 单帧 GPU 时间目标 | ≤ 14.5 ms（留 2 ms 余量） | 5 |
| 输入到画面响应 | < 16 ms | 6 |
| 运行时分配 | 战斗中 0 次新建 GPU 资源；GC 峰值 < 2 ms | 5 |

Draw call 拆分参考：场景不透明（地形/古建合并后）≤ 35，角色与敌人 ≤ 25，云 ≤ 4（按层合并实例化），弹幕墨环 + 发光 ≤ 4（敌我各系统），粒子 ≤ 8，拖尾 ≤ 6，后处理 ≤ 6，UI ≤ 12，其余 ≤ 20。

### 5.2 Uniform 速查

| Uniform | 默认值 | 所属 |
|---|---|---|
| `uTime` | 秒 | 全局 |
| `uPass` | 0 墨环 / 1 发光 | 弹幕 |
| `toneMappingExposure` | 1.08 | 渲染器 |
| Bloom `threshold / strength / radius` | 0.85 / 0.52 / 0.42 | 后处理 |
| `uFogColor` | `#241320` | 高度雾 |
| `uFogDensity` | 0.0050–0.0085 | 高度雾 |
| `uHeightFalloff` | 0.035 | 高度雾 |
| `uLightDir` | 主光方向（归一化） | 体积云 / inkRim |
| HG `g` | 0.55 | 体积云 |
| 云受光色 / 阴影色 | `#FFB703` / `#2A152E` | 体积云 |
| `uRimPower` | 2.2–3.6 | inkRim |
| `uInkStrength` | 0.55–0.90 | inkRim |
| `uGoldStrength` | 0.35–0.85 | inkRim |
| `uHitFlash` | 0/1，持续 50 ms | 受击 |
| `uDissolve` | 0 → 1 | 击破 |
| `uEdgeWidth` | 0.08 | 击破 |
| `uDissolveScale` | 0.35–0.8 | 击破 |

### 5.3 红线对照检查

| 红线 | 本文落实点 | 验收方法 |
|---|---|---|
| 1 零白模/塑料感 | 3.4 inkRim 参数表；4 种妖兵参考 `enemies-flaming-mountain.png` | 逐个模型检查金属度/粗糙度/法线 + 边缘光 + 自发光 |
| 2 四层体积云与景深 | 3.3 四层对应与云参数 | 巡航段截图能数出 4 层 |
| 3 弹幕高对比可读性 | 第 1 节三层语法、配色、renderOrder、1.7 验收 | 熔岩最亮处截图检查墨环 |
| 5 60 FPS | 2.1 粒子预算、5.1 预算表、对象池 | 满载压力场景帧率记录 |
| 6 响应与打击感 | 4.1 闪白 50 ms、2.4.2 顿帧 45 ms、4.4 破甲 50 ms | 逐帧录像测量 |

---

## 附：视觉锚点说明

- `enemies-flaming-mountain.png`（1280×720）：左起依次为火鸦斥候（赤羽、燃焰翼尖与尾迹、口喷橙白火球）、焦岩牛头兵（黑曜岩躯、暗铜甲、熔岩巨斧上举劈砍）、炼丹火炉精（青铜八卦炉、兽面浮雕、炉身螺旋纹发光口、赤红激光眼、双层火环）、业火灯笼鬼（赤金宫灯、墨色破丝流苏、内部幽魂核心、三道针形光束）。无文字。
- `vfx-bomb-showcase.png`（1280×720）：越肩背后视角的孙悟空，金色莲旋冲击波与黑色水墨笔触交织；中景大量敌弹呈白/黄核 + 洋红或电青外晕 + 黑色墨环；远景牛魔王剪影、熔岩瀑与体积云。图中金色斜向光柱为幻影金箍棒的意象化表现，实装以 2.4.4 的 36 根金箍棒规格为准。无文字、无 HUD。
