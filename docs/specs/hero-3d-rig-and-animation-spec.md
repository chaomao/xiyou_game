# 《西游之刃》四主角 3D 骨骼层级、飞行动态与镜头手感规范 v1.0

> 依据：《西游之刃·火焰山标杆关美术与玩法圣经》v1.0，以及 `vfx-shader-and-bullet-spec.md` 的帧级时序、`stage1-wave-and-balance-table.md` 的数值。
> 技术基线：Three.js r160+，WebGL2，程序化建模（`THREE.Group` 层级 + 程序化关键帧，不依赖外部骨骼动画文件；若后续导入 glTF，节点命名必须与本文一致）。
> 帧约定：1 F = 1/60 s。所有插值必须帧率无关。

---

## 0. 锁定常量

| 常量 | 值 |
|---|---|
| 移速 | 悟空 38 m/s，八戒 28 m/s，沙僧 32 m/s，白龙马 36 m/s |
| 闪避位移 | 悟空 14 m，八戒 10 m，沙僧 12 m，白龙马 15 m |
| 移动惯性 | 阻尼 `damping = 0.14`，松手 `0.12 s` 内稳停；沙僧 `damping = 0.10` |
| 闪避 | 无敌 `0.22 s`，CD `0.9 s` |
| 近战 | CD `0.8 s`，命中顿帧 `45 ms`；破甲顿帧 `50 ms` |
| 蓄力 | `0.45 s` Lv1，`1.1 s` Lv2；蓄力 FOV `54°`，进入过渡 12 F，释放后 10 F 回基础 FOV |
| 保险 | 无敌 `2.5 s`；悟空镜头拉远 `15%` |
| FOV | 常态 `58°–68°`，冲刺 `72°`，蓄力 `54°` |
| 判定 | Hitbox `0.38 m`，擦弹圈 `1.8 m` |
| 输入缓冲 | `100 ms`（VFX §2.4.2） |
| 身高比例 | 悟空 1.8 m；八戒肩宽为悟空的 1.45 倍 |
| 次级长度 | 悟空双雉鸡翎各 2.2 m；白龙马双肩龙须缎带各 2.6 m |
| 拖尾段数 | 雉鸡翎 20 / 披风 18；雷云 14；流沙 16；缎带 24 × 2 层 |

---

## 1. 通用骨骼层级

### 1.1 父子树

```
HeroRoot                         // 世界位置与朝向。位移只写在这里
└─ BankPivot                     // 压坡：Roll（绕局部 Z）与 Pitch（绕局部 X）
   └─ SpinePivot                 // 呼吸、后仰、受击、近战躯干扭转
      ├─ TorsoMesh
      ├─ HeadGroup
      │  └─ FaceFxAnchor         // 火眼金睛等面部自发光挂点
      ├─ LeftArmGroup
      │  └─ LeftHandMount
      ├─ RightArmGroup
      │  └─ RightHandMount
      ├─ WeaponMount             // 武器。默认挂在 RightHandMount 下，见各角色
      ├─ SecondaryPhysicsRoot    // 翎、披风、念珠、缎带、腰带的模拟根
      ├─ CloudMount              // 筋斗云 / 雷云 / 流沙气旋 / 冰晶祥云
      └─ FamiliarAnchors
         ├─ FamiliarL
         └─ FamiliarR
```

`FamiliarAnchors` 的子节点跟随主角，但使魔的世界位置用延迟跟随计算，不把使魔网格做成会被压坡一起甩飞的刚性子物体。实现：每帧读取锚点世界坐标，写入使魔自己的根节点，使魔根节点挂在场景下而不是 `BankPivot` 下。悟空分身延迟 `0.15 s`。

### 1.2 节点原点、旋转顺序与驱动

所有节点 `rotation.order = 'YXZ'`。原因：先偏航、再俯仰、最后滚转，压坡和俯仰叠在瞄准偏航之后，避免俯仰接近 ±90° 时滚转轴与偏航轴重合。本游戏俯仰被限制在 ±22°，仍统一使用 `YXZ`，不要混用默认 `'XYZ'`。

| 节点 | 局部原点 | 局部轴向 | 驱动 |
|---|---|---|---|
| `HeroRoot` | 主角中弹核心，即胸口发光元神点。Hitbox 0.38 m 以此为球心 | +Y 上，角色面朝 `-Z` | 玩法位移。位置用阻尼追踪输入目标，不直接瞬移（闪避除外） |
| `BankPivot` | 与 `HeroRoot` 重合 | 同上 | Roll、Pitch 的视觉压坡。不改变 Hitbox |
| `SpinePivot` | 髋部，悟空约 `(0, -0.42, 0)`，八戒 `(0, -0.50, 0)`，沙僧 `(0, -0.48, 0)`，白龙马 `(0, -0.44, 0)` | 同上 | 呼吸、蓄力后仰、受击、近战扭转 |
| `TorsoMesh` | 与 `SpinePivot` 重合 | 同上 | 网格本身，通常不额外旋转 |
| `HeadGroup` | 颈根。悟空约 `(0, 0.62, 0)` 相对 SpinePivot | 面朝 `-Z` | 看向准星，偏航限制 ±18°，俯仰限制 ±12°，lambda = 8 |
| `LeftArmGroup` / `RightArmGroup` | 肩关节 | 手臂自然下垂为静止姿态 | 开火后坐、近战挥臂、蓄力持械 |
| `WeaponMount` | 握持点 | 武器尖端朝 `-Z` 为待机 | 武器动作。悟空金箍棒、八戒钉钯、沙僧宝杖、白龙马龙角剑 |
| `SecondaryPhysicsRoot` | 各链条的根，见 §3 | 链条沿自身静止方向 | Verlet / 弹簧，见 §3 |
| `CloudMount` | 脚下，悟空 `(0, -0.95, 0)` 相对 HeroRoot | 云面水平 | 起伏、翻滚时不跟着桶滚整圈，只跟随位置与小幅倾斜 |
| `FamiliarL` / `FamiliarR` | 左右锚点，约 `(-1.4, 0.3, 0.4)` 与 `(1.4, 0.3, 0.4)` | 同主角 | 只提供锚点 |

`CloudMount` 挂在 `SpinePivot` 下会跟着桶滚。改为：`CloudMount` 仍是 `SpinePivot` 的子节点以便编辑，但运行时每帧把云的世界旋转的滚转分量抵消掉，只保留不超过 ±8° 的倾斜。

### 1.3 程序化关键帧驱动

不使用动画状态机资源。每个动作是若干通道的曲线，通道写入对应节点的局部旋转或位置。

```ts
type Channel = {
  node: string;
  axis: "x" | "y" | "z" | "px" | "py" | "pz";
  keys: { t: number; v: number; ease?: "linear" | "in" | "out" | "inout" }[];
};
```

同一节点同一轴若被多个动作写入，按优先级覆盖：受击 > 近战 > 蓄力 > 开火 > 呼吸。低优先级动作在高优先级结束后 0.12 s 内混合回来。

呼吸（全员基础，叠加在其他动作之下）：

```
breath = sin(2π t / T) 
SpinePivot.position.y += breath * amp
SpinePivot.rotation.x += breath * amp * 0.35
```

| 主角 | 周期 T | 振幅 amp |
|---|---|---|
| 孙悟空 | 2.4 s | 0.018 m |
| 猪八戒 | 3.2 s | 0.028 m |
| 沙和尚 | 2.8 s | 0.014 m |
| 白龙马 | 2.6 s | 0.016 m |

---

## 2. 四主角专属骨架与动作

### 2.1 孙悟空

专属节点：

```
HeadGroup
├─ CrownMount
└─ FeatherRootL / FeatherRootR     // 各 6 节，全长 2.2 m
SecondaryPhysicsRoot
└─ CapeRoot                        // 披风 5 节
CloudMount
└─ JindouCloud                     // 体积烟雾筋斗云
WeaponMount                        // 挂 RightHandMount，金箍棒静止长度 1.6 m，近战视觉暴涨至 8 m
FamiliarL / FamiliarR              // 毫毛分身
```

| 动作 | 参数 |
|---|---|
| 待机 / 巡航 | 身体前倾 6°。双臂微张。棒斜背，与脊柱夹角 28° |
| 开火 | 右臂前送 8°，每轮后坐 3°，回复 lambda = 18。棒端枪口星 1 F |
| 近战「如意横扫」 | F0–F2 棒开始伸长，躯干右转 −35°；F3–F8 棒到 8 m，躯干左转扫过 180°，`SpinePivot.rotation.y` 从 −35° 到 +145°；F9–F18 回正。双翎在扫击开始时向外甩，滞后约 0.08 s |
| 蓄力 | 棒竖于身前，双臂上举。后仰 4°。0.45 s 与 1.1 s 各一次脉冲，身体描金 |
| 受击 | 躯干后仰 12°，持续 0.18 s，然后 0.22 s 回正。闪白由材质负责，不在骨骼上做 |
| 翻滚 | 见 §4.3。翎在桶滚中被拉直，滚完后 0.25 s 恢复飘动 |

### 2.2 猪八戒

专属节点：

```
SpinePivot
└─ BellyPivot                      // 腹部，呼吸幅度大于胸
SecondaryPhysicsRoot
└─ BeltRoot                        // 铜铃腰带，左右各 3 枚铜铃，每枚 2 节摆
CloudMount
└─ ThunderCloud                    // 暗紫雷云
WeaponMount                        // 九齿钉钯，斜挂背后为待机；攻击时换到双手
```

| 动作 | 参数 |
|---|---|
| 待机 / 巡航 | 身体前倾 3°，比悟空更直立。肩部随呼吸上下 0.02 m |
| 开火 | 钯口后坐：`WeaponMount` 沿 +Z 退 0.08 m，0.12 s 回位。肩部反向 4° |
| 蓄力后仰 | 从按下起，`SpinePivot.rotation.x` 向后仰，0.45 s 时到 −10°，1.1 s 时到 −16°。宽肩随之后张。松手时前压 +8°，0.16 s 回正 |
| 近战「倒打一钯」 | F0–F2 钯举过肩，后仰 −12°；F3–F8 前劈，躯干前压 +18°，钯横抡 120°；震荡波推出后钯拉回。整体比悟空慢半拍，回正 0.28 s |
| 受击 | 后仰 8°，位移向后 0.15 m，0.24 s 回正。重甲，幅度小于悟空但回正更慢 |
| 翻滚 | 桶滚角速度低于悟空，视觉仍在 0.34 s 内完成 360°，但起始 0.06 s 有预备下沉 0.08 m |

### 2.3 沙和尚

专属节点：

```
SecondaryPhysicsRoot
├─ BeadOrbit                       // 9 颗骷髅念珠的公转中心，位于颈前
│  └─ Bead_0 ... Bead_8
└─ RobeHemRoot                     // 道袍下摆 4 节
CloudMount
└─ SandVortex                      // 青玉流沙气旋
WeaponMount                        // 双头降妖宝杖，背负为待机
FamiliarL / FamiliarR / FamiliarC  // 3 主珠，额外一个前方锚点 FamiliarC (0, 0.2, -1.6)
```

| 动作 | 参数 |
|---|---|
| 待机 / 巡航 | 平飞，前倾仅 2°。头部稳定，看向准星的 lambda = 6，比其他角色更稳 |
| 开火 | 杖端前指，后坐 2°。身体几乎不晃 |
| 近战「月牙旋风」 | 宝杖横置。`SpinePivot.rotation.y` 在 0.35 s 内转 360°，匀速。手臂保持杖的水平。旋转期间念珠半径外扩 0.25 m |
| 蓄力 | 念珠从公转向身前聚拢，见 §3.3。身体前倾增加到 5° |
| 受击 | 后仰 7°，0.16 s，回正快 |
| 翻滚 | 标准桶滚。道袍下摆延迟 0.05 s 跟随 |

### 2.4 白龙马

专属节点：

```
SecondaryPhysicsRoot
├─ RibbonRootL / RibbonRootR       // 各 8 节，全长 2.6 m
└─ DragonOrbit                     // 双小水龙盘旋中心
CloudMount
└─ IceCloud
WeaponMount                        // 龙角剑，悬于右手侧
FamiliarL / FamiliarR              // 两条水龙的逻辑锚点；视觉盘旋由 DragonOrbit 驱动
```

| 动作 | 参数 |
|---|---|
| 待机 / 巡航 | 侧身御风：`SpinePivot.rotation.y` 常驻 +12°，身体前倾 5°。剑指朝前 |
| 开火 | 剑指轻点，每轮前送 4°。飞剑从剑指出 |
| 近战「龙尾剑弧」 | 瞬身突进 6 m，起点留下 3 个残像。身体侧转从 +12° 到 −40° 再回 +12°，双龙剑气 X 形展开。突进期间残像间隔 0.04 s |
| 蓄力 | 侧身角度收到 0°，正对锁定方向。八卦锁定框出现 |
| 受击 | 侧身被打断，回到 +12° 用 0.2 s。后仰 9° |
| 翻滚 | 桶滚，并在位移方向留下龙影残像。残像寿命 0.28 s，不透明度 0.45 → 0 |

---

## 3. 自由飞行压坡与次级物理

### 3.1 帧率无关阻尼

统一使用指数平滑，等价于 Three.js 的 `MathUtils.damp`：

```ts
/** 帧率无关：把 current 拉向 target。lambda 越大越快。 */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return target + (current - target) * Math.exp(-lambda * dt);
}
```

不要写成 `current += (target - current) * lambda * dt`，那在 dt 较大时会过冲，且帧率不同结果不同。

临界阻尼弹簧用于需要速度连续、又不能振荡的次级部件：

```ts
// 临界阻尼：c = 2 * sqrt(k)
// 半隐式欧拉
function criticalSpring(x: number, v: number, target: number, omega: number, dt: number) {
  const k = omega * omega;
  const c = 2 * omega;
  const a = -k * (x - target) - c * v;
  v += a * dt;
  x += v * dt;
  return { x, v };
}
```

`omega` 是角频率。到达目标约 95% 的时间约为 `3 / omega` 秒。

### 3.2 横移 Roll 与升降 Pitch

输入 `strafe ∈ [-1, 1]`（右为正），`lift ∈ [-1, 1]`（上为正）。

```
targetRoll  = -strafe * 32° * speedRatio
targetPitch =  lift   * 22° * speedRatio
speedRatio  = clamp(currentSpeed / heroMaxSpeed, 0.35, 1)
```

右移时右翼下沉，所以 Roll 取负。最大 Roll `±32°`，最大 Pitch `±22°`。

| 主角 | Roll lambda | Pitch lambda | 说明 |
|---|---|---|---|
| 孙悟空 | 14 | 12 | 敏捷，压坡跟手 |
| 猪八戒 | 8 | 7 | 沉稳，压坡滞后 |
| 沙和尚 | 10 | 11 | 平飞，俯仰比横滚更稳 |
| 白龙马 | 13 | 11 | 接近悟空，侧身常驻角另加 |

侧身常驻：白龙马 `SpinePivot.rotation.y = +12°`，不叠加进 `BankPivot` 的 Roll。

偏航 Yaw：`HeroRoot` 的偏航跟随水平速度方向，最大 ±10°，lambda = 6。瞄准不直接拧身体超过这个范围，准星由相机和软锁负责。

松手回正：输入为 0 时 target 为 0，使用同一 lambda。要求与移动「松手 0.12 s 内稳停」一致：悟空 Roll 从 32° 回到 3° 以内约 0.17 s，八戒约 0.30 s。不要额外加回正弹簧造成二次摆动。

### 3.3 360° 翻滚闪避

- 无敌：从触发开始 **0.22 s**。
- 视觉桶滚：完整 **0.34 s**，绕局部前进轴滚转 360°。
- CD：**0.9 s**，从触发开始计。
- 位移：沿输入方向；无输入时向当前速度方向；仍无速度则向右。距离用各自主角的闪避位移。

位移曲线（0 到 1）：

```
u = clamp(t / 0.34, 0, 1)
ease = 1 - (1 - u)^3          // 先快后慢
offset = dodgeDist * ease
```

滚转角：

```
rollVisual = side * 360° * smoothstep(0, 1, u)
side = +1 向左滚，-1 向右滚
```

`0.22 s` 时 `u = 0.22 / 0.34 ≈ 0.647`，滚转约 360° × smoothstep(0.647) ≈ 360° × 0.60 ≈ 216°。无敌结束时视觉还没滚完，剩余约 0.12 s 继续滚完，期间可以被击中。这是刻意的：无敌短于表演，避免翻滚后半段变成额外无敌。

翻滚期间压坡目标暂时让位给桶滚角，结束后 0.10 s 混回压坡。

白龙马命中近战后，闪避剩余 CD × 0.6。若闪避已就绪，不产生负 CD。

### 3.4 次级动态参数

链条统一用 Verlet：

```
x' = x + (x - xPrev) * damping * (1 - drag * dt) + acceleration * dt * dt
```
然后做距离约束，迭代 4 次，保持节长。

| 对象 | 节数 | 节长 | damping | stiffness（约束） | 风阻 drag | 重力 / 回复 | 备注 |
|---|---|---|---|---|---|---|---|
| 悟空左雉鸡翎 | 6 | 0.367 m | 0.92 | 0.85 | 0.35 | 回复朝后上方，强度 6 | 全长 2.2 m。高速时沿速度反方向拉直，拉直阈值：速度 > 30 m/s |
| 悟空右雉鸡翎 | 6 | 0.367 m | 0.92 | 0.85 | 0.35 | 同上 | 左右相位差 0.15 s，避免完全对称 |
| 悟空披风 | 5 | 0.28 m | 0.88 | 0.70 | 0.45 | 向下 + 向后 | 拖尾视觉另用 18 段 ribbon，不替代链条 |
| 悟空筋斗云 | — | — | — | — | — | 上下起伏 | 正弦起伏，振幅 0.12 m，周期 1.6 s；高速时振幅降到 0.06 m，拖出金色粒子 |
| 八戒铜铃 | 左右各 3 枚，每枚 2 节 | 0.10 m | 0.84 | 0.60 | 0.25 | 重力 −9.8 | 铃摆角限制 ±35°。横移时铃向反方向甩 |
| 八戒雷云 | — | — | — | — | — | 翻涌 | 噪声翻涌速度 0.6，垂直振幅 0.18 m，周期 2.2 s。拖尾 14 段 |
| 沙僧念珠 | 9 颗 | 公转 | — | — | — | — | 见下 |
| 沙僧道袍下摆 | 4 | 0.22 m | 0.90 | 0.75 | 0.40 | 向下 | 幅度小，保持沉稳 |
| 白龙马左缎带 | 8 | 0.325 m | 0.94 | 0.55 | 0.50 | 向后 | 全长 2.6 m。丝绸波浪：沿链叠加正弦，振幅 0.08 m，波长 0.9 m，速度 1.4 m/s |
| 白龙马右缎带 | 8 | 0.325 m | 0.94 | 0.55 | 0.50 | 向后 | 相位与左侧差 0.5π |
| 白龙马双小水龙 | — | — | — | — | — | 盘旋 | 见下 |

沙僧 9 颗念珠公转：

| 参数 | 常态 | 蓄力聚环 |
|---|---|---|
| 轨道 | 绕颈前倾斜圆环，倾角 18° | 收到身前一个竖直圆环，面向 `-Z` |
| 半径 | 0.42 m | 0.55 m，0.45 s 内完成变形 |
| 角速度 | 70°/s | 110°/s |
| 单珠自转 | 40°/s | 80°/s |
| 变形 | — | 按住开始后，珠从公转位置插值到环位，lambda = 6。松手后 0.25 s 回到公转 |

蓄力护盾在 Lv1 达成（0.45 s）时张开，可吸收 3 发小弹，与 VFX 时序一致。

白龙马双小水龙盘旋：

| 参数 | 值 |
|---|---|
| 轨道半径 | 1.15 m |
| 轨道倾角 | 24° |
| 角速度 | 95°/s |
| 两条相位差 | 180° |
| 追咬时 | 离开轨道，飞向目标，速度 22 m/s；目标失效后 0.4 s 回到轨道 |
| 身体波动 | 沿龙身正弦，振幅 0.06 m，频率 3.2 Hz |

---

## 4. 五态相机、FOV、Trauma 与顿帧

### 4.1 通用

- 相机在主角后方，后方为 `+Z`。偏移 `(offsetX, offsetY, offsetZ)` 相对 `HeroRoot`。
- LookAt 目标 = 主角位置 + 前瞻。前瞻沿主角速度方向，另加准星方向的少量提前。
- 相机位置同样用 `damp`。
- 防穿模：相机不得进入地形。若相机到主角的线段被场景挡住，把相机沿该线段拉到 hit 点前 0.6 m。相机与主角距离不得小于 4.5 m，不得大于 28 m。
- 相机保持在走廊外扩范围内：`X ∈ [-68, 68]`，`Y ∈ [-42, 48]`。P3 仰拍允许 Y 低到 −48，以便从下方看 45 m 白牛。

### 4.2 五态参数

| 状态 | 偏移 (X, Y, Z) m | LookAt 前瞻 | 目标 FOV | 位置 lambda | FOV lambda |
|---|---|---|---|---|---|
| ① 常态自由飞行 | (0, 2.6, 10.5) | 速度方向 6 m + 准星方向 2 m | 基础 62°，按速度在 58°–68° 之间：`62 + (speedRatio - 0.5) * 12`，夹紧到 58–68。冲刺时 72° | 8 | 6 |
| ② 低速聚焦 / 蓄力 | (0, 2.2, 9.2) | 准星方向 8 m | 聚焦未蓄力：56°。蓄力开始后 54° | 10 | 蓄力进入 12 F 到 54°，释放后 10 F 回基础 |
| ③ 近战突刺 | (0.4, 2.4, 8.6) | 斩击方向 5 m | 60° | 14 | 10 |
| ④ 保险大招 | 演出轨道，见下 | 看向战场中心与 Boss 的中点 | 68° | 轨道驱动 | 5 |
| ⑤ Boss 锁定 P1/P2 | (0, 3.0, 12.0) | 主角与 Boss 连线方向，前瞻 4 m，LookAt 权重：主角 0.65 / Boss 0.35 | 64° | 6 | 5 |
| ⑤ Boss 锁定 P3 | 仰拍环绕，见下 | 白牛胸口 | 70°，不超过冲刺上限 72° | 4 | 4 |

常态 FOV 公式在 speedRatio = 0.5 时为 62°，speedRatio = 1 时为 68°，speedRatio = 0 时夹到 58°。

聚焦：按住低速键（建议左 Shift 与闪避分开；若键位冲突，用手柄左扳机轻按作为聚焦，闪避仍是 LB）。聚焦时移速 × 0.55。本文不改圣经已定的闪避键。

大招演出：

- 发动后镜头拉远。悟空明确拉远 15%，即距离 × 1.15。其余三人拉远 12%。
- F0–F8 时间减速至 0.25 倍（VFX）。相机不减速，继续运动，否则演出发黏。
- 轨道：绕主角与 Boss 中点，半径 = 当前距离 × 拉远系数，方位角在 F9–F120 内转过 40°，高度从 +3 m 升到 +6 m。
- F121 到结束：回到进入大招前的状态，10 F 混合。
- 八戒演出到 168 F 收尾，相机在 F150 之后保持，F156–F168 回位。

P3 仰拍环绕：

- 相机位于主角后下方：偏移约 `(0, -4.5, 14)`，再叠加缓慢环绕，角速度 6°/s，环绕半径附加 ±2 m。
- 看向白牛胸口，同时保证主角仍在画面下三分之一附近。若主角将出画，把环绕角拉回主角后方，拉力 lambda = 3。
- 白牛体长 45 m，FOV 70° 用于容纳体量，不拉到 72° 以上。

状态切换混合时间：

| 切换 | 混合 |
|---|---|
| 常态 ↔ 聚焦 | 0.18 s |
| 任意 → 近战 | 0.08 s，近战结束后 0.16 s 回原状态 |
| 任意 → 大招 | 0.12 s |
| P1/P2 → P3 | 在 2.2 s 变形演出内完成 |
| 冲刺 FOV 72° | 进入 0.20 s，退出 0.28 s |

冲刺：移速超过该角色最大移速的 92%，且持续向前加速输入时进入。没有单独冲刺键时，以速度阈值判定。

### 4.3 Trauma 震屏

```
shake = trauma * trauma
trauma = max(0, trauma - decayPerSec * dt)
```

每帧偏移：

```
offsetX = maxOffset * shake * noise(t * frequency, 0)
offsetY = maxOffset * shake * noise(t * frequency, 1)
roll    = maxRollDeg * shake * noise(t * frequency, 2)
```

`noise` 为平滑噪声，范围 [-1, 1]，不要用每帧白噪声，否则高频抖动刺眼。frequency = 22 Hz。

| 参数 | 值 |
|---|---|
| maxOffset | 0.42 m |
| maxRollDeg | 1.6° |
| decayPerSec | 1.35 |

事件只增加 trauma，并夹紧到 1：

| 事件 | trauma 增量 |
|---|---|
| 普攻命中 | 0.04 |
| 近战命中 | 0.32 |
| 破甲 | 0.65 |
| 保险大招发动 | 0.85 |
| 主角中弹 | 0.75 |

近战震屏的位移幅度还应尊重 VFX 分角色衰减：悟空 0.18 m / 120 ms，八戒 0.26 m / 160 ms，沙僧 0.16 m / 120 ms，白龙马 0.15 m / 100 ms。实现方式：近战命中时，在 Trauma 之外叠加一个定向冲击，幅度取上表，按对应时间线性衰减到 0。Trauma 负责持续微震，定向冲击负责第一下的方向感。两者相加后，位移仍夹紧到 maxOffset 的 1.5 倍。

破甲另有 VFX 规定：震屏幅度 0.30 m，衰减 200 ms。用定向冲击实现，trauma 增量仍为 0.65。

### 4.4 分层顿帧

顿帧时长必须落在 **35–50 ms**：

| 事件 | 时长 |
|---|---|
| 近战命中 | 45 ms |
| Boss 破甲 | 50 ms |
| 蓄力 Lv2 命中 Boss | 40 ms |
| 普通普攻命中 | 0，不停帧 |

冻结范围：

- 冻结攻击者与受击者的骨骼动作、这两方的弹道推进。
- 不冻结相机微震、命中火花、输入采样。
- 输入缓冲 100 ms 继续工作。顿帧结束时，若缓冲里有近战、闪避或保险，立即执行。
- 其他敌人与敌弹：时间缩放 0.15，而不是完全停止，避免全场僵死。这与「只冻结攻击者/受击者」一致，也避免和完全暂停全场逻辑冲突。
- 关卡刷怪时钟在顿帧期间暂停，避免顿帧改变波次时间戳。单次 50 ms，一关累计顿帧不超过约 2 s，对 4:30 编排的影响可忽略，但计分用的 Boss TTK 使用逻辑时钟，包含顿帧暂停，保证录像可复现。

### 4.5 TypeScript 参数对象

```ts
import * as THREE from "three";

export const RIG_ROTATION_ORDER: THREE.EulerOrder = "YXZ";

export const BANK = {
  maxRollDeg: 32,
  maxPitchDeg: 22,
  yawMaxDeg: 10,
  yawLambda: 6,
  rollLambda: { wukong: 14, bajie: 8, shaseng: 10, bailong: 13 },
  pitchLambda: { wukong: 12, bajie: 7, shaseng: 11, bailong: 11 },
  bailongSideYawDeg: 12,
} as const;

export const DODGE_ROLL = {
  invulnSec: 0.22,
  visualSec: 0.34,
  cdSec: 0.9,
  dist: { wukong: 14, bajie: 10, shaseng: 12, bailong: 15 },
} as const;

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return target + (current - target) * Math.exp(-lambda * dt);
}

export const CAMERA_STATES = {
  cruise: { offset: [0, 2.6, 10.5], leadSpeed: 6, leadAim: 2, fov: 62, fovMin: 58, fovMax: 68, posLambda: 8, fovLambda: 6 },
  sprintFov: 72,
  focus: { offset: [0, 2.2, 9.2], leadAim: 8, fov: 56, posLambda: 10 },
  charge: { fov: 54, enterFrames: 12, exitFrames: 10 },
  melee: { offset: [0.4, 2.4, 8.6], lead: 5, fov: 60, posLambda: 14, fovLambda: 10 },
  bomb: { pullback: { wukong: 1.15, bajie: 1.12, shaseng: 1.12, bailong: 1.12 }, fov: 68, orbitDeg: 40 },
  bossP1P2: { offset: [0, 3.0, 12.0], fov: 64, posLambda: 6, lookHero: 0.65, lookBoss: 0.35 },
  bossP3: { offset: [0, -4.5, 14], fov: 70, orbitDegPerSec: 6, posLambda: 4 },
} as const;

export const TRAUMA = {
  maxOffset: 0.42,
  maxRollDeg: 1.6,
  decayPerSec: 1.35,
  frequency: 22,
  add: { primaryHit: 0.04, meleeHit: 0.32, armorBreak: 0.65, bomb: 0.85, playerHit: 0.75 },
} as const;

export const HITSTOP_MS = { melee: 45, armorBreak: 50, chargeLv2Boss: 40, min: 35, max: 50 } as const;
export const INPUT_BUFFER_MS = 100;
```

---

## 5. 手感 QA 验收清单

| 编号 | 检查 | 通过标准 |
|---|---|---|
| R1 | 层级 | 四主角都具备 `HeroRoot → BankPivot → SpinePivot` 及规定子节点，旋转顺序全部为 `YXZ` |
| R2 | 判定分离 | 压坡、翻滚、呼吸只动视觉节点，Hitbox 始终是 HeroRoot 处半径 0.38 m 的球 |
| R3 | 压坡幅度 | 满横移 Roll 不超过 ±32°，满升降 Pitch 不超过 ±22° |
| R4 | 压坡性格 | 悟空 Roll lambda = 14，八戒 = 8。同一输入下悟空明显更快压到位，八戒更沉 |
| R5 | 帧率无关 | 30 FPS 与 60 FPS 下，从满 Roll 回到接近 0 的时间差 < 8% |
| R6 | 松手 | 松开移动后 0.12 s 内速度接近 0，不漂移。沙僧 damping = 0.10 |
| R7 | 翻滚 | 无敌 0.22 s，视觉 360° 在 0.34 s 完成，CD 0.9 s。无敌结束早于视觉结束 |
| R8 | 次级 | 悟空双翎各 2.2 m、6 节，高速拉直；白龙马缎带各 2.6 m、8 节，有丝绸波浪；沙僧 9 珠公转，蓄力时聚成身前环；八戒铜铃会摆，雷云翻涌 |
| R9 | 动作差异 | 悟空横扫 180°、八戒蓄力后仰与横抡、沙僧 0.35 s 的 360° 旋风、白龙马侧身与瞬移残像，四者不可共用同一套动作曲线 |
| R10 | FOV | 常态在 58°–68°，冲刺 72°，蓄力 54°。蓄力进入 12 F，释放后 10 F 恢复 |
| R11 | 五态相机 | 五种状态的偏移、前瞻、FOV 与本文一致。P3 为仰拍环绕，FOV 70°，不超过 72° |
| R12 | 防穿模 | 相机不穿进山体或古建，与主角距离保持在 4.5–28 m |
| R13 | Trauma | `shake = trauma²`。普攻 0.04、近战 0.32、破甲 0.65、大招 0.85、中弹 0.75 |
| R14 | 顿帧 | 近战 45 ms，破甲 50 ms，范围 35–50 ms。火花与相机继续，输入缓冲 100 ms 不丢失 |
| R15 | 输入延迟 | 输入到画面响应 < 16 ms（红线 6） |
| R16 | 性能 | 次级物理与相机不在每帧分配新对象；满载仍满足 60 FPS（红线 5） |
