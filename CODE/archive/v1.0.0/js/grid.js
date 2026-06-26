// 坐标计算工具 — 九宫对阵

import { BATTLEFIELD_COLS, BATTLEFIELD_ROWS, CELL_SIZE } from './config.js';

/**
 * 逻辑坐标 (x, y) → Canvas 像素坐标
 * 原点在左下角，(1,1) 在左下，(7,5) 在右上
 */
export function gridToPixel(x, y) {
  return {
    px: (x - 1) * CELL_SIZE + CELL_SIZE / 2,
    py: (BATTLEFIELD_ROWS - y) * CELL_SIZE + CELL_SIZE / 2
  };
}

/**
 * 像素坐标 → 逻辑坐标（取整到格子）
 */
export function pixelToGrid(px, py) {
  return {
    x: Math.floor(px / CELL_SIZE) + 1,
    y: BATTLEFIELD_ROWS - Math.floor(py / CELL_SIZE)
  };
}

/**
 * 曼哈顿距离
 */
export function manhattanDist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/**
 * 获取相邻格（曼哈顿距离 = 1）
 */
export function getAdjacentCells(pos) {
  const results = [];
  const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
  for (const [dx, dy] of dirs) {
    const nx = pos.x + dx;
    const ny = pos.y + dy;
    if (nx >= 1 && nx <= BATTLEFIELD_COLS && ny >= 1 && ny <= BATTLEFIELD_ROWS) {
      results.push({ x: nx, y: ny });
    }
  }
  return results;
}

/**
 * 获取攻击范围内的所有格子
 */
export function getCellsInRange(pos, rangeArray) {
  const results = [];
  for (let dx = -4; dx <= 4; dx++) {
    for (let dy = -4; dy <= 4; dy++) {
      const nx = pos.x + dx;
      const ny = pos.y + dy;
      const dist = Math.abs(dx) + Math.abs(dy);
      if (rangeArray.includes(dist) &&
          nx >= 1 && nx <= BATTLEFIELD_COLS &&
          ny >= 1 && ny <= BATTLEFIELD_ROWS) {
        results.push({ x: nx, y: ny, dist });
      }
    }
  }
  return results;
}

/**
 * 获取移动目标格（向目标点靠近 1 格）
 */
export function moveToward(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  
  let nx = from.x;
  let ny = from.y;
  
  if (adx >= ady && dx !== 0) {
    nx = from.x + Math.sign(dx);
  } else if (dy !== 0) {
    ny = from.y + Math.sign(dy);
  }
  
  // 边界检查
  nx = Math.max(1, Math.min(BATTLEFIELD_COLS, nx));
  ny = Math.max(1, Math.min(BATTLEFIELD_ROWS, ny));
  
  return { x: nx, y: ny };
}

/**
 * 调整距离（弓手用：保持理想距离）
 */
export function adjustDistance(from, to, idealDist) {
  const dist = manhattanDist(from, to);
  if (dist === idealDist) return from;
  
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  
  let nx = from.x;
  let ny = from.y;
  
  if (dist > idealDist) {
    // 太远，靠近
    if (adx >= ady && dx !== 0) {
      nx = from.x + Math.sign(dx);
    } else if (dy !== 0) {
      ny = from.y + Math.sign(dy);
    }
  } else {
    // 太近，远离（简化：随机退一格）
    const candidates = getAdjacentCells(from).filter(c => manhattanDist(c, to) > dist);
    if (candidates.length > 0) {
      return candidates[0];
    }
  }
  
  nx = Math.max(1, Math.min(BATTLEFIELD_COLS, nx));
  ny = Math.max(1, Math.min(BATTLEFIELD_ROWS, ny));
  
  return { x: nx, y: ny };
}
