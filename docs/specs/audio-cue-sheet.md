# 《西游之刃·火焰山标杆关》国风音频与音效分轨脚本 v1.0

> 对齐文档：`/workspace/xiyou-blade-bible.md` v1.0（火焰山标杆关、四主角、牛魔王三阶段、12 条验收红线之第 11 条「完整音画反馈」）。
> 目标引擎：Web Audio API 程序化 / 混合引擎（无外部音频文件亦可完整出声；若后续接入采样，采样只替换本文「音色层」，触发 ID、总线、并发与节流规则不变）。
> 采样率：跟随 `AudioContext`（通常 48000 Hz）。所有时间单位：秒（s）或毫秒（ms），文中已标注。所有增益为线性增益（0–1），所有电平为 dBFS。
> 调度原则：全部音乐与预警音使用 `AudioContext.currentTime` 前瞻调度（lookahead 100 ms，调度间隔 25 ms），禁止用 `setTimeout` 直接发声，保证与 60 FPS 画面帧对齐误差 < 1 帧。

---

## 0. 与圣经的硬对齐清单

| 圣经条目 | 音频落点 |
|---|---|
| 关卡三段：0:00–0:45 入山云海 / 0:45–1:40 熔岩峡谷 / 1:40–2:15 芭蕉祭坛 | BGM 状态 `CRUISE_ENTRY` / `SKIRMISH_CANYON` / `BOSS_INTRO`，切段按关卡时间轴触发，并小节对齐 |
| 蓄力：按住 ≥0.45s 进 Lv1，≥1.1s 进 Lv2 | `SFX_CHARGE_LOOP` 在 0.45s 与 1.1s 各有一次音高台阶与确认音 |
| 近战 CD 0.8s，命中顿帧 45ms | `SFX_MELEE_*` 节流 800ms；命中顿帧期间 SFX 总线做 45ms 低通 + 短暂停顿感（见 §1.4） |
| 闪避 0.22s 无敌帧，CD 0.9s；擦弹圈 1.8m，擦弹蓄力 +12% | `SFX_DODGE`、`SFX_GRAZE`（连击升调） |
| 保险：全屏消弹 + 2.5s 无敌 + 电影运镜，初始 3 上限 5 | `BOMB_STINGER` 覆盖音轨 2.5s，BGM 压低 −8dB 持续 2.5s |
| 火力 Lv1–Lv4，满级拾取 +5000 分 | `SFX_ORB_PICKUP` 五声音阶上行，等级越高落点音越高；满级改播 `SFX_ORB_MAX` |
| 中弹降 1 级并掉落可回收灵珠 | `SFX_PLAYER_HIT` 警报 + `SFX_ORB_DROP` |
| 业火灯笼鬼锁定后 0.7s 红光预警；Boss 冲锋 0.8s 红光走廊；熔岩柱 1.0s 预警红光柱 | 预警音提前量分别锁定 0.7s / 0.8s / 1.0s，音尾落在攻击出手帧 |
| P1→P2 变形 1.8s；P2→P3 变形 2.2s；击杀 0.6s 慢动作 | 变形咆哮时长与变形演出等长；慢动作期间全局 playbackRate 不改采样，改用 0.6s 低通扫频 + 时间拉伸包络 |
| 双肩赤铜兽首肩甲可破坏，单侧 +10000 分 | `SFX_BOSS_ARMOR_BREAK` 左右声像区分 |
| 四主角保险：万棒齐发 / 天河倒灌 / 九珠锁魔阵 / 西海覆天 | 四条互不复用的大招爆发音（§3.9） |

---

## 1. 整体混音与总线架构（Web Audio Bus & Mix Architecture）

### 1.1 节点图

```
                         ┌──────────── sidechain key ───────────┐
                         │                                      │
BGM voices ──► bgmGain ──► bgmDuck ──► bgmFilter(lowpass) ──────┤
SFX voices ──► sfxGain ──► sfxFilter(lowpass) ──────────────────┼──► masterGain ──► masterComp ──► masterLimiter ──► destination
UI  voices ──► uiGain ─────────────────────────────────────────┤
AMB voices ──► ambGain ──► ambDuck ─────────────────────────────┘
BOMB stinger ─► bombGain ─► (并入 SFX 总线之前，单独可 duck BGM)
```

实现约定：

- 五条用户总线：`master` / `bgm` / `sfx` / `ui` / `ambient`。
- `bgmDuck`、`ambDuck` 是独立的 `GainNode`，只被动态闪避自动化写入，不与用户滑块相乘在同一节点上，避免滑块拖动时打断 duck 曲线。
- `bgmFilter` 默认 `lowpass`，频率 20000 Hz，Q 0.7。`sfxFilter` 默认 20000 Hz。
- 保险大招音轨走 `sfx` 总线，但其起始瞬态同时作为 sidechain key 触发 `bgmDuck`。

### 1.2 默认电平与滑块

| 总线 | 默认线性增益 | 默认 dB | 滑块范围 | 说明 |
|---|---|---|---|---|
| master | 0.90 | −0.9 dB | 0–100%，映射为 `gain = (v/100)^2` | 平方映射更符合听感 |
| bgm | 0.62 | −4.2 dB | 同上 | 给 SFX 留出瞬态空间 |
| sfx | 0.85 | −1.4 dB | 同上 | |
| ui | 0.70 | −3.1 dB | 同上 | UI 不受战斗 duck 影响 |
| ambient | 0.38 | −8.4 dB | 同上 | 熔岩、风、远雷底噪 |

滑块变更使用 `setTargetAtTime(target, now, 0.03)`，时间常数 30 ms，禁止直接赋值造成 zipper 噪声。设置写入 `localStorage` 键 `xiyou.audio.mix`，下次启动恢复。静音为 master 目标 0，保留各分轨滑块值。

### 1.3 防爆音：Compressor 与 Limiter

串联在 `masterGain` 之后：

| 节点 | 参数 | 作用 |
|---|---|---|
| masterComp（DynamicsCompressor） | threshold **−6 dB**，ratio **12**，knee 3 dB，attack 0.003 s，release 0.18 s | 圣经/任务指定参数。压住弹幕密集时的叠加峰值 |
| masterLimiter（DynamicsCompressor 作砖墙） | threshold −1.0 dB，ratio 20，knee 0，attack 0.001 s，release 0.08 s | 最终天花板，保证输出不超过约 −1 dBFS，杜绝削波爆音 |

补充规则：

- 每个一次性 voice 的包络起点必须从 0 以 ≥2 ms 线性爬升，终点在停止前 ≥8 ms 收到 0，禁止硬切。
- 循环音（蓄力、激光、环境）停止时用 40–80 ms 指数释放。
- 同一帧内若新建 voice 超过 24 个，按优先级丢弃最低优先级（见 §3.0），并记录计数，不抛异常。
- `AudioContext` 必须在首次用户手势（点击 / 按键 / 手柄按键）中 `resume()`，之前的触发排队丢弃，不报错。对应验收红线 12「零报错」。

### 1.4 动态 Ducking 与滤波规则

| 规则 ID | 触发 | 目标 | 动作 | 恢复 |
|---|---|---|---|---|
| DUCK_BOMB | 保险大招开始（`BOMB_START`） | bgmDuck | 在 60 ms 内降到 **−8 dB**（线性 ×0.398），保持到大招开始后 **2.5 s** | 随后 400 ms 回到 0 dB |
| DUCK_BOMB_AMB | 同上 | ambDuck | 降到 −6 dB，保持 2.5 s | 400 ms 恢复 |
| DUCK_BOSS_ROAR | 阶段变形咆哮开始 | bgmDuck | 降到 −5 dB，保持变形时长（P2 为 1.8 s，P3 为 2.2 s） | 300 ms 恢复，同时切入下一阶段 BGM |
| DUCK_PLAYER_HIT | 主角中弹 | bgmDuck | 降到 −4 dB，保持 0.35 s | 250 ms 恢复 |
| DUCK_ORB | 吃灵珠（仅 Lv 提升时） | bgmDuck | 降到 −2 dB，保持 0.18 s | 150 ms 恢复 |
| FILT_HITSTOP_MELEE | 近战命中顿帧 | sfxFilter + bgmFilter | 低通从 20000 Hz 在 8 ms 内扫到 **1800 Hz**，保持 **45 ms** | 90 ms 回到 20000 Hz |
| FILT_ARMOR_BREAK | Boss 破甲 | bgmFilter | 低通扫到 **900 Hz**，保持 **50 ms**（破甲顿帧上限） | 180 ms 恢复；同时 bgmDuck −3 dB 持续 0.4 s |
| FILT_SLOWMO_KILL | Boss 击杀 0.6 s 慢动作 | bgmFilter + sfxFilter | 低通扫到 1200 Hz，持续 0.6 s | 250 ms 恢复后进入 VICTORY |
| DUCK_PAUSE | 暂停菜单打开 | bgmDuck + ambDuck | 降到 −10 dB，bgmFilter 到 2500 Hz | 关闭暂停后 200 ms 恢复 |
| DUCK_UI_RESULT | 进入结算 | bgm | 战斗 BGM 在 600 ms 内淡出，再起 VICTORY 或 DEFEAT | — |

Duck 曲线写法：`cancelScheduledValues(now)` → `setValueAtTime(current, now)` → `linearRampToValueAtTime(ducked, now+attack)` → `setValueAtTime(ducked, now+holdEnd)` → `linearRampToValueAtTime(1, now+holdEnd+release)`。重复触发时以「更深者优先，保持时间取更晚结束者」，不要叠加成静音。

### 1.5 空间化

- 3D 战斗音效用 `PannerNode`，`panningModel = "equalpower"`，`distanceModel = "inverse"`，`refDistance = 8`，`maxDistance = 140`，`rolloffFactor = 1.1`。
- 听者固定在摄像机，`listener.position` 每帧跟随相机；前方为相机朝向。
- 主角自身音效（普攻、蓄力、近战、擦弹、中弹）不做距离衰减，声像居中，左右偏移不超过 ±0.15。
- UI 音不进 Panner。
- Boss 预警音：声像跟随 Boss 或预警走廊方向，但增益不低于 −6 dB（相对该音效标称），保证画面外也能听见。

### 1.6 优先级（并发不足时的丢弃顺序，数字越大越优先保留）

| 优先级 | 类别 |
|---|---|
| 100 | 主角中弹、保险大招、Boss 变形、Boss 击杀 |
| 90 | 预警音（激光 / 冲锋 / 熔岩柱 / 灯笼鬼） |
| 80 | Boss 破甲、近战命中 |
| 60 | 蓄力释放、爆炸 |
| 40 | 擦弹、吃珠 |
| 20 | 普攻发射、敌机受击 |
| 10 | 环境点缀 |

---

## 2. 动态配乐分轨脚本（BGM States & Chinese Orchestration）

### 2.1 五声音阶频率表（Hz，A4 = 440）

调式定义（用于程序化旋律生成，旋律音只能取本表音级，经过音除外且不得落在强拍）：

- **D 羽调式**：宫 = B♭。音级 羽 D、宫 F、商 G、角 B♭、徵 C。色彩：苍茫、入山、宿命。
- **A 商调式**：宫 = G。音级 商 A、角 B、徵 D、羽 E、宫 G。色彩：行进、征战。
- **E 角调式**：宫 = C。音级 角 E、徵 G、羽 A、宫 C、商 D。色彩：清越、仙气，用于白龙马气质点缀与胜利尾声可选。
- **G 徵调式**：宫 = C。音级 徵 G、羽 A、宫 C、商 D、角 E。色彩：明亮、凯旋。
- **D 商调式**：宫 = C。音级 商 D、角 E、徵 G、羽 A、宫 C。色彩：刚烈。

| 音名 | 频率 Hz | 音名 | 频率 Hz | 音名 | 频率 Hz |
|---|---|---|---|---|---|
| C2 | 65.41 | C3 | 130.81 | C4 | 261.63 |
| D2 | 73.42 | D3 | 146.83 | D4 | 293.66 |
| E2 | 82.41 | E3 | 164.81 | E4 | 329.63 |
| F2 | 87.31 | F3 | 174.61 | F4 | 349.23 |
| G2 | 98.00 | G3 | 196.00 | G4 | 392.00 |
| A2 | 110.00 | A3 | 220.00 | A4 | 440.00 |
| B♭2 | 116.54 | B♭3 | 233.08 | B♭4 | 466.16 |
| B2 | 123.47 | B3 | 246.94 | B4 | 493.88 |
| C5 | 523.25 | D5 | 587.33 | E5 | 659.25 |
| F5 | 698.46 | G5 | 783.99 | A5 | 880.00 |
| B♭5 | 932.33 | C6 | 1046.50 | D6 | 1174.66 |

八度换算：频率 ×2 升八度，÷2 降八度。

### 2.2 Web Audio 合成实现要点（国风配器音色层）

所有乐器都是程序化合成配方。每个音符 = 若干节点，音符结束后 `disconnect`，进入对象池复用 `GainNode` / `BiquadFilterNode`。

#### 古筝 / 琵琶：Karplus-Strong 拨弦

- 用 `AudioBuffer` 长度 = `round(sampleRate / freq)`，填入白噪声（−1..1），作为延迟线初始激励。
- 反馈环：`DelayNode(delayTime = 1/freq)` → 一阶低通（两点平均，或 `lowpass` 截止 0.45×sampleRate 以下，古筝更亮用 6000–8000 Hz，琵琶更硬用 3500–5000 Hz）→ 反馈增益 **0.985（古筝，余韵长）/ 0.965（琵琶，衰减快）** → 回到 Delay。
- 拨片瞬态：额外 8 ms 高通噪声脉冲，增益为音符增益的 0.25。
- 古筝刮奏（花指）：同一音阶连续 6–10 个音，间隔 28–40 ms，每个音增益递减 8%。
- 琵琶轮指：同一音以 45 ms 间隔重复，增益交替 1.0 / 0.7，持续 0.4–1.2 s。
- 琵琶扫弦：三到四根弦在 12 ms 内先后触发，音程为五度 + 八度。
- 音符包络：attack 2 ms，自然衰减由反馈系数决定，最长 2.8 s 后强制 60 ms 淡出。

#### 唢呐：共振峰滤波锯齿波

- 振荡器 `sawtooth`，基频为目标音，叠加第二个 sawtooth 失谐 **+7 cents**，增益 0.6。
- 三个并联带通共振峰（唢呐鼻音）：
  - F1：1150 Hz，Q 6，增益 1.0
  - F2：2400 Hz，Q 8，增益 0.7
  - F3：3400 Hz，Q 7，增益 0.45
- 起音加 30–60 ms 的音高上滑（从低 80 cents 滑到目标），模拟哨片起吹。
- 颤音：LFO 5.5–6.5 Hz，深度 ±18 cents，音符开始 120 ms 后淡入。
- 包络：attack 25 ms，decay 80 ms，sustain 0.82，release 90 ms。
- 输出再过高通 300 Hz，去掉浑浊低频。

#### 箫 / 竹笛：正弦 + 气声

- 箫：`sine` 基频 + 二次谐波 sine 增益 0.12 + 带通噪声（中心频率 = 基频 × 2，Q 1.2，增益 0.06）。颤音 4.8 Hz，±12 cents，延迟 200 ms 淡入。attack 90 ms，release 180 ms。
- 竹笛：`triangle` + 噪声气声增益 0.10，高通 500 Hz。颤音 6 Hz，±20 cents。可加短促倚音（上方邻音 40 ms）。attack 18 ms，release 70 ms。

#### 战鼓 / 堂鼓：低频 Pitch-drop 正弦 + 噪声

- 鼓身：`sine`，频率从 **150 Hz 指数下降到 48 Hz**，时长 140 ms（战鼓）或从 190 Hz 降到 70 Hz，时长 90 ms（堂鼓）。
- 鼓皮噪声：白噪声 → bandpass 1800 Hz，Q 0.8，attack 1 ms，decay 45 ms，增益为鼓身的 0.35。
- 堂鼓边击：噪声 → highpass 3000 Hz，decay 25 ms。
- 包络：attack 2 ms，鼓身 decay 220 ms（战鼓）/ 120 ms（堂鼓）。
- 重击可叠一层 40 Hz sine，decay 400 ms，增益 0.5，只用于 Boss 段与变形。

#### 大锣 / 编钟：非谐金属

- 大锣：6 个 `sine` 分音，频率比 **1 : 1.47 : 1.81 : 2.09 : 2.56 : 3.14**，基频 110–160 Hz，各分音增益 1 / 0.7 / 0.55 / 0.4 / 0.3 / 0.2。整体缓慢下滑 −35 cents，时长 1.8 s。噪声冲击 15 ms。decay 2.2–3.5 s。
- 编钟：分音比 **1 : 2.0 : 2.76 : 3.4 : 4.2**，基频按旋律音，decay 1.6 s，attack 3 ms。双音编钟可在 0.18 s 后补一个大三度或纯五度的钟。

#### 低音铺底与妖气

- 低音弦：两个 `sawtooth`，相差 6 cents，lowpass 600 Hz，attack 400 ms。
- 妖云铺底：`sine` 低八度 + 缓慢 LFO 0.08 Hz 调制 lowpass 截止（300–900 Hz）。

### 2.3 九个（含胜负拆分）配乐状态

状态机 ID 必须与下表完全一致，供关卡脚本调用 `audio.setMusicState(id)`。

| 状态 ID | 场景 | BPM | 拍号 | 调式 | 情绪 | 主奏配器 | 循环长度 |
|---|---|---|---|---|---|---|---|
| `TITLE` | 标题界面 | 72 | 4/4 | D 羽 | 苍茫、史诗、留白 | 箫主旋律，古筝泛音与刮奏，远编钟，极轻堂鼓 | 16 小节（53.3 s） |
| `SELECT` | 3D 选人 | 96 | 4/4 | A 商 | 英气、待发 | 琵琶轮指与扫弦，竹笛短句，堂鼓稳定脉冲 | 8 小节（20.0 s） |
| `CRUISE_ENTRY` | 0:00–0:45 入山云海 | 104 | 4/4 | D 羽 | 壮阔、压迫渐起 | 古筝分解，箫长音，低音铺底，远处战鼓两小节一次 | 8 小节（18.5 s） |
| `SKIRMISH_CANYON` | 0:45–1:40 熔岩峡谷激战 | 138 | 4/4 | A 商 | 高速、街机激战 | 琵琶十六分音符驱动，战鼓密集，唢呐在第 5 小节后进入对句 | 8 小节（13.9 s） |
| `BOSS_INTRO` | 1:40–2:15 芭蕉祭坛 Boss 降临 | 84 | 4/4 | D 羽，低音持续 D | 仪式、降临、不祥 | 大锣，编钟，低音箫，战鼓由疏到密 | 一次性 35 s，末尾接 P1，不循环；若演出提前结束则小节对齐切入 P1 |
| `BOSS_P1` | 大力王战身 HP 100%–65% | 126 | 4/4 | D 商 | 威压、重甲对峙 | 战鼓 + 琵琶扫弦，唢呐短促号角动机 | 8 小节（15.2 s） |
| `BOSS_P2` | 烈焰魔尊 HP 65%–30% | 150 | 4/4 | A 商，偶用降二级色彩音 B♭ 作经过 | 狂烈、火焰螺旋 | 唢呐主奏，战鼓加花，琵琶轮指，大锣重拍 | 8 小节（12.8 s） |
| `BOSS_P3` | 太古白牛真身 HP 30%–0% | 168 | 4/4 | D 羽，旋律压在低音区，副旋律高八度 | 太古、狂暴、终局 | 唢呐长啸，双层战鼓，大锣，编钟不协和叠置，低音轰鸣 | 8 小节（11.4 s） |
| `BOMB_STINGER` | 保险大招覆盖音轨 | 跟随当前 BGM，不改速度 | 4/4 | 当前调式的主和弦五声叠置 | 爆发、清屏、无敌 | 大锣 + 角色专属爆发层（§3.9） | 固定 2.5 s，不循环 |
| `VICTORY` | 通关结算 | 92 | 4/4 | G 徵 | 凯旋、金光 | 唢呐凯旋句，古筝上行刮奏，编钟，堂鼓收束 | 一次性 12 s，尾音保持最后编钟 |
| `DEFEAT` | 阵亡结算 | 60 | 4/4 | D 羽 | 沉落、不甘 | 箫下行，大锣轻击，低音铺底 | 一次性 8 s |

说明：任务列出的 9 个状态把 `VICTORY` / `DEFEAT` 计为结算一类；实现上拆成两个 ID，二者都要有。

#### 各状态分轨细节

**TITLE（72 BPM，D 羽）**
- 轨 1 箫：主旋律音区 D4–A5，每句 4 小节，句尾落羽音 D。
- 轨 2 古筝：每小节第 1 拍分解和弦 D3–A3–D4，第 3 拍泛音；每 4 小节一次上行刮奏。
- 轨 3 编钟：每 8 小节第 1 拍一击 D3。
- 轨 4 堂鼓：极轻，仅第 8、16 小节末两击，增益为战斗鼓的 0.25。
- 环境：高空风，ambient 总线。

**SELECT（96 BPM，A 商）**
- 轨 1 琵琶：十六分音符分解，重音在每拍。
- 轨 2 竹笛：2 小节一句的短动机，回应琵琶。
- 轨 3 堂鼓：四分音符脉冲。
- 切换角色时叠加 `UI_CHAR_SWITCH`，不重启音乐，只在下一拍触发角色音色点缀：悟空加一声古筝高音刮奏；八戒加一击堂鼓；沙僧加一记编钟；白龙马加一段竹笛倚音。

**CRUISE_ENTRY（104 BPM，D 羽，0:00–0:45）**
- 轨 1 古筝：八分音符流动分解。
- 轨 2 箫：长音铺陈，4 小节换一口气。
- 轨 3 低音：D2 持续。
- 轨 4 战鼓：每 2 小节末一击。
- 0:30 起战鼓改为每小节一击，预示峡谷，不切状态。

**SKIRMISH_CANYON（138 BPM，A 商，0:45–1:40）**
- 轨 1 琵琶：十六分音符驱动音型，A3–D4–E4–G4 循环变奏。
- 轨 2 战鼓：底鼓在 1、3 拍，堂鼓加花在反拍。
- 轨 3 唢呐：从本段第 5 小节（约关卡 0:54）进入，吹 2 小节动机后休止 2 小节。
- 轨 4 低音：A2 八分音符根音。

**BOSS_INTRO（84 BPM，D 羽，1:40–2:15）**
- 一次性。开头大锣一击 + 1.2 s 留白。
- 编钟以 D3、F3、C4 缓慢敲击。
- 低音箫吹下行句。
- 战鼓从每小节 1 击加密到每拍 1 击，最后 2 小节滚奏，滚奏结束点对准 Boss 血条出现帧。
- 若玩家提前进入战斗判定，允许在最近小节线 crossfade 到 `BOSS_P1`。

**BOSS_P1（126 BPM，D 商）**
- 唢呐号角动机：D4–G4–A4，短促。
- 琵琶扫弦在第 2、4 拍。
- 战鼓厚重，重击叠 40 Hz。
- 肩甲被破坏时不切歌，只触发 FILT_ARMOR_BREAK。

**BOSS_P2（150 BPM，A 商）**
- 变形 1.8 s 内旧轨淡出，新轨从第 1 拍进入。
- 唢呐主奏，旋律更密，八分与十六分交替。
- 莲花螺旋弹幕期间，琵琶轮指与弹幕旋转同向加密（每 2 小节一次轮指）。
- 大锣在每 4 小节第 1 拍。

**BOSS_P3（168 BPM，D 羽）**
- 变形 2.2 s 咆哮覆盖后，从仰拍环绕战开始的第 1 拍进入。
- 低音 D1/D2 轰鸣。
- 唢呐长啸，句尾下滑。
- 双层战鼓：一层四分，一层十六分滚奏。
- HP < 10% 陨星雨：不换状态，战鼓滚奏增益 +3 dB，唢呐提高八度，直到击杀。

**BOMB_STINGER（2.5 s）**
- 不是替换 BGM，而是覆盖层：BGM 继续播放但被 DUCK_BOMB 压低 −8 dB。
- 0.00 s：大锣 + 角色专属起手。
- 0.15–2.10 s：角色专属持续层。
- 2.10–2.50 s：收束，给 BGM 恢复让位。
- 若大招期间 Boss 变形，变形音乐切换推迟到 stinger 结束后的下一个小节线。

**VICTORY（92 BPM，G 徵，12 s）**
- 击杀慢动作 0.6 s 结束后 200 ms 起。
- 唢呐上行：G4–A4–C5–D5–G5。
- 古筝刮奏，编钟 G4，堂鼓收在最后一拍。

**DEFEAT（60 BPM，D 羽，8 s）**
- 箫下行：A4–G4–F4–D4。
- 大锣轻击一次，低音铺底淡出。

### 2.4 无缝切段规则

| 切换 | 对齐 | Crossfade | 备注 |
|---|---|---|---|
| TITLE → SELECT | 立即，淡出淡入 | 800 ms 等功率 | 菜单切换，不要求小节 |
| SELECT → CRUISE_ENTRY | 下一小节线 | 600 ms 等功率 | 出战确认后等到 SELECT 当前小节结束 |
| CRUISE_ENTRY → SKIRMISH_CANYON | 关卡 0:45 之后的**下一个小节线** | 1 小节（138 BPM 下约 1.74 s，按**目标**速度的 1 小节） | 等功率：`out = cos(t·π/2)`，`in = sin(t·π/2)` |
| SKIRMISH_CANYON → BOSS_INTRO | 关卡 1:40 之后的下一个小节线 | 1 小节 | |
| BOSS_INTRO → BOSS_P1 | Boss 可攻击帧所在的下一个拍点，优先小节线 | 400 ms | 降临演出结束即开战 |
| BOSS_P1 → BOSS_P2 | 变形 1.8 s 结束点对齐新段第 1 拍 | 变形期间旧段 1.8 s 淡出 | 新段从变形结束瞬间的第 1 拍开始 |
| BOSS_P2 → BOSS_P3 | 变形 2.2 s 结束点对齐新段第 1 拍 | 变形期间旧段 2.2 s 淡出 | |
| 任意战斗 → BOMB_STINGER | 立即叠加 | 无交叉，BGM 只 duck | 见 DUCK_BOMB |
| 任意 → VICTORY / DEFEAT | 慢动作或阵亡演出结束后 | 旧段 600 ms 淡出，新段 200 ms 淡入 | |
| 重开 / 切角 | 立即 | 300 ms 淡出到静音，再起目标状态 | 必须清掉所有已调度音符，防止状态残留（红线 12） |

等功率交叉淡化实现：对 outgoing 与 incoming 各建一个 `GainNode`，用 `setValueCurveAtTime` 写入 64 点 cos/sin 曲线。

速度不同的两段，交叉期间各自保持自己的 BPM，不做速度渐变，避免拨弦音高被拉伸。

小节调度器维护 `nextBarTime`。请求切段时若距离下一小节线 < 80 ms，则顺延到再下一小节线，避免来不及调度。

---

## 3. 全套战斗与交互 SFX 触发规格表

### 3.0 通用约定

- **事件 ID** 为代码内唯一字符串，战斗逻辑只发事件，不直接碰音频节点。
- **音高随机抖动**：每次触发将基准频率乘以 `2^(cents/1200)`，cents 在表中给定范围内均匀随机。用于防止连射听觉疲劳。
- **Polyphony cap**：同一事件 ID 同时存活的 voice 上限。达到上限时，偷取最早开始的 voice（先 8 ms 淡出再复用），预警、中弹、大招除外——它们达到上限则丢弃新触发。
- **Throttle ms**：同一事件 ID 两次成功触发的最小间隔。间隔内的请求直接丢弃。
- **时长**：从触发到 voice 增益归零。
- 噪声源统一使用预生成的 2 s 白噪声 `AudioBuffer` 循环切片，随机起始偏移，避免每次分配。
- ADSR 写作 `A/D/S/R`，单位 ms，S 为 sustain 电平 0–1。一次性音若无 sustain，写 `A/D/—/R`。

### 3.1 四主角差异化普攻

| 事件 ID | 角色 / 内容 | 合成配方 | 时长 | 音高抖动 | 并发上限 | 节流 |
|---|---|---|---|---|---|---|
| `SFX_SHOT_WUKONG` | 悟空·金箍气刃，11 发/s | ① `triangle` 1480 Hz，下滑到 980 Hz，时长 70 ms，增益 0.22。② 金属泛音 `sine` 2960 Hz，decay 40 ms，增益 0.08。③ 气刃噪声：highpass 4000 Hz，decay 35 ms，增益 0.06。带通 1200–5000 Hz。ADSR 2/60/—/20 | 90 ms | ±45 cents | 6 | 70 ms |
| `SFX_SHOT_BAJIE` | 八戒·重火雷，6.5 发/s，带溅射 | ① `sine` 180 Hz → 70 Hz，时长 110 ms，增益 0.38。② 噪声 bandpass 900 Hz Q 1.2，decay 90 ms，增益 0.22。③ 紫电 `square` 2200 Hz，经 highpass 1800 Hz，衰减 30 ms，增益 0.05。ADSR 3/100/—/30 | 140 ms | ±30 cents | 4 | 120 ms |
| `SFX_SHOT_SHASENG` | 沙僧·青金激光梭形弹，9 发/s | ① `sawtooth` 880 Hz，经 bandpass 1800 Hz Q 4，下滑到 660 Hz，时长 80 ms，增益 0.18。② `sine` 1760 Hz，decay 50 ms，增益 0.10。③ 高频「激光」sine 3520 Hz，decay 25 ms，增益 0.04。ADSR 1/70/—/15 | 95 ms | ±25 cents | 5 | 85 ms |
| `SFX_SHOT_BAILONG` | 白龙马·银蓝飞剑，10 发/s | ① Karplus-Strong 短拨弦，基频 1240 Hz，反馈 0.94，增益 0.20。② 剑鸣 `sine` 2480 Hz + 3720 Hz，decay 60 ms，增益 0.07。③ 冰晶噪声 highpass 6000 Hz，decay 30 ms，增益 0.05。ADSR 2/55/—/25 | 100 ms | ±55 cents | 6 | 75 ms |
| `SFX_SHOT_WUKONG_CLONE` | 毫毛分身追踪小金针，4 发/s | 悟空普攻配方，频率 ×1.5，增益 ×0.45，声像随左右分身 ±0.35 | 70 ms | ±60 cents | 4 | 110 ms |
| `SFX_SHOT_BAJIE_MINE` | 天河水雷抛射雷球，1.5 发/s | 八戒普攻低频部分，频率 ×0.8，加 40 ms 水泡 `sine` 420→260 Hz，增益 ×0.7 | 180 ms | ±35 cents | 3 | 300 ms |
| `SFX_SHOT_SHASENG_BEAD` | 念珠阵青色细激光 | 沙僧普攻配方，bandpass 中心改为 2600 Hz，增益 ×0.5 | 80 ms | ±20 cents | 3 | 100 ms |
| `SFX_SHOT_BAILONG_DRAGON` | 双龙冰晶弹，3.5 发/s | 白龙马普攻配方，频率 ×0.85，加噪声 bandpass 5000 Hz，增益 ×0.55 | 110 ms | ±50 cents | 3 | 140 ms |

普攻命中不另播独立爆炸，叠一层轻受击 `SFX_ENEMY_HIT`，其节流见 §3.5。

### 3.2 蓄力循环与释放

| 事件 ID | 触发 | 合成配方 | 时长 | 音高抖动 | 并发上限 | 节流 |
|---|---|---|---|---|---|---|
| `SFX_CHARGE_LOOP` | 按住普攻，从按下起循环，直到松手或释放 | 双层：① `sawtooth` 基频 **110 Hz**，lowpass 从 400 Hz 随蓄力时间升到 2400 Hz。② `sine` 高八度。LFO 振幅调制 7 Hz，深度 0.25。**音高爬升**：0–0.45 s 保持 110 Hz；**0.45 s（Lv1）** 在 40 ms 内升到 **146.83 Hz（D3）** 并触发 `SFX_CHARGE_LV1`；0.45–1.1 s 缓慢升到 164.81 Hz；**1.1 s（Lv2）** 在 40 ms 内升到 **220 Hz（A3）** 并触发 `SFX_CHARGE_LV2`；之后保持，叠加 5.5 Hz 颤音表示满蓄。循环增益 0.16，满蓄 0.22 | 循环，松手后 60 ms 释放 | 无（循环音不抖，避免音高漂移） | 1 | 不可重叠，重复按下忽略 |
| `SFX_CHARGE_LV1` | 蓄力到达 0.45 s | 编钟式双分音 sine 587.33 Hz + 1174.66 Hz，decay 180 ms，增益 0.18 | 200 ms | ±10 cents | 1 | 400 ms |
| `SFX_CHARGE_LV2` | 蓄力到达 1.1 s | 编钟 880 Hz + 1320 Hz + 1760 Hz，decay 260 ms，增益 0.22，并给循环层加一层 highpass 噪声闪光 40 ms | 280 ms | ±10 cents | 1 | 600 ms |
| `SFX_CHARGE_RELEASE_WUKONG` | 悟空蓄力释放（法天象地） | Lv1：`sawtooth` 220→90 Hz 贯穿呼啸 500 ms + 金属 sine 1800 Hz。Lv2：三连，间隔 90 ms，每次叠加低频 55 Hz 冲击，总长 700 ms。增益 0.42 | Lv1 520 ms / Lv2 760 ms | ±15 cents | 2 | 200 ms |
| `SFX_CHARGE_RELEASE_BAJIE` | 八戒蓄力释放（天蓬裂地斩） | 宽频噪声 bandpass 扫频 300→1800 Hz，叠 `sine` 90→45 Hz，紫电 square 碎裂。Lv2 双浪：第二次延迟 160 ms，增益 0.9 倍。增益 0.46 | Lv1 600 ms / Lv2 820 ms | ±20 cents | 2 | 200 ms |
| `SFX_CHARGE_RELEASE_SHASENG` | 沙僧蓄力释放（流沙聚能炮，持续 1.2 s） | 起手 80 ms 上行 sine 300→1200 Hz，随后持续激光：`sawtooth` 140 Hz + bandpass 900 Hz Q 5，幅度 LFO 18 Hz，持续 1.2 s，尾部 120 ms 释放。增益 0.36 | 1320 ms | ±8 cents | 1 | 300 ms |
| `SFX_CHARGE_RELEASE_BAILONG` | 白龙马蓄力释放（万剑归宗） | 锁定阶段不发此音。松手后 8–16 条剑光：每条一个短 Karplus-Strong（基频 980–1560 Hz 随机），间隔 35 ms，外加龙吟 `sine` 滑音 400→700 Hz。增益 0.34 | 700 ms | 每条剑 ±70 cents | 2 | 250 ms |
| `SFX_CHARGE_CANCEL` | 蓄力中被中弹或松开但未达 Lv1 | 循环音 50 ms 淡出，加一声下行 sine 400→200 Hz，增益 0.08 | 120 ms | ±20 cents | 1 | 150 ms |

角色音色差异：`SFX_CHARGE_LOOP` 共用骨架，但滤波与叠层按角色改：

| 角色 | 循环层差异 |
|---|---|
| 悟空 | lowpass 偏亮，叠 sine 金属泛音 1760 Hz，增益 0.04 |
| 八戒 | 叠紫电碎噪 highpass 3000 Hz，增益随蓄力从 0 到 0.06 |
| 沙僧 | bandpass 共振更窄 Q 6，中心 1400 Hz，音色更「激光」 |
| 白龙马 | 叠冰晶 highpass 7000 Hz 细噪声，增益 0.03，基频改为 123.47 Hz（B2） |

### 3.3 近战斩击与命中顿帧

近战 CD 0.8 s，因此挥击音节流 800 ms。命中音可在挥击后 0–200 ms 内触发。

| 事件 ID | 内容 | 合成配方 | 时长 | 音高抖动 | 并发上限 | 节流 |
|---|---|---|---|---|---|---|
| `SFX_MELEE_WUKONG` | 如意横扫，8 m 金箍棒 180° 弧 | 挥空风声：噪声 bandpass 从 800 Hz 扫到 2400 Hz，时长 180 ms，增益 0.20。金属杆鸣：Karplus-Strong 330 Hz，反馈 0.97，增益 0.16 | 240 ms | ±30 cents | 1 | 800 ms |
| `SFX_MELEE_BAJIE` | 倒打一钯，120° 紫金震荡波 | 重风声 bandpass 400→1200 Hz，时长 220 ms，增益 0.26。低频 `sine` 120→60 Hz，增益 0.22。紫电尾 highpass 2500 Hz，60 ms | 300 ms | ±25 cents | 1 | 800 ms |
| `SFX_MELEE_SHASENG` | 月牙旋风，360°，0.35 s | 旋转风声：噪声 bandpass 1000 Hz，Q 2，幅度 LFO 14 Hz，持续 350 ms，增益 0.22。杖鸣 triangle 520 Hz | 400 ms | ±20 cents | 1 | 800 ms |
| `SFX_MELEE_BAILONG` | 龙尾剑弧，突进 6 m | 双剑交叉：两次 highpass 噪声「唰」，间隔 45 ms，中心从 3000 Hz 扫到 6000 Hz，增益 0.18。龙吟 sine 500→760 Hz，增益 0.10 | 260 ms | ±35 cents | 1 | 800 ms |
| `SFX_MELEE_HIT` | 近战命中，触发 45 ms 顿帧 | 重击：`sine` 140→50 Hz，decay 160 ms，增益 0.50。冲击噪声 bandpass 1500 Hz，decay 70 ms，增益 0.30。金属 clang：非谐 sine 比 1 : 1.47 : 2.09，基频 620 Hz，decay 180 ms，增益 0.16。同时执行 FILT_HITSTOP_MELEE | 220 ms | ±20 cents | 2 | 120 ms |
| `SFX_MELEE_HIT_BOSSPART` | 近战命中 Boss 部位（八戒 1.5x 破甲） | `SFX_MELEE_HIT` 之上叠一层赤铜碎裂：噪声 highpass 2000 Hz，颗粒化 6 个 12 ms 脉冲，间隔 18 ms，增益 0.18 | 320 ms | ±15 cents | 2 | 150 ms |
| `SFX_MELEE_CLEAR_BULLET` | 近战削弹，每清除一簇弹幕 | 细碎玻璃/弹珠：3 个 sine 3200 / 4100 / 5300 Hz，各 25 ms，间隔 12 ms，增益 0.08 | 90 ms | ±80 cents | 3 | 60 ms |

### 3.4 擦弹（Graze）

| 事件 ID | 内容 | 合成配方 | 时长 | 音高抖动 | 并发上限 | 节流 |
|---|---|---|---|---|---|---|
| `SFX_GRAZE` | 敌弹进入 1.8 m 擦弹圈，迸发金色火花，蓄力 +12% | 金属脆响：`sine` 基准 **2400 Hz** + `sine` 3600 Hz（增益 0.4 倍）+ highpass 噪声 2 ms 点击。ADSR 1/35/—/15。增益 0.14。**连击升调**：连击计数在 0.8 s 内未中断则 +1，每级音高 × `2^(1/12)`（升一个半音），最高 +12 级后保持；超过 0.8 s 无新擦弹则计数归零 | 55 ms | ±15 cents（在连击升调之后再抖） | 4 | 45 ms |
| `SFX_GRAZE_CHAIN_MILESTONE` | 擦弹连击达到 8 / 16 / 32 | 在当次擦弹上叠五声音阶上行双音（当前 BGM 调式的第 1、3 音级），增益 0.10 | 160 ms | 无 | 1 | 300 ms |
| `SFX_DODGE` | 闪避翻滚，0.22 s 无敌 | 噪声 bandpass 600→2000 Hz 的短促气流，时长 180 ms，增益 0.16。若翻滚期间发生擦弹，擦弹音照常 | 200 ms | ±40 cents | 2 | 900 ms（对齐闪避 CD） |

### 3.5 敌机受击、小怪爆裂、重型炮台爆炸

| 事件 ID | 内容 | 合成配方 | 时长 | 音高抖动 | 并发上限 | 节流 |
|---|---|---|---|---|---|---|
| `SFX_ENEMY_HIT` | 敌机受击闪白 | 短噪声 bandpass 2200 Hz Q 1.5，decay 40 ms，增益 0.10。叠 sine 900 Hz，decay 30 ms，增益 0.05 | 50 ms | ±70 cents | 6 | 40 ms |
| `SFX_KILL_FIRE_CROW` | 火鸦斥候爆裂，化作水墨火星，HP 40 | 轻爆：噪声 bandpass 1800 Hz，decay 120 ms，增益 0.18。火星噼啪：4 个 highpass 脉冲，随机间隔 15–30 ms，增益 0.06。低频 sine 200→90 Hz，增益 0.12 | 220 ms | ±60 cents | 5 | 50 ms |
| `SFX_KILL_BULL_SOLDIER` | 焦岩牛头兵击破，HP 180 | 中爆：sine 130→55 Hz，decay 240 ms，增益 0.28。噪声 lowpass 2500 Hz，decay 200 ms，增益 0.22。碎岩颗粒 5 个，增益 0.08 | 320 ms | ±40 cents | 4 | 80 ms |
| `SFX_KILL_FURNACE` | 炼丹火炉精击破，HP 460，重型炮台 | 重爆：sine 90→38 Hz，decay 500 ms，增益 0.46。噪声 lowpass 从 4000 Hz 扫到 400 Hz，decay 600 ms，增益 0.32。青铜共鸣：非谐分音基频 180 Hz，比 1 : 1.47 : 2.09，decay 700 ms，增益 0.14。二次爆 180 ms 后一次较小爆炸，增益 0.5 倍 | 900 ms | ±25 cents | 3 | 150 ms |
| `SFX_KILL_LANTERN` | 业火灯笼鬼击破，HP 140 | 纸灯破裂：噪声 highpass 3500 Hz，decay 80 ms，增益 0.16。火焰「噗」：lowpass 噪声 120 ms，增益 0.14。下行 sine 700→300 Hz，增益 0.08 | 240 ms | ±50 cents | 4 | 70 ms |
| `SFX_EXPLOSION_HEAVY` | 通用重型爆炸（熔岩泉喷发命中场景、连锁爆） | 同火炉精，去掉青铜共鸣，加 40 Hz 尾音 400 ms | 800 ms | ±20 cents | 3 | 120 ms |

### 3.6 Boss 破甲

| 事件 ID | 内容 | 合成配方 | 时长 | 音高抖动 | 并发上限 | 节流 |
|---|---|---|---|---|---|---|
| `SFX_BOSS_ARMOR_BREAK_L` | 左侧赤铜兽首肩甲碎裂，+10000 分 | ① 冲击 sine 110→42 Hz，decay 280 ms，增益 0.48。② 赤铜碎裂：8 个噪声颗粒，highpass 1800 Hz，每个 15 ms，间隔 20–35 ms 随机，增益 0.22。③ 金属锣式非谐尾音，基频 240 Hz，decay 900 ms，增益 0.16。④ 声像 **−0.6**。触发 FILT_ARMOR_BREAK | 1000 ms | ±12 cents | 1 | 500 ms |
| `SFX_BOSS_ARMOR_BREAK_R` | 右侧赤铜兽首肩甲碎裂 | 同左，声像 **+0.6**，碎裂颗粒基调频率 ×1.06 以便左右可辨 | 1000 ms | ±12 cents | 1 | 500 ms |
| `SFX_BOSS_ARMOR_CRACK` | 肩甲受击但未破（裂纹阶段，建议在部位 HP 50% 播一次） | 单次铜裂：highpass 噪声 40 ms + sine 480 Hz，增益 0.14，声像按左右 | 180 ms | ±30 cents | 2 | 200 ms |

### 3.7 灵珠、升级、中弹

| 事件 ID | 内容 | 合成配方 | 时长 | 音高抖动 | 并发上限 | 节流 |
|---|---|---|---|---|---|---|
| `SFX_ORB_PICKUP` | 吃法宝灵珠，火力 +1 级 | **五声音阶上行琶音**，取当前 BGM 调式。4 个音，间隔 45 ms，每个为编钟式 sine + 二次分音。火力升到 Lv2 从调式第 1 音起；升到 Lv3 从第 2 音起；升到 Lv4 从第 3 音起。示例（A 商）：Lv2 = A5–B5–D6–E6；Lv3 = B5–D6–E6–G6；Lv4 = D6–E6–G6–A6。增益 0.20。触发 DUCK_ORB | 320 ms | 无（音阶必须准） | 2 | 80 ms |
| `SFX_ORB_MAX` | 满级再拾取，+5000 分 | 上行琶音 6 音到高八度，末尾加古筝刮奏 120 ms，增益 0.24 | 520 ms | 无 | 1 | 150 ms |
| `SFX_ORB_DROP` | 中弹后掉落可回收灵珠 | 下行两音 sine 880→660 Hz，间隔 60 ms，增益 0.10 | 180 ms | ±15 cents | 2 | 200 ms |
| `SFX_ORB_RECOVER` | 回收掉落的灵珠，恢复火力 | 上行两音 660→880 Hz，再接 `SFX_ORB_PICKUP` 的较短版（3 音） | 280 ms | 无 | 2 | 100 ms |
| `SFX_PLAYER_HIT` | 主角中弹警报 | ① 警报双音：`square` 经 lowpass 2000 Hz，**740 Hz** 80 ms 接 **554 Hz** 120 ms，增益 0.22。② 受击闷响 sine 160→60 Hz，decay 180 ms，增益 0.36。③ 短噪声 burst 60 ms。触发 DUCK_PLAYER_HIT。中弹后 1.0 s 内若再次中弹（若有无敌保护则不会），不重复警报前半，只播闷响 | 420 ms | ±8 cents | 1 | 250 ms |
| `SFX_PLAYER_SHIELD_TIANPENG` | 八戒被动「天蓬护体」抵挡致命弹幕，每 45 s | 紫雷震退：噪声 bandpass 1200 Hz 爆开 + sine 70 Hz，再接上行 sine 300→600 Hz，增益 0.34 | 500 ms | ±10 cents | 1 | 1000 ms |
| `SFX_PLAYER_DEATH` | 主角阵亡 | 下行锣：大锣基频 130 Hz，整体下滑 −200 cents，decay 1.6 s，叠低频 50 Hz，增益 0.40。随后进入 DEFEAT | 1700 ms | 无 | 1 | 2000 ms |

### 3.8 预警音（必须提前，音尾对准出手帧）

| 事件 ID | 内容 | 提前量 | 合成配方 | 时长 | 音高抖动 | 并发上限 | 节流 |
|---|---|---|---|---|---|---|---|
| `SFX_WARN_LANTERN` | 业火灯笼鬼锁定后红光预警，随后高速 3 连火针 | **0.7 s** | 三段上行脉冲 sine 1200 / 1500 / 1900 Hz，每段 90 ms，间隔 140 ms，最后 120 ms 持续高频 2400 Hz 细音直到出手。增益 0.16，声像跟随灯笼 | 700 ms | ±10 cents | 3 | 200 ms |
| `SFX_WARN_FURNACE_LASER` | 炼丹火炉精红线预警延迟激光 | **0.8 s** | 激光充电：`sawtooth` 从 300 Hz 线性升到 1400 Hz，bandpass 跟随，Q 5，持续 0.8 s，末 80 ms 增益上扬 30% 提示即将发射。增益 0.15 | 800 ms | ±8 cents | 2 | 300 ms |
| `SFX_WARN_BOSS_CHARGE` | P1 赤炎冲锋，红光走廊预警 | **0.8 s** | 低吼式 `sawtooth` 80 Hz，lowpass 500 Hz，叠战鼓两击（0.0 s 与 0.4 s），最后 150 ms 噪声上扫。增益 0.26 | 800 ms | ±6 cents | 1 | 600 ms |
| `SFX_WARN_BOSS_LASER` | Boss 激光预警（P2 双角与战旗扫射粗激光的红线阶段） | **0.9 s** | 双音拍频：sine 1600 Hz 与 1640 Hz 同时发声产生 40 Hz 拍频，音量以 6 Hz 脉冲闪烁，与红线闪烁同步，持续 0.9 s。增益 0.18 | 900 ms | ±5 cents | 2 | 400 ms |
| `SFX_WARN_LAVA_PILLAR` | P2 垂直熔岩柱，红光柱预警 | **1.0 s** | 地下轰鸣：噪声 lowpass 200 Hz，增益从 0.04 升到 0.20，持续 1.0 s。叠 4 次低频 sine 60 Hz 脉冲，间隔 250 ms，逐次更响。出手瞬间切 `SFX_LAVA_PILLAR_ERUPT` | 1000 ms | ±5 cents | 4（四道柱可同时预警，声像按柱位置） | 200 ms |
| `SFX_LAVA_PILLAR_ERUPT` | 熔岩柱喷发 | 出手帧 | 噪声 lowpass 爆发 + sine 70→35 Hz，火焰持续 600 ms 的 bandpass 噪声 800 Hz | 800 ms | ±20 cents | 4 | 150 ms |
| `SFX_BOSS_LASER_FIRE` | 激光实际射出 | 出手帧 | 持续锯齿 180 Hz + 高通噪声，按激光存在时长循环，结束 80 ms 释放 | 跟随激光 | ±8 cents | 3 | 100 ms |
| `SFX_WARN_METEOR` | P3 HP < 10% 终末陨星雨落点预警 | **0.8 s** | 高空呼啸：噪声 bandpass 从 3000 Hz 降到 700 Hz，持续 0.8 s，增益 0.14 | 800 ms | ±30 cents | 4 | 120 ms |

预警音优先级 90，不得被普攻或爆炸偷取 voice。

### 3.9 牛魔王三阶段变形咆哮

| 事件 ID | 内容 | 合成配方 | 时长 | 音高抖动 | 并发上限 | 节流 |
|---|---|---|---|---|---|---|
| `SFX_BOSS_INTRO_ROAR` | 1:40 芭蕉祭坛降临咆哮 | 牛吼：`sawtooth` 70 Hz，降到 55 Hz，经共振峰 bandpass 400 Hz Q 3 与 900 Hz Q 4，加 28 Hz 粗糙振幅调制（喉音）。前 200 ms 起吼，中段保持，尾部 400 ms 下落。叠大锣。增益 0.46。触发 DUCK_BOSS_ROAR（按 1.6 s 保持） | 1600 ms | ±4 cents | 1 | 3000 ms |
| `SFX_BOSS_TRANSFORM_P2` | P1→P2 烈焰魔尊变形，演出 1.8 s | 0.00–0.35 s：怒吼，配方同降临但基频 62 Hz，更粗。0.35–0.90 s：残甲震碎，连续赤铜碎裂颗粒 12 个。0.90–1.50 s：6 面战旗展开，6 次布幡「呼」噪声，间隔 80 ms，声像从 −0.7 扫到 +0.7。1.50–1.80 s：双角暴涨，上行 sine 200→520 Hz 带失真（WaveShaper 软削波），接火焰噪声。增益 0.50。BGM 在 1.8 s 末切入 BOSS_P2 | **1800 ms** | ±4 cents | 1 | 5000 ms |
| `SFX_BOSS_TRANSFORM_P3` | P2→P3 太古白牛真身，演出 2.2 s | 0.00–0.50 s：火山剧震，40 Hz sine + 低频噪声，增益渐强。0.50–1.30 s：巨大牛吼，基频 **48 Hz**，共振峰 280 Hz 与 700 Hz，时长更长，带 22 Hz 喉音调制。1.30–1.90 s：水墨显形，反向噪声 swell（增益由小到大再切开）+ 编钟低音 D2。1.90–2.20 s：灼金双目亮起，高频 sine 1800 Hz 短闪 + 赤雷 crackle 噪声。增益 0.55。BGM 在 2.2 s 末切入 BOSS_P3 | **2200 ms** | ±3 cents | 1 | 5000 ms |
| `SFX_BOSS_P3_BREATH` | P3 中路焚天火龙吐息 | 起手吸气 300 ms（反向噪声），随后火焰喷射循环：噪声 bandpass 700 Hz Q 0.7 + 低频 60 Hz，持续按招式时长，尾 200 ms 释放。增益 0.38 | 跟随招式，典型 2.0 s | ±10 cents | 1 | 500 ms |
| `SFX_BOSS_KILL` | 击杀，0.6 s 慢动作碎裂 + 水墨金光大爆炸 | 0.00–0.60 s：慢动作，低频下潜，执行 FILT_SLOWMO_KILL。0.60 s：大爆炸，sine 80→30 Hz + 全频噪声 + 大锣 + 编钟上行五声。水墨尾：lowpass 噪声 1.2 s 渐弱。增益 0.55 | 2400 ms | 无 | 1 | 5000 ms |

### 3.10 四主角保险大招专属爆发音

共同结构：0.00 s 起手瞬态 + 角色主体 + 2.10 s 起收束，总长 2.5 s，与无敌时间一致。触发时执行 DUCK_BOMB（BGM −8 dB，持续 2.5 s）与全屏消弹音 `SFX_BOMB_CLEAR`。

| 事件 ID | 角色 / 大招 | 合成配方 | 时长 | 音高抖动 | 并发上限 | 节流 |
|---|---|---|---|---|---|---|
| `SFX_BOMB_CLEAR` | 全屏消弹（四角色共用底层） | 大量弹幕被抹去：12 个细碎 sine 2800–5600 Hz，随机分布在 0–350 ms，每个 30 ms，增益 0.06；加一层反向吸气噪声 200 ms | 450 ms | 每个碎片 ±100 cents | 1 | 400 ms |
| `SFX_BOMB_WUKONG` | 大闹天宫·万棒齐发 | 0.00 s 大锣。0.10–1.60 s：36 根金箍棒分 6 波，每波 6 次金属撞击（Karplus-Strong 基频 280–420 Hz 随机 + 低频 sine 90 Hz），波间隔 250 ms，声像左右交替。1.60–2.20 s：金莲冲击波，上行五声编钟 + 低频 50 Hz。2.20–2.50 s 尾韵。增益 0.48 | 2500 ms | 每击 ±40 cents | 1 | 2500 ms |
| `SFX_BOMB_BAJIE` | 三十六变·天河倒灌，持续清弹 2.8 s，音轨仍按 2.5 s 无敌对齐，怒涛尾音可延到 2.8 s | 0.00 s 重钯砸地：sine 70→32 Hz + 铜裂。0.20–2.20 s：星河怒涛，宽带噪声 lowpass 900 Hz，缓慢起伏；九道紫雷在 0.3–2.1 s 内均匀落下，每道为 highpass 噪声爆裂 + square 电弧 1800 Hz，增益 0.16。2.20–2.80 s 水声退去。增益 0.50 | 2800 ms | 雷击 ±35 cents | 1 | 2500 ms |
| `SFX_BOMB_SHASENG` | 弱水三千·九珠锁魔阵 | 0.00 s 九颗念珠依次点亮：9 个编钟音，间隔 40 ms，音高按 D 羽上行再回落。0.40–2.10 s：阵内水墨剑气穿刺，密集短促 highpass 噪声「嗤」，每 55 ms 一次，bandpass 中心 2400 Hz，叠持续低鸣 sine 110 Hz 表示减速场。2.10–2.50 s：阵法闭合，下行编钟。增益 0.44 | 2500 ms | 剑气 ±60 cents | 1 | 2500 ms |
| `SFX_BOMB_BAILONG` | 真龙现世·西海覆天 | 0.00 s 龙吟：`sawtooth` 180 Hz 滑到 320 Hz 再滑到 240 Hz，共振峰 600 / 1400 Hz，时长 900 ms，增益 0.34。0.30–2.10 s：S 型盘旋，用声像 LFO 0.6 Hz 在 −0.8..+0.8 摆动的云浪噪声 + 冰晶高频颗粒；雷暴 4 次，间隔约 400 ms。2.10–2.50 s 龙吟远去，声像归中，低通收暗。增益 0.46 | 2500 ms | ±12 cents | 1 | 2500 ms |

### 3.11 UI

UI 走 ui 总线，不受战斗 duck 与低通影响。

| 事件 ID | 内容 | 合成配方 | 时长 | 音高抖动 | 并发上限 | 节流 |
|---|---|---|---|---|---|---|
| `UI_HOVER` | 按钮悬停 / 手柄焦点移动 | 古筝泛音式 sine 1318.51 Hz（E6）+ 2637 Hz 增益 0.3 倍，decay 70 ms，增益 0.08 | 80 ms | ±8 cents | 2 | 60 ms |
| `UI_CONFIRM` | 确认 | 双音上行：编钟 659.25 Hz（E5）接 987.77 Hz（B5），间隔 55 ms，decay 180 ms，增益 0.16 | 260 ms | 无 | 1 | 120 ms |
| `UI_CANCEL` | 返回 / 取消 | 双音下行：987.77 Hz 接 659.25 Hz，间隔 55 ms，增益 0.13 | 240 ms | 无 | 1 | 120 ms |
| `UI_CHAR_SWITCH` | 选人左右切换 | 琵琶拨弦 Karplus-Strong 440 Hz，反馈 0.96，增益 0.14，并按 §2.3 叠加角色点缀 | 220 ms | ±10 cents | 2 | 90 ms |
| `UI_PAUSE_OPEN` | 打开暂停 | 下行箫音 sine 520→390 Hz，120 ms，触发 DUCK_PAUSE | 180 ms | 无 | 1 | 200 ms |
| `UI_PAUSE_CLOSE` | 关闭暂停 | 上行 sine 390→520 Hz，120 ms | 180 ms | 无 | 1 | 200 ms |
| `UI_ERROR` | 保险为 0 仍按大招、不可用操作 | 低沉双击 square 经 lowpass 800 Hz，180 Hz，两击间隔 70 ms，增益 0.10 | 180 ms | 无 | 1 | 250 ms |

### 3.12 环境底噪（ambient 总线）

| 事件 ID | 内容 | 合成配方 | 时长 | 说明 |
|---|---|---|---|---|
| `AMB_LAVA_RUMBLE` | 熔岩低鸣 | 棕噪声（白噪声经 lowpass 180 Hz）+ sine 42 Hz，LFO 0.05 Hz 缓慢起伏，增益 0.20 | 循环 | 全关常驻 |
| `AMB_WIND` | 云海风 | 噪声 bandpass 500 Hz Q 0.6，LFO 0.07 Hz 调制中心频率 350–800 Hz，增益 0.12 | 循环 | 入山段更明显，峡谷段 −3 dB |
| `AMB_EMBER_CRACKLE` | 火星噼啪 | 随机间隔 80–400 ms 的 highpass 噪声脉冲，每个 8–20 ms，增益 0.04 | 循环调度 | 并发上限 3，节流 70 ms |
| `AMB_DISTANT_THUNDER` | 远雷 | 每 12–20 s 随机一次，低频噪声 swell 1.5 s，增益 0.10 | 1500 ms | P2 起间隔缩短到 6–10 s |

---

## 4. 事件到状态的调用时序（研发对照）

| 关卡时间 / 逻辑 | 调用 |
|---|---|
| 进入标题 | `setMusicState("TITLE")`，启动环境可选（标题可只留轻风） |
| 进入选人 | `setMusicState("SELECT")` |
| 关卡开始 0:00 | `setMusicState("CRUISE_ENTRY")`，`AMB_LAVA_RUMBLE` + `AMB_WIND` + `AMB_EMBER_CRACKLE` |
| 0:45 | 请求 `SKIRMISH_CANYON`，下一小节线等功率交叉 1 小节 |
| 1:40 | 请求 `BOSS_INTRO`，播 `SFX_BOSS_INTRO_ROAR` |
| Boss 开战 | `BOSS_P1` |
| HP 降至 65% | `SFX_BOSS_TRANSFORM_P2`，1.8 s 后 `BOSS_P2` |
| HP 降至 30% | `SFX_BOSS_TRANSFORM_P3`，2.2 s 后 `BOSS_P3` |
| HP 低于 10% | P3 音乐内部加密，不换 ID |
| 保险键且保险 > 0 | 对应 `SFX_BOMB_*` + `SFX_BOMB_CLEAR` + DUCK_BOMB |
| 保险为 0 | `UI_ERROR` |
| Boss HP 归零 | `SFX_BOSS_KILL`，0.6 s 慢动作后 `VICTORY` |
| 主角阵亡 | `SFX_PLAYER_DEATH`，然后 `DEFEAT` |

---

## 5. 音频验收清单（对应红线第 11 条，质检逐条核对）

1. 五条总线 master / bgm / sfx / ui / ambient 均有独立滑块，刷新后音量设置仍在。
2. Master 之后存在 compressor（threshold −6 dB，ratio 12）与 limiter（threshold −1 dB，ratio 20）；满屏弹幕 + 爆炸 + 大招同时发生时，录音峰值不超过 −1 dBFS，无削波爆音。
3. 保险大招触发时 BGM 在 60 ms 内下降 8 dB，保持 2.5 s，再于 400 ms 内恢复。
4. 近战命中顿帧期间可听到约 45 ms 的低通闷化；Boss 破甲同理，低通更低（约 900 Hz）且持续约 50 ms。
5. 四个主角普攻音色可盲听区分：悟空清亮气刃、八戒低频重火雷、沙僧窄带激光、白龙马拨弦剑鸣。
6. 蓄力在 0.45 s 与 1.1 s 有可辨认的音高台阶与确认音，与 Lv1 / Lv2 视觉同步，误差 < 50 ms。
7. 擦弹为金属脆响，连续擦弹逐级升半音，中断 0.8 s 后回到基准音高。
8. 三类预警音提前量实测：灯笼鬼 0.7 s，Boss 冲锋 0.8 s，熔岩柱 1.0 s，允许误差 ±50 ms，且预警结束点与攻击出手帧对齐。
9. P2 变形音长 1.8 s，P3 变形音长 2.2 s，结束后分别进入对应阶段 BGM 的第 1 拍。
10. 四条保险大招音效互不相同，且都能听出角色主体（棒击 / 水雷 / 念珠阵 / 龙吟）。
11. 吃灵珠为五声音阶上行琶音，满级拾取有加长版。
12. 中弹有独立警报，不与受击音、爆炸音混淆。
13. 同一音效连发时有音高抖动，且不超过各自并发上限；节流生效，无声音堆积。
14. 音乐切段在小节线发生，交叉淡化为等功率，无爆音、无双段长时间重叠打架。
15. 首次出声前无自动播放报错；暂停、重开、切角三次后无残留循环音（蓄力循环、激光、环境除外的战斗循环必须停止）。
16. 全程 Console 无 Web Audio 相关 Uncaught Error。

---

## 6. 参数速查（实现常量）

```js
export const MIX = {
  master: 0.90, bgm: 0.62, sfx: 0.85, ui: 0.70, ambient: 0.38,
  comp:    { threshold: -6, ratio: 12, knee: 3, attack: 0.003, release: 0.18 },
  limiter: { threshold: -1, ratio: 20, knee: 0, attack: 0.001, release: 0.08 },
  duckBombDb: -8, duckBombHold: 2.5, duckBombAttack: 0.06, duckBombRelease: 0.40,
  hitstopLowpassHz: 1800, hitstopHold: 0.045,
  armorBreakLowpassHz: 900, armorBreakHold: 0.050,
};

export const MUSIC_STATES = [
  "TITLE", "SELECT", "CRUISE_ENTRY", "SKIRMISH_CANYON", "BOSS_INTRO",
  "BOSS_P1", "BOSS_P2", "BOSS_P3", "BOMB_STINGER", "VICTORY", "DEFEAT",
];
```
