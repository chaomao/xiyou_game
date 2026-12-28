# 《西游之刃》3D 模型返修规范交叉审查报告
## Model Fix Spec Cross-Audit · 独立质检与审查官

| 项 | 内容 |
|---|---|
| 审查时间 | 2026-12-28 09:38（Asia/Shanghai，UTC+8），已纳入环境规范复核 |
| 缺陷统计 | **P0 = 6 条 ｜ P1 = 9 条 ｜ P2 = 9 条**（其中环境规范新增 ENV-P0 × 4、ENV-P1 × 3、ENV-P2 × 2） |
| 总结论 | **REJECT — 需先纠偏再发研发** |
| 审查对象 | `/workspace/xiyou-art/hero-3d-model-fix-spec.md`（796 行）、`/workspace/xiyou-art/boss-and-enemies-3d-fix-spec.md`（765 行）、`/workspace/xiyou-art/environment-3d-fix-spec.md`（516 行，43 KB），均已全文读取 |
| 对照文档 | `/workspace/xiyou-blade-bible.md`、`/workspace/xiyou-qa-checklist.md`、`/workspace/qa-reports/m1-must-check.md`、`/workspace/qa-reports/m1-manual-review-sheet.md`、`/workspace/xiyou-art/vfx-shader-and-bullet-spec.md`、`/workspace/xiyou-art/hero-3d-rig-and-animation-spec.md`、`/workspace/xiyou-art/stage1-wave-and-balance-table.md`，另核对 `boss-bull-king-attack-patterns.md` 的预警时长 |
| 实测环境 | Three.js r160（`/workspace/qa-spec-audit/node_modules/three`）+ headless Chrome（SwiftShader WebGL2），脚本与页面在 `/workspace/qa-model-fix-audit/` |

判定口径：P0 = 按规范原文实现会直接撞 12 条红线或已锁定的 P0 复核项（本次两条都是着色器编译失败，撞红线 #12，并连带红线 #1）；P1 = 与已锁定口径或规范自身矛盾、或预算口径有缺口，会让验收无法唯一判定；P2 = 措辞、边界或补充说明缺失，不改会留下实现歧义。所有行号均按磁盘文件实际行号标注。

---

## 一、P0 必改项

### MF-P0-01 ｜ P0 ｜ 主角 inkRim 仍写「插在 lights_fragment_end 之后」，按原文编译失败

- **证据位置**
  - `hero-3d-model-fix-spec.md` L431：「inkRim 按 VFX §3.4 注入 `onBeforeCompile`，**插在 `lights_fragment_end` 之后**。」
  - `vfx-shader-and-bullet-spec.md` L445（同一错误写法的源头）与 L461–462（片段修改 `outgoingLight`）。
  - `qa-reports/m1-must-check.md` L90（P0-3 锁死口径）：inkRim 与 dissolve 都在 `#include <opaque_fragment>` **之前**注入。
  - `qa-reports/m1-manual-review-sheet.md` L190：无 Rim Light 勾边属于「材质发灰」，直接 P0 打回。
- **冲突或隐患说明（实测）**
  - Three.js r160 的 `meshphysical_frag` 中，`#include <lights_fragment_end>` 位于片元主体第 184 行，而 `vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;` 在第 194 行，`#include <opaque_fragment>` 更靠后。
  - 在 headless Chrome + Three r160 中，把 VFX §3.4 的 inkRim 片段按 L431 插到 `lights_fragment_end` 之后，编译报错：`'outgoingLight' : undeclared identifier`（并连带 `mix` 无匹配重载、l-value 错误）。
  - 同一片段改插到 `#include <opaque_fragment>` 之前：**0 个 Shader Error**。
  - 后果：四主角材质编译失败，主角不渲染或退化为异常显示，同时触发 Console 的 `THREE.WebGLProgram: Shader Error`，撞红线 #12 与 P0-3。
- **唯一建议口径**
  - 把 `hero-3d-model-fix-spec.md` L431 改为：「inkRim 按 M1 P0-3 锁死口径注入 `onBeforeCompile`，插入位置为 `#include <opaque_fragment>` **之前**；禁止插在 `lights_fragment_end` 之后。」
  - 四主角 inkRim 参数不变（第 0 节 L30）。提审时附首次加载 Console 截图，Shader Error 必须为 0。

### MF-P0-02 ｜ P0 ｜ Boss 肩甲裂纹与 P3 白玉裂纹 shader 缺少 varying / uniform / 函数定义，按原文编译失败

- **证据位置**
  - `boss-and-enemies-3d-fix-spec.md` L215–222：肩甲「`onBeforeCompile`，`emissivemap_fragment` 之后」，使用 `crackMask(...)`、`vLocalPos`、`uCrackAmount`、`uCrackGlow`。
  - 同文件 L393–433：P3「MeshPhysicalMaterial + onBeforeCompile」「顶点阶段传入 `vLocalPos`」，正文使用 `vLocalPos`、`crackRegionWeight(...)`、`uEnraged`、`uTime`、`uCrackIntensity`。
  - 全文检索：`crackMask` 只在 L218 出现，`crackRegionWeight` 只在 L425 出现，均**没有函数定义**；全文没有 `varying` 声明，也没有列出 `uCrackAmount` / `uCrackGlow` / `uEnraged` / `uCrackIntensity` / `uTime` 的 uniform 声明与注入写法。
  - `m1-must-check.md` L90（P0-3：不得出现未声明标识符）。
- **冲突或隐患说明（实测）**
  - 肩甲片段按原文注入 `emissivemap_fragment` 之后，报错：`'vLocalPos' : undeclared identifier`、`'crackMask' : no matching overloaded function found`、`'uCrackAmount' : undeclared identifier`、`'uCrackGlow' : undeclared identifier`。
  - P3 片段按原文注入，报错：`'vLocalPos' : undeclared identifier`、`'crackRegionWeight' : no matching overloaded function found`、`'uEnraged'` / `'uTime'` / `'uCrackIntensity' : undeclared identifier`（`fbm3` 的报错是 `vLocalPos` 未声明引起的连带错误，`fbm3` 与 `voronoiEdge`、`hash31` 本身在 L396–417 已定义）。
  - 补上 `varying vec3 vLocalPos;`、顶点写入 `vLocalPos = position;`、对应 uniform 声明，以及占位的 `crackMask` / `crackRegionWeight` 定义后，两段均为 **0 个 Shader Error**。说明注入点 `emissivemap_fragment` 之后本身可用（`totalEmissiveRadiance` 在片元主体第 164 行已声明），失败原因是声明缺失，而不是注入点。
  - 后果：P1 肩甲受损态与 P3 白牛材质编译失败，Boss 不渲染或报错，撞红线 #12，并让 Boss 验收 B3、B9 无法成立。
- **唯一建议口径**
  - 在 L215 与 L393 的代码块前补齐可直接粘贴的声明，且全部在加载期完成：
    - 顶点着色器：在 `#include <common>` 后加 `varying vec3 vLocalPos;`，在 `#include <begin_vertex>` 后加 `vLocalPos = position;`（Boss 本体不是 InstancedMesh，不乘 `instanceMatrix`）。
    - 片元着色器顶部加 `varying vec3 vLocalPos;` 与 `uniform float uCrackAmount; uniform float uCrackGlow; uniform float uCrackIntensity; uniform float uEnraged; uniform float uTime;`（按各材质实际用到的取子集），并通过 `shader.uniforms` 绑定同一个 uniform 对象。
    - 给出 `crackMask(vec3)` 的完整定义：直接复用 P3 的 `voronoiEdge` + `fbm3`，返回 F2 − F1（0 = 裂纹内）。
    - 给出 `crackRegionWeight(vec3)` 的完整定义，按 L1.4.6 表格的分区权重（肩、胸、前腿 1.0，腹与后腿 0.6，头部 0.5，角 0.8）用模型局部坐标分区插值。
  - 注入点保持 `#include <emissivemap_fragment>` 之后；inkRim 仍按 MF-P0-01 的口径插在 `#include <opaque_fragment>` 之前。两段注入可以共存于同一材质。
  - 提审时附 P1 肩甲受损态与 P3 的 Console 截图，Shader Error 必须为 0。

---


### ENV-P0-01 ｜ P0 ｜ 天穹、体积云、熔岩三段核心都写 `fragColor`，但没有声明 `out vec4 fragColor`

- **证据**：`environment-3d-fix-spec.md` L226（sky）、L343（cloud）、L381（lava）均写 `fragColor = vec4(...)`。全文检索不到 `out vec4 fragColor`、`precision highp float`、`glslVersion`。锁定口径 M1 P0-2：自定义材质用 `ShaderMaterial` 且 `glslVersion: THREE.GLSL3`，源码禁止 `#version`。VFX 弹幕片元 L97–106 的写法是先 `precision highp float` 再 `out vec4 fragColor`。
- **实测（Three r160 / WebGL2）**：三段按原文放进 `ShaderMaterial` + `THREE.GLSL3`，片元日志均为 `'fragColor' : undeclared identifier`。Three r160 不会替 `ShaderMaterial` 自动声明这个输出。补上 `out vec4 fragColor;` 之后，这一条错误消失，但下面三条函数/精度错误仍在。
- **唯一建议口径**：三段片元开头统一写：
  ```glsl
  precision highp float;
  out vec4 fragColor;
  ```
  材质必须是 `ShaderMaterial` 且 `glslVersion: THREE.GLSL3`。禁止 `#version 300 es`，禁止改走 `RawShaderMaterial`。

### ENV-P0-02 ｜ P0 ｜ 天穹调用 `fbm(vec2)`，全文只定义了云的 `fbm(vec3)`

- **证据**：环境规范 L220 `float band = fbm(vDir.xz * 2.0 + uTime * 0.005);`，L223 `float dusk = fbm(vDir.xy * 3.0 - uTime * 0.003);`。`vDir.xz` 与 `vDir.xy` 都是 `vec2`。唯一的 `fbm` 定义在云核心 L317：`float fbm(vec3 p)`。天穹片段没有自己的 `fbm`。
- **实测**：r160 GLSL3 下，在已声明 `out vec4 fragColor` 后仍报 `'fbm' : no matching overloaded function found`（两处）。把两处调用改成 `fbm(vec3(vDir.xz * 2.0 + uTime * 0.005, 0.0))` 与 `fbm(vec3(vDir.xy * 3.0 - uTime * 0.003, 0.0))`，并保留 `fbm(vec3)` 后，天穹片元编译通过。
- **唯一建议口径**：天穹不要调用 `vec2` 重载。两处改为传入 `vec3`，第三分量写 `0.0`，并在 `sky.frag` 内给出与云相同的 `float fbm(vec3 p)` 定义。

### ENV-P0-03 ｜ P0 ｜ 体积云 `sampler3D` 没有精度，且 `linearDepth` 未定义

- **证据**：云核心 L317–318 使用 `texture(uNoise3D, p)`，L338 `float sceneZ = linearDepth(texture(uDepth, vScreenUv).r);`。全文没有 `uniform sampler3D` 的精度声明，也没有 `linearDepth` 的函数定义。VFX 云片段 L430 同样调用 `linearDepth`，同样没有给出定义，不能当作已提供。
- **实测**：r160 的着色器前缀只写了 `precision mediump sampler2DArray;`，没有 `sampler3D`。GLSL3 且已声明 `out vec4 fragColor` 时，云片元仍报：
  - `'sampler3D' : No precision specified`
  - `'linearDepth' : no matching overloaded function found`
  补上 `precision highp sampler3D;` 并定义 `linearDepth` 后，云片元编译通过。只补精度、不定义 `linearDepth` 时，后一条错误仍在。
- **唯一建议口径**：云片元在 `precision highp float;` 之后增加 `precision highp sampler3D;`，并写明：
  ```glsl
  uniform sampler3D uNoise3D;
  uniform sampler2D uDepth;
  uniform float uCameraNear;
  uniform float uCameraFar;
  float linearDepth(float d) {
    float z = d * 2.0 - 1.0;
    return (2.0 * uCameraNear * uCameraFar) / (uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear));
  }
  ```
  `uCameraNear` / `uCameraFar` 必须与当前相机一致。深度软化仍用已写的 6 m。

### ENV-P0-04 ｜ P0 ｜ 熔岩核心调用 `rot`，全文没有定义

- **证据**：环境规范 L367：`vec2 uvB = rot(vUv * 1.7, 0.4363) + vec2(0.0, uTime * 0.022) * uFlowDir;`。全文检索 `rot` 只有这一处调用，没有函数定义。
- **实测**：r160 GLSL3 且已声明 `out vec4 fragColor` 后，仍报 `'rot' : no matching overloaded function found`。补上 `vec2 rot(vec2 p, float a)` 后，熔岩片元编译通过。
- **唯一建议口径**：在 `lava.frag` 中补：
  ```glsl
  vec2 rot(vec2 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  }
  ```
  `0.4363` 保持为 25°。同时按 ENV-P0-01 声明 `out vec4 fragColor`。

## 二、P1 严重冲突与预算隐患

### MF-P1-01 ｜ P1 ｜ 剪影识别时限放宽为 3 秒，与人工终审底稿的 1 秒冲突

- **证据位置**
  - `hero-3d-model-fix-spec.md` L448、L450、L471、L752（B1）：「3 秒内」区分四人。
  - `qa-reports/m1-manual-review-sheet.md` L188：去色剪影「无法在 **1 秒内**区分」即失败模式 3，直接 P0 打回（撞红线 #1 与 #4）。
- **冲突或隐患说明**：同一项剪影测试出现 3 秒与 1 秒两个通过线。研发按 3 秒自证通过，终审按 1 秒判定，会出现「研发认为合格、质检判 P0」的争议。
- **唯一建议口径**：剪影识别时限统一为 **1 秒**，以 `m1-manual-review-sheet.md` L188 为准。把主角规范 L448、L450、L471、L752 的「3 秒」全部改为「1 秒」，测试做法（同机位、纯白背景、纯黑材质、关闭 Bloom、打乱顺序）不变。

### MF-P1-02 ｜ P1 ｜ 八戒头身比 5.8 落在本文自己规定的 6.2–7.0 之外

- **证据位置**
  - `hero-3d-model-fix-spec.md` L63：「头身比按……控制在 **6.2–7.0**」。
  - 同文件 L554：八戒「头身比约 **5.8**」。L492 悟空 6.5、L607 沙僧 6.8、L665 白龙马 7.0 均在区间内。
- **冲突或隐患说明**：八戒是唯一越界的角色。按 L63 验收会判八戒头身比不合格，按 L554 又是规范要求，无法唯一判定。圣经与骨骼规范没有给头身比数值，所以需要在本文内部定案。
- **唯一建议口径**：L63 改为「头身比控制在 6.2–7.0，**八戒除外**；八戒因头大、肩宽、腹厚，头身比锁定约 **5.8**（允许 5.6–6.0）」。八戒仍须满足肩宽为悟空 1.45 倍（L553、L463）。

### MF-P1-03 ｜ P1 ｜ P3 显形阶段 uCrackIntensity 终点一处写 2.6、一处写 1

- **证据位置**
  - `boss-and-enemies-3d-fix-spec.md` L119：P2 → P3 变形 1.00–1.80 s，「`uCrackIntensity` 0 → **2.6**」。
  - 同文件 L432：`totalEmissiveRadiance += crackCol * (core * peak + halo * 0.35) * region * pulse * uCrackIntensity;`，其中 `peak` 常态 2.6、狂暴 3.0（L429）。
  - 同文件 L437：「`uCrackIntensity` 在 P3 显形阶段 1.00–1.80 s 从 0 升到 **1**。」
- **冲突或隐患说明**：若按 L119 升到 2.6，裂纹核心亮度 = 2.6 × 2.6 ≈ **6.76**（狂暴时 3.0 × 2.6 = 7.8），远超 L385 规定的裂纹 HDR 亮度 2.6，Bloom（阈值 0.85）会把白牛胸肩冲成大片白热，破坏 L306 同类的暗墨轮廓可读性。
- **唯一建议口径**：`uCrackIntensity` 是 0 → 1 的显形系数，终点为 **1**，以 L437 为准。把 L119 的「0 → 2.6」改为「0 → 1」。裂纹亮度只由 `peak`（2.6，HP < 10% 时 3.0）决定。

### MF-P1-04 ｜ P1 ｜ 主角「快速返修优先级」把面部放到 P1、draw call 合并放到 P2，与终审 P0 标准和零跳过铁律冲突

- **证据位置**
  - `hero-3d-model-fix-spec.md` L765–780：P0 只列 PMREM + inkRim、程序化凹凸、背面轮廓大件；「**P1 — 面部与武器分节**：颅骨变形、吻部、眉眼、完整冠饰、沙僧完整长须、八戒完整头冠」；「**P2 — 近景与附件收尾**……合并 draw call，核对三角面与 60 FPS」。
  - `qa-reports/m1-manual-review-sheet.md` L186：缺面部在选人展示视角「**直接 P0 打回**」。
  - `qa-reports/m1-must-check.md` L14–15：P2 也必须逐条修复闭环，不得以「P2 可延后」跳过。
- **冲突或隐患说明**：研发若按该优先级只交「P0 三件」，面部仍可能缺失，直接触发终审 P0；draw call 合并被标成 P2，容易被当成可延后，影响红线 #5。
- **唯一建议口径**：删除或改写 L763–780 的优先级标签，改为「施工顺序建议，不代表验收分级」：面部与头冠、武器分节、叠穿层次与 draw call 合并、三角面与 60 FPS 核对**全部属于首版必交项**，任何一项未完成都不得提审。面部缺失按终审底稿 L186 直接 P0。

### MF-P1-05 ｜ P1 ｜ 灯笼鬼同屏上限 3 没有覆盖 C2 与 C3 波次重叠，且妖兵预算漏算火炉精

- **证据位置**
  - `boss-and-enemies-3d-fix-spec.md` L657：「同屏最多 **3** 只（B5、C3 各 ×2 为编排峰值，留 1）」。
  - `stage1-wave-and-balance-table.md` L133：C2 `1:54–2:06` 灯笼鬼 ×2；L134：C3 `2:02–2:12` 灯笼鬼 ×2。两波在 `2:02–2:06` 重叠。
  - `boss-and-enemies-3d-fix-spec.md` L680：「最坏情况取两种：① 中段高潮 B5……② Boss P2」，L700 的 B5 估算妖兵为「火鸦 2 + 牛头 6 + 灯笼 8 = 16」。
  - `stage1-wave-and-balance-table.md` L132：C1 `1:44–1:58` 火炉精 ×2 + 牛头兵 ×2 + 火鸦 ×4；L134：C3 火炉精 ×1 + 牛头兵 ×2 + 火鸦 ×4 + 灯笼鬼 ×2。
  - `boss-and-enemies-3d-fix-spec.md` L611：火炉精每只 ≤ 5 个 draw call。
- **冲突或隐患说明**
  - 若玩家未在 4 秒重叠窗口内击破 C2 的灯笼鬼，C3 再刷 2 只，同屏灯笼鬼可达 **4** 只，超过规范池上限 3。池不够时要么战斗中扩容（违反「战斗中 0 次新建 GPU 资源」，L44），要么漏刷。
  - 规范只算了 B5 与 Boss P2，没有算含火炉精的 C1、C3。按规范自己的单项上限估算：
    - C1：场景 35 + 主角 12 + 火鸦 2 + 牛头 6 + 火炉 10 + 云 4 + 弹幕 4 + 粒子 8 + 拖尾 6 + 后处理 6 + UI 12 + 其余 10 = **115**。
    - C3：场景 35 + 主角 12 + 火炉 5 + 牛头 6 + 火鸦 2 + 灯笼 8 + 云 4 + 弹幕 4 + 粒子 8 + 拖尾 6 + 后处理 6 + UI 12 + 其余 10 = **118**。
    - 两者仍 ≤ 120，但 C3 只剩 2 的余量；若灯笼鬼因重叠到 4 只且未合批（每只 4，L658），再加 4，合计约 **122 > 120**。
  - 对照 `xiyou-qa-checklist.md` D3-04 的建议值 ≤ 180，以上都在建议值内；但本文与 VFX §5.1 自定的硬上限是 ≤ 120。
- **唯一建议口径**
  - 灯笼鬼同屏池上限改为 **4**（覆盖 C2 + C3 重叠），并优先启用 L658 的 `InstancedMesh` 合批，使 4 只合计仍为 4 个 draw call。
  - 在 §3.1 最坏情况中补入 C1 与 C3 两行，按上列口径给出全场 draw call，并要求提审记录附 C3 的全场 draw call、Avg FPS 与 1% Low。
  - 全场上限维持 ≤ 120，不得通过临时新建对象解决重叠。

### MF-P1-06 ｜ P1 ｜ 妖兵预算表漏列炼丹火炉精，合计与「≤ 35」对不上

- **证据位置**
  - `boss-and-enemies-3d-fix-spec.md` L665–673：§2.5 表列出火鸦（全批 2）、牛头兵（≤ 6）、火炉精（≤ 15）、灯笼鬼（≤ 12），合计行写「≈ 38,700」「**≤ 35**，目标 ≤ 25」。
  - 同文件 L688：§3.1 妖兵「≤ 13（合批后）；未合批 ≤ 23　火鸦 2 + 牛头 3–6 + 灯笼 4–8」。
- **冲突或隐患说明**：2 + 6 + 15 + 12 = **35**，与合计 ≤ 35 相符，说明合计包含火炉精；但 L688 的拆分说明只列了火鸦、牛头、灯笼，未合批 23 = 2 + 6 + 12 + 3（火鸦若按 2–3 计），同样没把火炉精算进去。研发按 L688 做预算会漏掉最多 15 个 draw call。三角面合计 ≈ 38,700 与 16×600 + 4×3,000 + 3×4,600 + 3×1,100 = 38,700 一致，三角面没有问题。
- **唯一建议口径**：L688 改为「妖兵：合批后 ≤ 28（火鸦 2 + 牛头 3 + 火炉 15 + 灯笼 4，若火炉也合批可更低）；未合批 ≤ 35（2 + 6 + 15 + 12）」，并注明 Boss 段妖兵已撤离，所以 Boss 段不叠加妖兵。§3.1 的合计仍以全场 ≤ 120 为准，按 MF-P1-05 补 C1、C3 实测。

---


### ENV-P1-01 ｜ P1 ｜ 环境 renderOrder 表仍把保险大招主体写成 70，与已锁定的 35 冲突

- **证据**：环境规范 L56 写「其余槽位保持 VFX §1.5 原值」。§3.3 L463 写「70 | 保险大招主体」。M1-P1-06 已锁定：大招主体 renderOrder 改为 **35**，低于敌弹墨环 40，并同步改 VFX L195。
- **说明**：§0.2 把前景层从 80 降到 8/10/12/14，这一处是对的；但同一张表把已被改掉的大招 70 又写回来。研发若按环境表实现，大招会再次画在敌弹之上。
- **唯一建议口径**：环境规范 L56 的「其余槽位」和 L463 都改为：保险大招主体 renderOrder = **35**，亮度上限仍为线性空间 0.8。敌弹 40/41 与预警线 50 不变。

### ENV-P1-02 ｜ P1 ｜ 环境预算只复算 B5 与 Boss P2，没有覆盖含火炉精的 C1/C3 和第 4 只灯笼鬼

- **证据**：环境规范 L412「沿用 Boss 规范 §3.1 的最坏帧口径：B5 … 与 Boss P2」。L427 合计 B5 **105**、Boss P2 **107**，上限 ≤ 120。L429：场景到硬上限 35 时回到 113 / 115，仍 ≤ 120。磁盘文件没有 112 或 114。补充要求里的「B5 ≤ 112、Boss P2 ≤ 114、总 draw call < 120」与落盘文本不一致，本条按文件原文 105 / 107 / ≤ 120 核对。
- **与前次结论的加总**：MF-P1-05 按场景 35、云 4 估算：C1 = 115，C3 = 118，C3 再加第 4 只未合批灯笼鬼（每只 4）约 **122 > 120**。环境规范把场景目标改为 28、云目标改为 3，相对该口径各少 7 与 1。
  - 场景 28、云 3：C1 = 115 − 8 = **107**；C3 = 118 − 8 = **110**；C3 + 第 4 只未合批灯笼鬼 = 110 + 4 = **114**，仍 ≤ 120。
  - 场景 28、云到硬上限 4：上述三项各 +1，最坏 **115**，仍 ≤ 120。
  - 场景到硬上限 35、云 3：C1 = **114**；C3 = **117**；C3 + 第 4 只未合批灯笼鬼 = **121 > 120**。
  - 场景 35、云 4：回到前次的 **122 > 120**。
- **说明**：B5 105 与 Boss P2 107 的加法本身成立（28+12+16+3+4+8+6+6+12+10 = 105；28+12+18+3+4+8+6+6+12+10 = 107）。冲突不在这两行，而在「最坏帧」漏掉 C1/C3。目标预算下第 4 只灯笼鬼可以压回 120 以内；场景一旦顶到硬上限 35，未合批的第 4 只灯笼鬼仍会超 120。环境规范没有写这条，也没有要求灯笼鬼合批。
- **唯一建议口径**：环境规范 §3.2 增补 C1、C3、以及 C2+C3 重叠导致灯笼鬼 4 只的三行，分别给出场景 28 / 云 3 与场景 35 / 云 4 两套合计。灯笼鬼同屏池上限按 MF-P1-05 改为 4，并强制 `InstancedMesh` 合批，使 4 只合计仍为 4 个 draw call。合批后，场景 35、云 4 时 C3 为 118，不再加 4。提审记录附 C3 的 `renderer.info.render.calls`。

### ENV-P1-03 ｜ P1 ｜ 地标 inkRim 没有写注入点，照抄主角规范会再次编译失败

- **证据**：环境规范 L266：地标使用 `MeshStandardMaterial`，接入 PMREM，并挂 inkRim。没有写 `onBeforeCompile` 的注入位置。主角规范 L431 把 inkRim 插在 `lights_fragment_end` 之后，已由 MF-P0-01 实测失败：`outgoingLight` 尚未声明。锁定口径是插在 `#include <opaque_fragment>` 之前。
- **说明**：环境规范本身没有 `outgoingLight`、`vWorldPos`、`onBeforeCompile` 代码，也没有 `scene.environmentIntensity`。风险是实现者会复用主角规范里已经失败的注入点。
- **唯一建议口径**：L266 补一句：地标 inkRim 的 `onBeforeCompile` 只允许在 `#include <opaque_fragment>` 之前注入，禁止插在 `#include <lights_fragment_end>` 之后。环境强度继续用 `material.envMapIntensity`，不要写 r160 不存在的 `scene.environmentIntensity`（见 MF-P2-04）。

## 三、P2 细节打磨与规范补齐

### MF-P2-01 ｜ P2 ｜ 主角三角面区间在汇总表与分角色预算中下限不一致

- **证据位置**：`hero-3d-model-fix-spec.md` L718–721 汇总表写「`3,500–6,500`」；L542、L595、L653、L709 分角色目标下限分别为 4,800、5,200、4,600、4,400。
- **冲突或隐患说明**：汇总表允许低到 3,500，低于任何一个分角色目标下限。过低的面数通常意味着细节不足，但汇总表会被当成合格区间。
- **唯一建议口径**：汇总表的区间改为各角色自己的目标区间：悟空 4,800–6,200、八戒 5,200–6,500、沙僧 4,600–6,200、白龙马 4,400–6,200，上限统一 6,500。删除「3,500」下限。

### MF-P2-02 ｜ P2 ｜ 肩甲受损阈值的括注「< 50%」与数值「≤ 1,400」不一致

- **证据位置**：`boss-and-enemies-3d-fix-spec.md` L210「完好｜部位 HP 2,800–1,401（> 50%）」，L211「受损｜部位 HP ≤ 1,400（< 50%）」；L25「部位 HP 降到 50% 时播一次 SFX_BOSS_ARMOR_CRACK」。
- **冲突或隐患说明**：2,800 的 50% 正好是 1,400。按数值，1,400 属于受损；按括注「< 50%」，1,400 不属于受损。恰好打到 1,400 时状态不明。
- **唯一建议口径**：受损条件统一为「部位 HP ≤ 1,400（**≤ 50%**）」，完好为「部位 HP ≥ 1,401（> 50%）」。与 L25 一致。

### MF-P2-03 ｜ P2 ｜ 肩甲受损裂纹颜色两处写法不同

- **证据位置**：`boss-and-enemies-3d-fix-spec.md` L211「亮 `#FF6B00` → `#FFB703`」；L220 着色器 `mix(vec3(1.0, 0.271, 0.0), vec3(1.0, 0.718, 0.012), crack)`，注释写「`#FF4500` → `#FFB703`」。
- **冲突或隐患说明**：裂纹边缘色一处是 `#FF6B00`，一处是 `#FF4500`。
- **唯一建议口径**：肩甲受损裂纹统一为 `#FF4500` → `#FFB703`，与 P3 裂纹（L384）及圣经熔岩裂缝色一致。L211 的 `#FF6B00` 改为 `#FF4500`。

### MF-P2-04 ｜ P2 ｜ scene.environmentIntensity 在基线 r160 上不存在

- **证据位置**：`hero-3d-model-fix-spec.md` L12「Three.js r160+」；L358「`scene.environmentIntensity = 1.05;` // r163+。更早版本改用 `material.envMapIntensity = 1.05`」。
- **冲突或隐患说明（实测）**：r160 的 `Scene` 上 `'environmentIntensity' in scene` 为 **false**。赋值不会报错，但也不会生效。规范已给回退写法，所以不是编译雷，但若研发锁定 r160 又只写了 L358 第一句，环境强度不会变成 1.05。
- **唯一建议口径**：统一写 `material.envMapIntensity`，金属目标 0.9–1.2（L361），不依赖 `scene.environmentIntensity`。若项目锁定 r163+，才允许使用 scene 级强度，并在提审说明写明 Three.js 版本。

### MF-P2-05 ｜ P2 ｜ PMREM 生成的环境渲染目标没有写重开时的释放

- **证据位置**：`hero-3d-model-fix-spec.md` L350–354 释放了 `pmrem`、天空与两块面光源的 geometry / material，但返回的是 `rt.texture`，没有说明 `rt` 的归属与释放时机；L723 只要求次级物理不得每帧分配。
- **冲突或隐患说明**：红线 #12 要求通关、阵亡、切角重开 3 次无内存泄漏。若每次进入选人或重开都重新调用 `buildHeroEnvironment`，而旧的 PMREM 渲染目标不 `dispose()`，显存会逐次增长。
- **唯一建议口径**：环境图在应用启动时生成一次并全局复用；重开、切角不重建。若必须重建，先对旧的 `rt.dispose()`。`dispose()` 清理清单中加入该渲染目标，并在 3 次重开检测中核对纹理数量不增长。

### MF-P2-06 ｜ P2 ｜ 自机元神核心亮点没有写不透明度上限

- **证据位置**：`hero-3d-model-fix-spec.md` L514「`SphereGeometry(0.06, 12, 10)` 可见亮点」、L757「视觉亮点小于判定半径 `0.38 m`」；`vfx-shader-and-bullet-spec.md` L204：「胸口一颗微弱发光元神点显示（不透明度 ≤ 0.5，避免与弹幕混淆）」。
- **冲突或隐患说明**：主角规范没有复述 ≤ 0.5。亮点若做成高亮不透明球，会和敌弹亮核抢视觉，影响红线 #3 与红线 #7 的自机识别。
- **唯一建议口径**：在 L514 补「元神核心亮点不透明度 ≤ 0.5，半径 0.06 m，明显小于判定球 0.38 m」，与 VFX L204 一致。

### MF-P2-07 ｜ P2 ｜ 灯笼鬼半透明外罩与变形遮罩光晕壳没有给出具体 renderOrder

- **证据位置**：`boss-and-enemies-3d-fix-spec.md` L654：「外罩半透明，`renderOrder` 放在不透明妖兵之后、弹幕之前；外罩 `depthWrite = false`」；L109、L118：变形遮罩「熔岩光晕壳（背面剔除关闭，加法……）」，未写 renderOrder。
  - `vfx-shader-and-bullet-spec.md` L185–196：不透明 0、体积云 10、己方拖尾 20、己方弹 30、敌弹墨环 40、敌弹发光 41、预警线 50。
  - `m1-must-check.md` L27：敌弹 40/41 与预警线 50 必须高于前景火星、坐骑云雾、Boss 拖尾与保险大招。
- **冲突或隐患说明**：两处只给了相对描述。实现者若把光晕壳或灯笼外罩设成 ≥ 40，就会盖住敌弹或预警线，违反层级铁律。白龙马缎带已明确 renderOrder 20（主角规范 L196），这两处没有对应数字。
- **唯一建议口径**：灯笼外罩 renderOrder = **15**（不透明之后、体积云 10 之后、己方拖尾 20 之前亦可，但必须 < 40）；变形遮罩光晕壳 renderOrder = **15**，且不透明度峰值不超过规范已写的 0.75。两者都必须 < 敌弹墨环 40 且 < 预警线 50，`depthWrite = false`。

---


### ENV-P2-01 ｜ P2 ｜ 前景火星单粒不透明度上限写成 0.55，高于已建议锁定的 0.35

- **证据**：环境规范 L258：火星「加法混合但不透明度 ≤ 0.55」。M1-P1-05 的唯一建议是单粒不透明度 ≤ 0.35，并限制在画面边缘。同条 REJECT 条件是：不透明度 > 0.35 **且** 铺进弹幕主通道。环境规范把生成限制在中央 62% × 68% 之外，进入中央的粒子 0.15 s 内降到 0，因此 0.55 本身不构成该条 REJECT。
- **唯一建议口径**：前景火星单粒不透明度上限改为 **≤ 0.35**，边缘带限制与 0.15 s 淡出保留。烟缕已写 ≤ 0.30，不用改。

### ENV-P2-02 ｜ P2 ｜ 环境返修优先级把部分验收项标成「锦上添花，不阻塞红线」

- **证据**：环境规范 §4.1 L508：「P2 | 符咒石碑浮动相位、栈道断板、吊桥缺板、妖云漩涡收束细节、云海震颤的频率微调 | 锦上添花，不阻塞红线」。验收表第 4 项把符咒石碑与栈道标为 P2。用户要求所有审查问题都必须改完才能通过，P2 也不能跳过。
- **唯一建议口径**：删除「不阻塞红线」。§4.1 的 P0 / P1 / P2 只表示返修先后，不表示可以不改。第 4 项未通过时同样不得提审通过。

## 四、已核对一致项速览

| 项目 | 新规范位置 | 对照来源 | 结论 |
|---|---|---|---|
| 悟空身高 1.8 m；八戒肩宽 = 悟空 × 1.45（0.58 × 1.45 = 0.84 m） | 主角 L24、L491、L553、L462 | 圣经 L27、L37；骨骼 L23 | 一致 |
| 沙僧肩宽 0.68 m ≈ 悟空 1.18 倍；白龙马 0.53 m ≈ 0.92 倍 | 主角 L606、L664、L454–455 | 主角内部自洽 | 一致 |
| 雉鸡翎各 2.2 m、6 节、节长 0.367 m；缎带各 2.6 m、8 节、节长 0.325 m | 主角 L25、L504、L678 | 骨骼 L24、L300–301、L307 | 一致 |
| 沙僧 9 颗骷髅念珠，公转半径 0.42 m、倾角 18°、70°/s，蓄力半径 0.55 m | 主角 L628 | 骨骼 L303、L313–318；圣经 L47 | 一致 |
| 悟空 PBR `#D9A13B` 金属 0.88 / 粗糙 0.24；八戒 `#2C3038` 0.82 / 0.35；沙僧 `#1E3A4C` 粗糙 0.75；白龙马 `#E8F1F5` 金属 0.65 / Clearcoat 0.9 | 主角 L421–424、L522、L583、L635、L690 | 圣经 L27、L37、L48、L59 | 一致 |
| 自发光：金睛 1.8、紫电 1.6、流沙 1.5、龙角剑芒 1.7，均高于 Bloom 阈值 0.85 | 主角 L435–438 | 圣经 L27、L37、L48、L59；VFX §3.1 | 一致 |
| inkRim 四主角、四妖兵、Boss P1/P2/P3 参数 | 主角 L30；Boss L40–42 | VFX §3.4 参数表 | 一致 |
| 使魔：毫毛分身 ×2 延迟 0.15 s；玄铁莲花灯 ×2；3 主珠含 `FamiliarC (0, 0.2, -1.6)`；玉龙 ×2 轨道 1.15 m / 24° / 95°/s | 主角 L29、L513、L570、L627、L680 | 圣经 L30、L41、L52、L63；骨骼 L171、L198、L323–326 | 一致 |
| 金箍棒静止 1.6 m、近战 8 m；白龙马随身龙角剑 1.05 m + 飞剑视觉 1.4 m | 主角 L27、L226、L280–281 | 骨骼 L27、L114；VFX §2.3 | 一致 |
| `HeroRoot` 胸口原点，Hitbox 0.38 m，`SpinePivot` 偏移，`CloudMount` 桶滚倾斜 ≤ ±8° | 主角 L21–22、L760 | 骨骼 L60–66 | 一致 |
| 白龙马缎带 renderOrder 20，`depthWrite: false` | 主角 L196 | VFX L190；层级铁律 | 一致，低于敌弹 40/41 与预警线 50 |
| 牛魔王本体 36,000；肩甲各 2,800 不计入本体；单侧破甲 +10,000、顿帧 50 ms、闪白 3 F、5–7 块、冲击环 12 m、踉跄 1.8 s | Boss L22–27、L226–235 | 平衡表 §3.4、L390；VFX §4.4 | 一致 |
| P1 14 m + 避水金睛兽虚影；P2 烈焰魔尊、6 面战旗、变形 1.8 s、无芭蕉扇；P3 45 m、变形 2.2 s、HP < 10% 狂暴、击杀 0.6 s | Boss L10、L23–31、L101–121、L262 | 圣经 §三.3；平衡表 §2.4 | 一致 |
| 预警：P2-A 0.8 s、P3-A 0.9 s、P3-B 0.8 s、灯笼鬼 0.7 s；均 ≥ 0.7 s，未改动已锁定的激光 1.0 s | Boss L285、L366–367、L637 | 手册 L384、L596、L649；平衡表 L107、L180–181；M1-P1-02 | 一致 |
| 妖兵 HP 40 / 180 / 460 / 140；消散 0.35 / 0.55 / 0.9 / 0.5 s；受击闪白 50 ms | Boss L38–39、L477 以后 | 圣经 §三.2；VFX §4.1–4.3 | 一致 |
| 火鸦火球按敌方标准弹 `#FF1E56`，灯笼鬼火针按 `#00F0FF`，不使用橙色或红色作识别色 | Boss L508、L637 | VFX §1.3 | 一致 |
| 妖兵 LOD0 三角面合计 16×600 + 4×3,000 + 3×4,600 + 3×1,100 = 38,700 | Boss L672 | 本文 §2.5 | 算术一致 |
| B5 全场估算 113、Boss P2 估算 115、P1 破甲峰值约 115 | Boss L700–702 | VFX §5.1 ≤ 120 | 算术一致（C1/C3 漏算见 MF-P1-05） |
| 全场 Draw call ≤ 120，低于 QA 建议 ≤ 180；三角面 ≤ 1.2 M；粒子 ≤ 1,800；1080p ≥ 60 FPS，1% Low ≥ 45 | Boss L44、L705–707；主角 L723 | VFX §5.1；QA D3-01、D3-02、D3-04 | 一致 |
| 未新增动态 `PointLight`；`CanvasTexture` 256×256 启动时生成一次；Boss 三形态加载期预构建，战斗中禁止 new Geometry / Material | 主角 L367；Boss L93–97 | VFX §0 第 2 条；红线 #5 | 一致 |
| PMREM 程序化环境 shader（`gl_FragColor`，未写 `#version`） | 主角 L303–356 | P0-2 | 实测编译通过，PMREM 生成成功 |
| 两份规范均无外链、CDN、`http(s)`；`three/addons` 为本地模块路径 | 主角 L483 | M1-P1-12 | 一致，构建时须把 addons 一并打入本地包 |
| 未引入独立 HP 血条、Focus 键；Boss「血条」指 Boss 自身血条 | Boss L90 | 已裁决基线 1、6 | 一致 |
| 破甲顿帧 50 ms，未写全场暂停 | Boss L26、L228 | 已裁决基线 4 | 一致 |

| 环境 §0.2 远景云 8、中景云 10、前景烟缕 12、前景火星 14 | 环境 L56、L453–456 | 敌弹 40/41、预警线 50；白龙马缎带 20 | 通过。8 < 10 < 12 < 14 < 20 < 40 < 50。与建议槽位 5 不同，但前景在云 10 之后，且 REJECT 条件是 ≥ 敌弹或 ≥ 预警线，14 不触发 |
| 环境近距淡出 18 m 开始、3 m 完全透明 | 环境 L57、L306、L340 | VFX 云 `smoothstep(3.0, 8.0, vCamDist)` | 通过。三处都是 `smoothstep(3.0, 18.0, vCamDist)`，比 VFX 的 8 m 更严，内部一致 |
| 环境 B5 105、Boss P2 107，均 ≤ 120 | 环境 L427–429、L498 | Boss 规范 113 / 115；全场 ≤ 120 | 这两行算术成立。C1/C3 与第 4 只灯笼鬼未计入，见 ENV-P1-02。磁盘没有 112 / 114 |
| 环境规范无 `#version 300 es`、无 `vWorldPos`、无 `outgoingLight`、无 `scene.environmentIntensity`、无 `onBeforeCompile` 代码 | 环境全文检索 | P0-2；MF-P0-01；MF-P2-04 | 这几项没有直接写错。真正的编译失败是 `fragColor` 未声明、天穹 `fbm` 重载、`sampler3D` 精度、`linearDepth` 与 `rot` 未定义，见 ENV-P0-01 至 ENV-P0-04 |

---

## 五、给研发的纠偏顺序

1. 先改 6 条 P0：主角规范 L431 的 inkRim 注入点；Boss 规范两段裂纹 shader 的声明与函数定义；环境三段核心补 `out vec4 fragColor`；天穹 `fbm` 改为 `vec3`；云补 `precision highp sampler3D` 与 `linearDepth`；熔岩补 `rot`。改完后在 Three r160 / WebGL2 下首次加载 Console 必须 0 Shader Error。
2. 再改 9 条 P1：剪影 1 秒、八戒头身比例外、`uCrackIntensity` 终点 1、返修优先级不作为验收分级、灯笼鬼池上限 4 并补 C1/C3 预算、妖兵预算表补火炉精、大招主体改回 35、环境预算补 C1/C3 与第 4 只灯笼鬼、地标 inkRim 写明注入点。
3. 9 条 P2 同步改完再提审。按用户要求，P2 也必须闭环，不得延后。
4. 第一版实机回来后，按 `m1-manual-review-sheet.md` 第三节逐角复验面部、服饰层次、剪影与材质，并附本报告各条的修改证据。
