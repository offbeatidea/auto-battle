// 主逻辑 — 九宫对阵 v1.0.0
// 事件驱动时间轴引擎（按 PRD 2026-06-24）

import { BATTLEFIELD_COLS, BATTLEFIELD_ROWS, TOTAL_TIME, PROFESSIONS, ACTION_STANDARD, BASE_SPD, SPEED_OPTIONS, CELL_SIZE, FACTION_ATTACKER, FACTION_DEFENDER, FACTION_COLORS } from './config.js';
import { createCharacter, takeDamage, isTeamDead } from './character.js';
import { getActionParams } from './profession.js';
import { gridToPixel, manhattanDist, moveToward, adjustDistance } from './grid.js';
import { initBattlefield, drawBattlefield, drawCharacters, drawMoveArrow, drawAttackIndicator, drawProjectiles, drawCountdown } from './renderer.js';
import { addLog, clearLog } from './battle-log.js';

// ============ 全局状态 ============
let characters = [];
let projectiles = [];
let currentTime = 0;
let playing = false;
let speedIdx = 2;           // 默认 ×1
let battleOver = false;
let animFrameId = null;

// ============ 工具：找空位 ============
function findEmptyPos(preferredPos, chars, excludeId = null) {
  const alive = chars.filter(c => c.alive && c.id !== excludeId);
  const occupied = new Set(alive.map(c => `${c.pos.x},${c.pos.y}`));
  if (!occupied.has(`${preferredPos.x},${preferredPos.y}`)) return { ...preferredPos };
  for (let d = 1; d <= 6; d++) {
    for (const cx of [preferredPos.x - d, preferredPos.x, preferredPos.x + d]) {
      for (const cy of [preferredPos.y - d, preferredPos.y, preferredPos.y + d]) {
        if (cx < 1 || cx > 7 || cy < 1 || cy > 5) continue;
        if (!occupied.has(`${cx},${cy}`)) return { x: cx, y: cy };
      }
    }
  }
  return { ...preferredPos };
}

// ============ AI：为角色生成下一步行动 ============
function generateActionFor(char) {
  if (!char.alive) return null;
  const enemies = characters.filter(c => c.alive && c.faction !== char.faction);
  if (enemies.length === 0) return null;

  let actionType = 'move';
  let targetPos = null;
  let targetId = null;

  if (char.profession === 'warrior') {
    const adj = enemies.filter(e => manhattanDist(char.pos, e.pos) === 1);
    if (adj.length > 0) {
      const target = adj.reduce((a, b) => a.hp <= b.hp ? a : b);
      actionType = 'attack-slash';
      targetPos = { ...target.pos };
      targetId = target.id;
    } else {
      const closest = enemies.reduce((a, b) =>
        manhattanDist(char.pos, a.pos) < manhattanDist(char.pos, b.pos) ? a : b
      );
      targetPos = findEmptyPos(moveToward(char.pos, closest.pos), characters, char.id);
    }
  }

  if (char.profession === 'archer') {
    const inRange = enemies.filter(e => [2, 3, 4].includes(manhattanDist(char.pos, e.pos)));
    if (inRange.length > 0) {
      const target = inRange.reduce((a, b) => a.hp <= b.hp ? a : b);
      actionType = 'attack-arrow';
      targetPos = { ...target.pos };
      targetId = target.id;
    } else {
      const closest = enemies.reduce((a, b) =>
        manhattanDist(char.pos, a.pos) < manhattanDist(char.pos, b.pos) ? a : b
      );
      targetPos = findEmptyPos(adjustDistance(char.pos, closest.pos, 3), characters, char.id);
    }
  }

  return { type: actionType, targetPos, targetId };
}

// ============ 压缩区公式：R → 百分比位置 ============
// R = timelineOffset - currentTime（剩余时间）
// 返回 50~100 之间的百分比
function compressionPercent(R) {
  if (R <= 10) return 50;
  const val = Math.ceil(Math.sqrt(R - 10) / 17 * 50) + 50;
  return Math.min(val, 100);
}

// ============ 头像 x 百分比（相对于整个标尺宽度）============
// 返回值：0~100 之间的百分比
function getAvatarXPercent(timelineOffset, ct) {
  const R = timelineOffset - ct;
  if (R <= 0) return -1; // 行动池内
  if (R <= 10) return 25 + (R / 10) * 25; // 精细区 25%~50%
  return compressionPercent(R); // 压缩区 50%~100%
}

// ============ 为角色安排行动（决定时立即设定 timelineOffset）============
function scheduleAction(char) {
  if (!char.alive) {
    char.noAction = true;  // 标记：无需再安排行动
    return;
  }

  const action = generateActionFor(char);
  if (!action) {
    // 无可用行动（如没有敌人），标记该角色不再参与调度
    char.noAction = true;
    addLog('系统', `${char.name} 无可用行动，退出调度`);
    return;
  }
  char.noAction = false;

  // 计算实际耗时
  const std = ACTION_STANDARD[action.type === 'move' ? 'move' : action.type === 'attack-slash' ? 'attack-slash' : 'attack-arrow'];
  const rawDuration = (std.stdDuration * BASE_SPD) / char.spd;
  const totalDuration = rawDuration + char.remainder;
  const durFloor = Math.floor(totalDuration);
  const newRemainder = totalDuration - durFloor;

  // 行动开始时间 = 当前 timelineOffset（上次行动结束点）
  const startT = char.timelineOffset;
  char.timelineOffset = startT + durFloor;
  char.remainder = newRemainder;

  // 量变点时间（按 SPD 比例计算）
  const judgeT = startT + Math.max(1, Math.floor((std.stdJudgeAt * BASE_SPD) / char.spd));

  // 存入角色当前行动
  char.currentAction = {
    type: action.type,
    targetPos: action.targetPos,
    targetId: action.targetId,
    startT,
    judgeT,
    endT: char.timelineOffset,
    judged: false
  };

  addLog('AI', `${char.name} 决策：${action.type}，开始t=${startT}，量变点t=${judgeT}，结束t=${char.timelineOffset}，残值=${newRemainder.toFixed(2)}`);
}

// ============ 执行量变点（移动/攻击的实际效果）============
function executeJudgePoint(char) {
  const action = char.currentAction;
  if (!action || action.judged) return;

  if (action.type === 'move') {
    const occupied = characters.some(c => c.alive && c.id !== char.id && c.pos.x === action.targetPos.x && c.pos.y === action.targetPos.y);
    if (occupied) {
      addLog('战斗', `${char.name} 移动失败（格${action.targetPos.x},${action.targetPos.y}被占）`);
      // 失败：位置不变，时间轴已推移（行动耗时已计入 timelineOffset）
    } else {
      char.pos = { ...action.targetPos };
      addLog('战斗', `${char.name} 移动至(${action.targetPos.x},${action.targetPos.y})`);
    }
  }

  if (action.type === 'attack-slash' || action.type === 'attack-arrow') {
    const target = characters.find(c => c.id === action.targetId);
    if (target && target.alive && target.pos.x === action.targetPos.x && target.pos.y === action.targetPos.y) {
      const dmg = takeDamage(target, char.atk);
      addLog('战斗', `${char.name} 攻击 ${target.name} 伤害${dmg}`);
      if (!target.alive) addLog('战斗', `${target.name} 阵亡！`);
    } else {
      addLog('战斗', `${char.name} 攻击落空（目标不在原位）`);
    }
  }

  action.judged = true;
}

// ============ 处理当前时间点所有待处理事件 ============
function processCurrentTime() {
  if (battleOver) return false;

  let hasChange = false;
  let loopCount = 0;
  const MAX_LOOP = 10000;  // 防止无限循环

  // 反复处理，直到当前时间点没有更多事件
  let keepLooping = true;
  while (keepLooping && loopCount < MAX_LOOP) {
    loopCount++;
    keepLooping = false;

    // 0. 检查战斗是否已结束（在处理过程中可能触发）
    if (isTeamDead(characters, FACTION_ATTACKER) || isTeamDead(characters, FACTION_DEFENDER)) {
      battleOver = true;
      return hasChange;
    }

    // 1. 收集所有到达量变点的角色，按残值排序后依次执行
    const judgeChars = characters.filter(char => {
      if (!char.alive || !char.currentAction || char.noAction) return false;
      return !char.currentAction.judged && currentTime >= char.currentAction.judgeT;
    });
    if (judgeChars.length > 0) {
      // 按残值从小到大排序（同 t 内依次触发）
      judgeChars.sort((a, b) => a.remainder - b.remainder);
      judgeChars.forEach(char => {
        executeJudgePoint(char);
        hasChange = true;
        keepLooping = true; // 可能有新的量变点需要处理
      });
      continue;
    }

    // 2. 处理所有行动结束（安排下次行动）
    characters.forEach(char => {
      if (!char.alive || char.noAction) return;
      if (char.currentAction && currentTime >= char.currentAction.endT) {
        char.currentAction = null;
        scheduleAction(char);
        if (!char.noAction) {
          hasChange = true;
          keepLooping = true;
        }
      }
      // 没有当前行动的角色，也需要安排首次行动
      if (!char.currentAction && !char.noAction && char.timelineOffset <= currentTime) {
        scheduleAction(char);
        if (!char.noAction) {
          hasChange = true;
          keepLooping = true;
        }
      }
    });
  }

  if (loopCount >= MAX_LOOP) {
    addLog('系统', `[警告] processCurrentTime 达到最大循环次数，强制退出`);
    console.warn('[processCurrentTime] MAX_LOOP reached!');
  }

  return hasChange;
}

// ============ 找到最近的未来事件时间点 ============
function getNextEventTime() {
  let nextT = Infinity;
  characters.forEach(char => {
    if (!char.alive) return;
    if (char.currentAction) {
      if (!char.currentAction.judged) nextT = Math.min(nextT, char.currentAction.judgeT);
      nextT = Math.min(nextT, char.currentAction.endT);
    } else {
      // 没有当前行动，下次可行动时间
      nextT = Math.min(nextT, char.timelineOffset);
    }
  });
  return nextT > TOTAL_TIME ? TOTAL_TIME : nextT;
}

// ============ 游戏主循环 ============
function gameLoop(timestamp) {
  if (!playing || battleOver) return;

  try {
    if (!lastFrameTime) lastFrameTime = timestamp;
    const deltaMs = timestamp - lastFrameTime;
    lastFrameTime = timestamp;

    const spd = SPEED_OPTIONS[speedIdx];
    const tPerFrame = (spd * 10 * deltaMs) / 1000;

    // 逐帧推进 currentTime，处理途经的所有事件
    const targetTime = currentTime + tPerFrame;

    // 以最小时间粒度推进，确保不跳过事件
    const nextEvent = getNextEventTime();

    if (nextEvent <= targetTime) {
      // 有事件在当前帧时间内发生，跳到事件点处理
      currentTime = nextEvent;
      processCurrentTime();

      // 处理后立即检查战斗是否结束
      if (battleOver) {
        playing = false;
        addLog('系统', `战斗结束！时间：${Math.floor(currentTime)}t`);
        draw();
        return;
      }
    } else {
      currentTime = targetTime;
    }

    // 检查战斗结束
    if (isTeamDead(characters, FACTION_ATTACKER) || isTeamDead(characters, FACTION_DEFENDER) || currentTime >= TOTAL_TIME) {
      battleOver = true;
      playing = false;
      addLog('系统', `战斗结束！时间：${Math.floor(currentTime)}t`);
      draw();
      return;
    }

    draw();
    animFrameId = requestAnimationFrame(gameLoop);
  } catch (err) {
    console.error('[gameLoop] 错误：', err);
    addLog('系统', `[错误] ${err.message}`);
    playing = false;
    battleOver = true;
  }
}

let lastFrameTime = 0;

// ============ 渲染 ============
function draw() {
  drawBattlefield();
  drawCharacters(characters, currentTime);
  drawMoveArrow(characters, currentTime);
  drawAttackIndicator(characters, currentTime);
  drawProjectiles(projectiles, currentTime);
  drawCountdown(characters, currentTime);

  // 时间轴标尺渲染
  drawTimeline();

  const timeEl = document.getElementById('timeline-time');
  if (timeEl) timeEl.textContent = `时间：${Math.floor(currentTime)}t / ${TOTAL_TIME}t`;

  const statusEl = document.getElementById('timeline-status');
  if (statusEl) statusEl.textContent = playing ? '播放中' : '已停止';
}

// ============ 控制 ============
function startBattle() {
  if (battleOver) resetBattle();
  playing = true;
  lastFrameTime = 0;
  addLog('系统', '战斗开始！');
  animFrameId = requestAnimationFrame(gameLoop);
}

function pauseBattle() {
  playing = false;
  if (animFrameId) cancelAnimationFrame(animFrameId);
}

function resetBattle() {
  pauseBattle();
  battleOver = false;
  currentTime = 0;
  lastFrameTime = 0;
  characters = [];
  projectiles = [];
  clearLog();

  // 初始位置
  const attackerZone = [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 3 }, { x: 1, y: 4 }, { x: 2, y: 4 }];
  const defenderZone = [{ x: 7, y: 2 }, { x: 6, y: 2 }, { x: 5, y: 3 }, { x: 7, y: 4 }, { x: 6, y: 4 }];

  for (let i = 0; i < 5; i++) {
    const prof = i < 3 ? 'warrior' : 'archer';
    characters.push(createCharacter({ faction: 'attacker', profession: prof, pos: attackerZone[i] }));
    characters.push(createCharacter({ faction: 'defender', profession: prof, pos: defenderZone[i] }));
  }

  // 清除 noAction 标记 + 初始化 timelineOffset
  characters.forEach(char => {
    char.noAction = false;
    char.timelineOffset = 0;
    char.currentAction = null;
    char.remainder = 0;
  });

  // 初始决策：所有角色安排首次行动
  characters.forEach(char => scheduleAction(char));

  draw();
  addLog('系统', '战斗已重置，初始决策完成');
}

// ============ 初始化 ============
window.addEventListener('DOMContentLoaded', () => {
  // 战场 canvas
  const canvas = document.getElementById('battlefield-canvas');
  if (canvas) {
    canvas.width = BATTLEFIELD_COLS * CELL_SIZE;
    canvas.height = BATTLEFIELD_ROWS * CELL_SIZE;
  }
  // 时间轴 canvas
  const tlCanvas = document.getElementById('timeline-canvas');
  if (tlCanvas) {
    tlCanvas.width = tlCanvas.clientWidth || 800;
    tlCanvas.height = 60;
  }
  initBattlefield();
  resetBattle();
  setupControls();
});

function setupControls() {
  const btnPlay = document.getElementById('btn-play');
  if (btnPlay) btnPlay.addEventListener('click', () => { playing ? pauseBattle() : startBattle(); });

  const btnReset = document.getElementById('btn-reset');
  if (btnReset) btnReset.addEventListener('click', resetBattle);

  // 速度按钮
  SPEED_OPTIONS.forEach((spd, idx) => {
    const btn = document.getElementById(`btn-spd-${idx}`);
    if (btn) {
      btn.addEventListener('click', () => {
        speedIdx = idx;
        document.querySelectorAll('.speed-controls button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    }
  });

  // 键盘快捷键
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); playing ? pauseBattle() : startBattle(); }
    if (e.code === 'KeyR') resetBattle();
  });
}

// ============ 时间轴标尺渲染（完全静态标尺 + 头像流动）============
function drawTimeline() {
  const canvas = document.getElementById('timeline-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const poolW = W * 0.25;   // 行动池宽度 25%
  const fineW = W * 0.25;   // 精细区宽度 25%
  const compW = W * 0.50;   // 压缩区宽度 50%
  const barY = H * 0.15;
  const barH = H * 0.55;

  // ── 背景 ──
  // 行动池背景
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, barY, poolW, barH);
  // 精细区背景
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(poolW, barY, fineW, barH);
  // 压缩区背景
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(poolW + fineW, barY, compW, barH);

  // ── 边框 ──
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, barY, W, barH);

  // ── 精细区：10 段刻度 ──
  ctx.fillStyle = '#475569';
  ctx.font = '9px sans-serif';
  ctx.textAlign = 'center';
  for (let i = 0; i <= 10; i++) {
    const x = poolW + (i / 10) * fineW;
    ctx.beginPath();
    ctx.moveTo(x, barY);
    ctx.lineTo(x, barY + barH);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = i === 0 || i === 10 ? 2 : 1;
    ctx.stroke();
    // 刻度数字（每 2t 标注）
    if (i % 2 === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`${i}t`, x, barY + barH + 12);
    }
  }

  // ── 压缩区：关键刻度线 ──
  const keyTs = [20, 50, 100, 200, 300];
  keyTs.forEach(t => {
    const pct = compressionPercent(t);
    const x = (pct / 100) * W;
    if (x > poolW + fineW && x <= W) {
      ctx.beginPath();
      ctx.moveTo(x, barY);
      ctx.lineTo(x, barY + barH);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${t}t`, x, barY + barH + 12);
    }
  });

  // ── 行动池分隔线 ──
  ctx.beginPath();
  ctx.moveTo(poolW, barY - 4);
  ctx.lineTo(poolW, barY + barH + 4);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.stroke();

  // ── 精细区/压缩区分隔线 ──
  ctx.beginPath();
  ctx.moveTo(poolW + fineW, barY);
  ctx.lineTo(poolW + fineW, barY + barH);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.stroke();

  // ── 区域标签 ──
  ctx.fillStyle = '#64748b';
  ctx.font = '9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('行动池', poolW * 0.5, barY - 6);
  ctx.fillText('精细区(0~10t)', poolW + fineW * 0.5, barY - 6);
  ctx.fillText('压缩区', W - compW * 0.5, barY - 6);

  // ── 收集所有角色头像位置 ──
  // 行动池内的角色（R <= 0）
  const poolChars = characters.filter(c => c.alive && c.timelineOffset - currentTime <= 0)
    .sort((a, b) => a.remainder - b.remainder);

  // 标尺上的角色（R > 0）
  const barChars = characters.filter(c => c.alive && c.timelineOffset - currentTime > 0);

  // ── 绘制行动池内的头像 ──
  const poolAvatarW = Math.min(36, poolW / Math.max(poolChars.length, 1));
  poolChars.forEach((char, idx) => {
    const x = 4 + idx * (poolAvatarW + 2);
    const y = barY + barH * 0.5;
    drawAvatar(ctx, char, x, y, 6);
    // 残值标注
    ctx.fillStyle = '#fbbf24';
    ctx.font = '8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(char.remainder.toFixed(1), x, y + 12);
  });

  // ── 绘制标尺上的头像 ──
  barChars.forEach(char => {
    const pct = getAvatarXPercent(char.timelineOffset, currentTime);
    if (pct < 0 || pct > 100) return;
    const x = (pct / 100) * W;
    const y = barY + barH * 0.5;
    drawAvatar(ctx, char, x, y, 7);
  });

  // ── 当前时间指示器（红线，在行动池右端）──
  ctx.beginPath();
  ctx.moveTo(poolW, barY - 4);
  ctx.lineTo(poolW, barY + barH + 4);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2;
  ctx.stroke();

  // ── 时间文字 ──
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`当前：${Math.floor(currentTime)}t / ${TOTAL_TIME}t`, 4, H - 4);
}

// ============ 绘制单个头像（圆圈 + 职业图标 + 队伍色）============
function drawAvatar(ctx, char, x, y, r) {
  // 圆圈背景
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = FACTION_COLORS[char.faction] + '30';
  ctx.fill();
  ctx.strokeStyle = FACTION_COLORS[char.faction];
  ctx.lineWidth = 2;
  ctx.stroke();

  // 职业图标
  ctx.fillStyle = PROFESSIONS[char.profession].color;
  ctx.font = `${r + 2}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(PROFESSIONS[char.profession].icon, x, y);

  // 队伍编号
  ctx.fillStyle = '#fff';
  ctx.font = '7px sans-serif';
  ctx.fillText(char.faction === 'attacker' ? '攻' : '守', x, y - r - 3);
}
