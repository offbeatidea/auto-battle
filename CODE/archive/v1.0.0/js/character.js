// 角色数据模型 — 九宫对阵
// 按 PRD 2026-06-24 行动系统规则重写

import { PROFESSIONS, FACTION_COLORS, BASE_SPD, ACTION_STANDARD } from './config.js';

let charIdCounter = 0;

/**
 * 计算行动实际耗时与量变点（按 PRD 2.2.2）
 * @returns { duration, judgeTick, remainder }
 *  duration: 实际总耗时（取整 t）
 *  judgeTick: 量变点发生的 t（取整）
 *  remainder: 残值（小数部分，累积至下次行动）
 */
export function calcActionTiming(spd, stdDuration, stdJudgeAt) {
  const rawDuration = (stdDuration * BASE_SPD) / spd;
  const rawJudge = (stdJudgeAt * BASE_SPD) / spd;
  return {
    duration: Math.max(1, Math.floor(rawDuration)),
    judgeTick: Math.max(1, Math.floor(rawJudge)),
    remainder: rawDuration - Math.floor(rawDuration)
  };
}

/**
 * 加权平均随机：按 weights 数组的比例随机抽取一个索引
 */
function weightedRandom(weights) {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/**
 * 创建一个角色（属性随机化：起始值 + 8点加权随机分配）
 */
export function createCharacter({ name, faction, profession = 'warrior', hp, atk, def, spd, pos }) {
  const prof = PROFESSIONS[profession];
  const id = `${faction}-${++charIdCounter}`;

  // 使用传入值或职业起始值
  const base = {
    hp: hp ?? prof.defaultHP,
    atk: atk ?? prof.defaultATK,
    def: def ?? prof.defaultDEF,
    spd: spd ?? prof.defaultSPD
  };

  // 8点加权随机分配（按当前值作为权重，每次加1点，共8次）
  const attrs = { ...base };
  const keys = ['hp', 'atk', 'def', 'spd'];
  for (let i = 0; i < 8; i++) {
    const weights = keys.map(k => attrs[k]);
    const idx = weightedRandom(weights);
    attrs[keys[idx]] += 1;
  }

  return {
    id,
    name: name || `${faction === 'attacker' ? '红' : '蓝'}${prof.name}${charIdCounter}`,
    faction,
    profession,
    hp: attrs.hp,
    maxHP: attrs.hp,
    atk: attrs.atk,
    def: attrs.def,
    spd: attrs.spd,
    pos: { ...pos },
    displayPos: { ...pos },
    alive: true,

    // 时间轴相关
    timelineOffset: 0,       // 下次可行动的时间点（t 值）
    remainder: 0,            // 残值（小数部分，用于同 t 排序）
    actionQueue: [],          // AI 生成的行动序列
    currentAction: null,      // 正在执行的行动 { type, targetPos, target, duration, judgeTick, elapsedT, judged }

    // 外观
    avatarColor: faction === 'attacker' ? FACTION_COLORS.attacker : FACTION_COLORS.defender,
    profColor: prof.color,
    teamNumber: charIdCounter,

    // 动画相关
    moveFrom: null,
    moveTo: null,
    attackTarget: null,
    arrowProjectile: null,
    countdown: 0             // 脚底倒计时（t）
  };
}

/**
 * 承受伤害（方案B：只在这里计算护甲减免，一次生效）
 * rawDamage = 攻击者.atk，此处计算 max(1, rawDamage - target.def)
 */
export function takeDamage(char, rawDamage) {
  const actualDamage = Math.max(1, rawDamage - char.def);
  char.hp -= actualDamage;
  if (char.hp <= 0) {
    char.hp = 0;
    char.alive = false;
  }
  return actualDamage;
}

/**
 * 检查是否全灭
 */
export function isTeamDead(chars, faction) {
  return chars
    .filter(c => c.faction === faction)
    .every(c => !c.alive);
}
