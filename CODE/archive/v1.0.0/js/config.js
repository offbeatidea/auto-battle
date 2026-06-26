// 全局常量配置 — 九宫对阵 v1.0.0

// ============ 战场 ============
export const BATTLEFIELD_COLS = 7;
export const BATTLEFIELD_ROWS = 5;
export const TOTAL_TIME = 300;           // 总时间轴 t 数
export const ATTACK_IGNORE_FACTION = true; // 攻击无视阵营

// 坐标原点（左下角）
export const ORIGIN = 'bottom-left';

// 初始区域（1-based 坐标）
export const ATTACKER_ZONE = { x: [1,2,3], y: [2,3,4] };
export const DEFENDER_ZONE = { x: [5,6,7], y: [2,3,4] };

// 中立列
export const NEUTRAL_COL = 4;

// ============ 基准速度 ============
export const BASE_SPD = 10;            // 所有行动耗时计算的基准速度

// ============ 行动标准参数 ============
// 标准时长、标准量变点均以 SPD=10 为参考
export const ACTION_STANDARD = {
  move: {
    name: '移动',
    stdDuration: 6,   // 标准耗时（SPD=10 时）
    stdJudgeAt: 2     // 标准量变点（SPD=10 时）
  },
  'attack-slash': {
    name: '刀攻',
    stdDuration: 9,
    stdJudgeAt: 3
  },
  'attack-arrow': {
    name: '箭攻',
    stdDuration: 12,
    stdJudgeAt: 5
  }
};

// ============ 职业行动参数引用 ============
export const PROFESSIONS = {
  warrior: {
    name: '战士',
    atkRange: [1],
    atkType: 'attack-slash',
    atkShape: 'adjacent',
    defaultHP: 23,
    defaultATK: 10,
    defaultDEF: 5,
    defaultSPD: 4,
    color: '#e74c3c',
    icon: '●'
  },
  archer: {
    name: '弓手',
    atkRange: [2, 3, 4],
    atkType: 'attack-arrow',
    atkShape: 'manhattan',
    defaultHP: 20,
    defaultATK: 12,
    defaultDEF: 3,
    defaultSPD: 7,
    color: '#2ecc71',
    icon: '▲'
  }
};

// ============ 时间轴 UI ============
export const TIMELINE_FINE_CELLS = 10; // 精细区单元格数
export const TIMELINE_FINE_T = 10;     // 精细区覆盖 t 数
export const TIMELINE_FINE_PERCENT = 50; // 精细区占标尺宽度百分比

// ============ 渲染 ============
export const CELL_SIZE = 80;          // 格子像素大小
export const CANVAS_WIDTH = BATTLEFIELD_COLS * CELL_SIZE;
export const CANVAS_HEIGHT = BATTLEFIELD_ROWS * CELL_SIZE;
export const AVATAR_RADIUS = 18;     // 角色头像半径

// ============ 时间流速选项 ============
export const SPEED_OPTIONS = [0.1, 0.25, 1, 2, 5];
export const T_PER_SECOND = 10;       // 1 秒游戏时间 = 10t

// ============ 调试 ============
export const DEFAULT_SPEED = 1;        // 默认时间流速
export const MAX_SPEED = 5;           // 最大加速

// ============  factions ============
export const FACTION_ATTACKER = 'attacker';
export const FACTION_DEFENDER = 'defender';
export const FACTION_COLORS = {
  attacker: '#e74c3c',
  defender: '#3498db'
};
