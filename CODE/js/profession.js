// 职业行为定义 — 九宫对阵
// 按 PRD 2026-06-24 重写

import { PROFESSIONS, ACTION_STANDARD } from './config.js';

/**
 * 获取职业的可用行动列表
 */
export function getAvailableActions(profession) {
  const actions = ['move'];
  if (profession === 'warrior') actions.push('attack-slash');
  if (profession === 'archer') actions.push('attack-arrow');
  return actions;
}

/**
 * 获取行动参数（含实际耗时计算）
 * @param {string} profession - 职业
 * @param {string} actionType - 行动类型
 * @param {number} spd - 角色速度（用于计算实际耗时）
 * @returns {Object} 行动参数
 */
export function getActionParams(profession, actionType, spd = 10) {
  const prof = PROFESSIONS[profession];

  if (actionType === 'move') {
    const std = ACTION_STANDARD.move;
    return {
      type: 'move',
      name: std.name,
      duration: Math.max(1, Math.floor((std.stdDuration * 10) / spd)),
      judgeTick: Math.max(1, Math.floor((std.stdJudgeAt * 10) / spd)),
      stdDuration: std.stdDuration,
      stdJudgeAt: std.stdJudgeAt
    };
  }

  if (actionType === 'attack-slash') {
    const std = ACTION_STANDARD['attack-slash'];
    return {
      type: 'attack-slash',
      name: std.name,
      duration: Math.max(1, Math.floor((std.stdDuration * 10) / spd)),
      judgeTick: Math.max(1, Math.floor((std.stdJudgeAt * 10) / spd)),
      range: prof.atkRange,
      shape: prof.atkShape,
      stdDuration: std.stdDuration,
      stdJudgeAt: std.stdJudgeAt
    };
  }

  if (actionType === 'attack-arrow') {
    const std = ACTION_STANDARD['attack-arrow'];
    return {
      type: 'attack-arrow',
      name: std.name,
      duration: Math.max(1, Math.floor((std.stdDuration * 10) / spd)),
      judgeTick: Math.max(1, Math.floor((std.stdJudgeAt * 10) / spd)),
      range: prof.atkRange,
      shape: prof.atkShape,
      stdDuration: std.stdDuration,
      stdJudgeAt: std.stdJudgeAt
    };
  }

  return null;
}
