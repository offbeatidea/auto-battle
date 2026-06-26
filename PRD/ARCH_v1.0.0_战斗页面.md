# 架构设计 v1.0.0 — 战斗页面

**对应 PRD**：PRD_v1.0.0_战斗页面.md  
**日期**：2026-06-23  
**状态**：设计中

---

## 1. 整体架构概览

```
┌─────────────────────────────────────────────┐
│               index.html                    │
│  （入口，负责页面布局与模块挂载）             │
├─────────────────────────────────────────────┤
│               CSS / style.css               │
│  （全局样式：战场网格、时间轴标尺、UI 组件）   │
├─────────────────────────────────────────────┤
│              JS / 模块层                    │
│                                             │
│  main.js          ← 入口，初始化所有模块        │
│  config.js        ← 全局常量配置               │
│                                             │
│  ┌─────── 核心引擎 ───────┐                │
│  │  engine.js   时间轴核心引擎              │                │
│  │  timeline-ui.js  时间轴标尺渲染          │                │
│  └─────────────────────────┘                │
│                                             │
│  ┌─────── 战场系统 ───────┐                │
│  │  battlefield.js  地图渲染 + 坐标管理     │                │
│  │  grid.js        格子计算（曼哈顿距离等） │                │
│  └─────────────────────────┘                │
│                                             │
│  ┌─────── 角色系统 ───────┐                │
│  │  character.js   角色数据模型             │                │
│  │  profession.js  职业行为定义             │                │
│  └─────────────────────────┘                │
│                                             │
│  ┌─────── AI 系统 ────────┐                │
│  │  ai.js   决策引擎（方案B 多步规划）     │                │
│  │  action.js       行动执行器               │                │
│  └─────────────────────────┘                │
│                                             │
│  ┌─────── UI 交互 ────────┐                │
│  │  debug-panel.js  调试面板               │                │
│  │  battle-log.js   战斗日志                │                │
│  │  renderer.js     战场角色动画渲染          │                │
│  └─────────────────────────┘                │
│                                             │
│  ┌─────── 数据记录 ───────┐                │
│  │  recorder.js  战斗数据记录器             │                │
│  └─────────────────────────┘                │
└─────────────────────────────────────────────┘
```

---

## 2. 模块详细设计

### 2.1 `config.js` — 全局常量配置

集中管理所有可调参数，方便调试和修改。

```javascript
// 战场
BATTLEFIELD_COLS: 7
BATTLEFIELD_ROWS: 5
TOTAL_TIME: 300        // 总 t 数
ATTACK_IGNORE_FACTION: true  // 攻击无视阵营

// 坐标
ORIGIN: 'bottom-left'  // (1,1) 在左下角

// 初始区域
ATTACKER_ZONE: { x: [1,2,3], y: [2,3,4] }
DEFENDER_ZONE: { x: [5,6,7], y: [2,3,4] }

// 职业参数
PROFESSIONS: {
  warrior: {
    name: '战士', atkRange: [1], atkDuration: 9, atkJudgeAt: 3,
    atkShape: 'adjacent',  // 相邻格
    defaultHP: 120, defaultATK: 18, defaultDEF: 12, defaultSPD: 8
  },
  archer: {
    name: '弓手', atkRange: [2,3,4], atkDuration: 12, atkJudgeAt: 5,
    atkShape: 'manhattan',
    defaultHP: 80, defaultATK: 22, defaultDEF: 6, defaultSPD: 10
  }
}
```

---

### 2.2 `character.js` — 角色数据模型

每个角色是一个数据对象，不负责渲染。

```javascript
{
  id: 'attacker-1',
  name: '红方战士A',
  faction: 'attacker',   // 'attacker' | 'defender'
  profession: 'warrior',  // 'warrior' | 'archer'
  hp: 120,
  atk: 18,
  def: 12,
  spd: 8,
  pos: { x: 2, y: 3 },
  alive: true,
  actionQueue: [],     // 行动序列（AI 生成）
  currentAction: null,  // 正在执行的行动
  timelineOffset: 0    // 在时间轴上的位置（t 值）
}
```

**关键方法**：
- `takeDamage(amount)` — 承受伤害，HP ≤ 0 时 `alive = false`
- `setNextAction(action)` — AI 写入下一步行动
- `resetTimelineOffset(cd)` — 行动结束后，按冷却时间重置时间轴位置

---

### 2.3 `profession.js` — 职业行为定义

定义每个职业能执行的行动类型及参数。

| 职业 | 可执行行动 |
|------|-----------|
| 战士 | `move`（移动）、`attack-slash`（刀攻） |
| 弓手 | `move`（移动）、`attack-arrow`（箭攻） |

**行动数据结构**（通用）：

```javascript
{
  type: 'attack-slash',
  duration: 9,          // 总耗时 t
  judgeAt: 3,            // 攻击判定时间点 t
  range: [1],            // 有效距离（曼哈顿距离）
  shape: 'adjacent',      // 攻击形状
  effect: { damage: (atk) => atk }  // 伤害计算函数
}
```

---

### 2.4 `ai.js` — AI 决策引擎（方案 B）

**输入**：当前战场状态（所有角色位置、HP）+ 本角色数据  
**输出**：下一步行动（或完整行动序列）

#### 决策流程

```
1. 评估战场状态
   ├─ 寻找攻击范围内敌方 → 优先攻击
   ├─ 无攻击目标 → 向战场中心移动
   └─ 距离过远（弓手）→ 调整距离

2. 生成行动序列（至少 1 步，最多 3 步）
   ├─ 第 1 步：立即执行（移动 or 攻击）
   ├─ 第 2 步：预判位置后的下一步
   └─ 第 3 步：预留（后续扩展）

3. 写入角色 actionQueue
```

#### 战士决策伪码

```
function decideWarrior(char, allChars):
  enemies = allChars.filter(c => c.faction != char.faction && c.alive)
  adjacentEnemies = enemies.filter(e => manhattanDist(char.pos, e.pos) == 1)
  
  if (adjacentEnemies.length > 0):
    return { type: 'attack-slash', target: adjacentEnemies[0] }
  else:
    closest = enemies.sortByDistance(char.pos)[0]
    nextPos = moveToward(char.pos, closest.pos)
    return { type: 'move', targetPos: nextPos }
```

#### 弓手决策伪码

```
function decideArcher(char, allChars):
  enemies = allChars.filter(c => c.faction != char.faction && c.alive)
  inRange = enemies.filter(e => manhattanDist(char.pos, e.pos) in [2,3,4])
  
  if (inRange.length > 0):
    return { type: 'attack-arrow', target: inRange[0] }
  else:
    // 调整距离到 2~4
    closest = enemies.sortByDistance(char.pos)[0]
    nextPos = adjustDistance(char.pos, closest.pos, idealDist=3)
    return { type: 'move', targetPos: nextPos }
```

---

### 2.5 `action.js` — 行动执行器

负责将 AI 输出的行动，按时间轴拆解成逐 t 的状态变化。

#### 行动时间轴状态机

每个正在执行的行动，内部维护一个 `elapsedT`（已耗时 t）。

```javascript
// 移动行动状态机
moveAction = {
  duration: 6,
  elapsedT: 0,
  onTick(t) {
    if (t <= 3) {
      // 前 4t：仍在原格
      char.displayPos = char.fromPos
    } else {
      // 后 2t：在目标格
      char.displayPos = char.toPos
    }
  },
  onJudge() { /* 移动无判定点 */ },
  onComplete() {
    char.pos = char.toPos  // 确认移动到目标格
    char.resetTimelineOffset(this.cooldown)
  }
}

// 刀攻击行动状态机
slashAction = {
  duration: 9,
  elapsedT: 0,
  onTick(t) { /* 原地，显示攻击动画 */ },
  onJudge() {
    // t=3 时调用
    targets = getAdjacentEnemies(char.pos)
    targets.forEach(t => t.takeDamage(char.atk))
  },
  onComplete() {
    char.resetTimelineOffset(cooldown)
  }
}
```

---

### 2.6 `engine.js` — 时间轴核心引擎

**职责**：驱动时间流动，在每个 tick 推进所有角色的行动状态。

#### 核心循环

```javascript
class BattleEngine {
  currentTime = 0
  isRunning = false
  speed = 1  // ×1, ×2, ×5
  
  tick() {
    if (!this.isRunning) return
    
    // 1. 推进时间
    this.currentTime += this.speed
    
    // 2. 更新所有正在执行行动的角色
    allChars.forEach(char => {
      if (char.currentAction && char.alive) {
        char.currentAction.elapsedT += this.speed
        char.currentAction.onTick(char.currentAction.elapsedT)
        
        // 检查判定点
        if (char.currentAction.elapsedT == char.currentAction.judgeAt) {
          char.currentAction.onJudge()
        }
        
        // 检查行动完成
        if (char.currentAction.elapsedT >= char.currentAction.duration) {
          char.currentAction.onComplete()
          char.currentAction = null
          // 触发 AI 决策下一步
          ai.decideNext(char, allChars)
        }
      }
    })
    
    // 3. 检查头像位置，触发新行动
    allChars.forEach(char => {
      if (!char.currentAction && char.timelineOffset <= this.currentTime) {
        char.currentAction = char.actionQueue.shift()
        char.currentAction.elapsedT = 0
      }
    })
    
    // 4. 检查结束条件
    if (this.currentTime >= 300) this.stop()
    if (allDead('attacker') || allDead('defender')) this.stop()
    
    // 5. 渲染更新
    renderer.render()
    timelineUI.render()
  }
}
```

---

### 2.7 `timeline-ui.js` — 时间轴标尺渲染

#### 非均匀刻度计算

```javascript
function calcTimelinePosition(char) {
  const remainingT = char.timelineOffset - engine.currentTime
  if (remainingT <= 10) {
    // 精细区：线性映射 0~10t → 50%~100% 宽度
    return 50 + (remainingT / 10) * 50
  } else {
    // 远景区：非线性压缩
    const k = Math.round(Math.pow(remainingT - 10, 0.5) / 17 * 50) + 50
    return Math.max(0, 100 - k)  // 映射到 0%~50%
  }
}
```

#### 渲染结构（DOM）

```
.timeline-container
  ├── .action-pool        ← 行动池（最左侧，显示正在行动的角色头像）
  ├── .fine-zone          ← 精细区（10 格，每格 = 1t）
  │     ├── .tick-mark[data-t="0"]
  │     ├── .tick-mark[data-t="1"]
  │     ...
  │     └── .tick-mark[data-t="10"]
  ├── .far-zone           ← 远景区（压缩标尺）
  └── .char-avatar        ← 绝对定位，left = calcTimelinePosition(char)
```

---

### 2.8 `battlefield.js` + `grid.js` — 战场系统

#### 坐标转换

```javascript
// 逻辑坐标 (x,y) → 画布像素坐标（左下角为原点）
function gridToPixel(x, y, cellSize) {
  return {
    px: (x - 1) * cellSize,
    py: (5 - y) * cellSize   // 行5在最上，行1在最下
  }
}

// 曼哈顿距离
function manhattanDist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}
```

#### 地图渲染

- 使用 Canvas 或 DOM Grid 渲染 5×7 格子
- 角色用不同图标表示：战士 ●（红/蓝），弓手 ▲（红/蓝）
- 点击角色 → 高亮显示攻击范围（调试用）

---

### 2.9 `debug-panel.js` — 调试面板

**功能清单**：

| 功能 | 实现方式 |
|------|---------|
| 选择角色 | 下拉列表 / 点击战场角色 |
| 修改属性 | 输入框 HP / ATK / DEF / SPD |
| 切换职业 | 战士 ↔ 弓手（切换后重新计算默认属性） |
| 修改位置 | 点击地图格子 |
| 重置战斗 | 按钮 → 重新随机位置，重置引擎 |
| 加速控制 | 按钮 ×1 / ×2 / ×5 |
| 播放/暂停 | 按钮 |

---

### 2.10 `recorder.js` — 战斗数据记录器

```javascript
const BattleRecorder = {
  events: [],  // 所有事件
  
  logAttack(actor, target, damage, t) {
    this.events.push({
      type: 'attack', t, actor: actor.id, target: target.id, damage
    })
  },
  
  logMove(actor, from, to, t) {
    this.events.push({
      type: 'move', t, actor: actor.id, from, to
    })
  },
  
  logDamage(target, damage, source, t) {
    this.events.push({
      type: 'damage', t, target: target.id, damage, source: source.id
    })
  },
  
  logDeath(char, t) {
    this.events.push({ type: 'death', t, char: char.id })
  },
  
  getSummary() {
    // 返回战斗结束统计
    return {
      totalDamageDealt: ...,
      totalDamageTaken: ...,
      ...
    }
  }
}
```

---

## 3. 数据流与执行顺序

```
[页面加载]
  → main.js 初始化
  → config.js 加载常量
  → 生成 10 个角色（5攻 + 5守，职业随机或指定）
  → battlefield.js 渲染地图
  → ai.js 为所有角色生成初始行动序列
  → timelineUI.js 渲染时间轴标尺，角色头像就位
  → 调试面板初始化

[用户点击播放]
  → engine.js 启动 tick 循环
  → 每 tick：
      1. currentTime += speed
      2. 推进所有 currentAction.elapsedT
      3. 到达判定点 → 触发攻击判定
      4. 行动完成 → AI 生成下一步，重置 timelineOffset
      5. timelineUI 更新头像位置
      6. renderer 更新战场显示
      7. battleLog 追加日志
  → 结束条件触发 → 停止，输出 recorder.getSummary()
```

---

## 4. 文件结构（CODE 目录）

```
CODE/
├── index.html          ← 入口页面
├── css/
│   └── style.css      ← 全局样式
├── js/
│   ├── config.js          ← 常量配置
│   ├── main.js            ← 入口，初始化
│   ├── engine.js          ← 时间轴核心引擎
│   ├── timeline-ui.js     ← 时间轴标尺渲染
│   ├── battlefield.js      ← 战场地图渲染
│   ├── grid.js            ← 坐标计算工具
│   ├── character.js       ← 角色数据模型
│   ├── profession.js      ← 职业行为定义
│   ├── ai.js              ← AI 决策引擎
│   ├── action.js          ← 行动执行器
│   ├── renderer.js        ← 战场角色渲染/动画
│   ├── debug-panel.js     ← 调试面板
│   ├── battle-log.js      ← 战斗日志
│   └── recorder.js        ← 数据记录器
└── assets/
    └── (图标/图片，后续添加)
```

---

## 5. 技术选型

| 项目 | 选择 | 理由 |
|------|------|------|
| 战场渲染 | Canvas | 角色移动动画流畅，适合时间轴驱动 |
| 时间轴标尺 | DOM + CSS | 刻度/头像用 DOM 定位更方便 |
| 调试面板 | DOM | 表单交互，无需 Canvas |
| 数据驱动 | 纯 JS 对象 | 无框架，模块化即可 |
| 动画帧 | requestAnimationFrame | 配合引擎 tick |

---

## 6. 风险评估

| 风险 | 等级 | 应对 |
|------|------|------|
| 时间轴引擎 tick 精度问题 | 中 | 用 `requestAnimationFrame` + 累计时间，不依赖固定帧率 |
| 非均匀标尺计算公式需调试 | 低 | 公式已在 PRD 中定义，单独测试 |
| 角色头像在时间轴上精确定位 | 中 | 先用简化版（线性），后续优化非线性 |
| AI 决策导致角色卡住（无限移动） | 中 | 加最大步数限制，或设定战场中心目标 |

---

*架构设计创建：2026-06-23*
