// 渲染器 — 九宫对阵 v1.0.0

import { BATTLEFIELD_COLS, BATTLEFIELD_ROWS, CELL_SIZE, ATTACKER_ZONE, DEFENDER_ZONE, PROFESSIONS, FACTION_COLORS } from './config.js';
import { gridToPixel } from './grid.js';

let canvasEl = null;
let ctxEl = null;

// ============ 战场网格 ============
export function initBattlefield() {
  canvasEl = document.getElementById('battlefield-canvas');
  if (canvasEl) {
    canvasEl.width = BATTLEFIELD_COLS * CELL_SIZE;
    canvasEl.height = BATTLEFIELD_ROWS * CELL_SIZE;
    ctxEl = canvasEl.getContext('2d');
  }
}

export function drawBattlefield(ctxParam) {
  const ctx = ctxParam || ctxEl;
  if (!ctx) return;

  // 清空
  ctx.clearRect(0, 0, BATTLEFIELD_COLS * CELL_SIZE, BATTLEFIELD_ROWS * CELL_SIZE);

  for (let col = 1; col <= BATTLEFIELD_COLS; col++) {
    for (let row = 1; row <= BATTLEFIELD_ROWS; row++) {
      const x = (col - 1) * CELL_SIZE;
      const y = (BATTLEFIELD_ROWS - row) * CELL_SIZE;

      // 初始区域着色
      let bgColor = '#fafafa';
      const inAttackerZone = ATTACKER_ZONE.x.includes(col) && ATTACKER_ZONE.y.includes(row);
      const inDefenderZone = DEFENDER_ZONE.x.includes(col) && DEFENDER_ZONE.y.includes(row);
      if (inAttackerZone) bgColor = '#fff0f0';
      else if (inDefenderZone) bgColor = '#f0f8ff';

      ctx.fillStyle = bgColor;
      ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
      ctx.strokeStyle = '#ddd';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, CELL_SIZE, CELL_SIZE);

      // 坐标标签
      ctx.fillStyle = '#bbb';
      ctx.font = '10px monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`${col},${row}`, x + CELL_SIZE - 4, y + 2);
    }
  }
}

// ============ 角色渲染 ============
export function drawCharacters(charactersParam, currentTime) {
  const ctx = ctxEl;
  if (!ctx) return;
  const chars = charactersParam || [];

  chars.forEach(char => {
    if (!char.alive) return;

    const pixel = gridToPixel(char.pos.x, char.pos.y);

    // 角色圆圈
    ctx.beginPath();
    ctx.arc(pixel.px, pixel.py, 16, 0, Math.PI * 2);
    ctx.fillStyle = FACTION_COLORS[char.faction] + '40';
    ctx.fill();
    ctx.strokeStyle = FACTION_COLORS[char.faction];
    ctx.lineWidth = 2;
    ctx.stroke();

    // 职业图标
    ctx.fillStyle = PROFESSIONS[char.profession] ? PROFESSIONS[char.profession].color : '#fff';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const icon = PROFESSIONS[char.profession] ? PROFESSIONS[char.profession].icon : '?';
    ctx.fillText(icon, pixel.px, pixel.py);

    // 名字
    ctx.fillStyle = '#eee';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(char.name, pixel.px, pixel.py - 22);

    // HP 条
    const hpW = 36;
    const hpH = 4;
    const hpX = pixel.px - hpW / 2;
    const hpY = pixel.py + 20;
    ctx.fillStyle = '#333';
    ctx.fillRect(hpX, hpY, hpW, hpH);
    const hpRatio = Math.max(0, char.hp / char.maxHP);
    ctx.fillStyle = hpRatio > 0.5 ? '#2ecc71' : hpRatio > 0.25 ? '#f1c40f' : '#e74c3c';
    ctx.fillRect(hpX, hpY, hpW * hpRatio, hpH);
  });
}

// ============ 移动箭头 ============
export function drawMoveArrow(charactersParam, currentTime) {
  const ctx = ctxEl;
  if (!ctx) return;
  const chars = charactersParam || [];

  chars.forEach(char => {
    if (!char.alive || !char.currentAction) return;
    const action = char.currentAction;
    if (action.type !== 'move') return;
    if (action.judged) return;

    const fromPixel = gridToPixel(char.pos.x, char.pos.y);
    const toPixel = gridToPixel(action.targetPos.x, action.targetPos.y);

    ctx.beginPath();
    ctx.moveTo(fromPixel.px, fromPixel.py);
    ctx.lineTo(toPixel.px, toPixel.py);
    ctx.strokeStyle = FACTION_COLORS[char.faction] + '80';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 箭头头部
    const angle = Math.atan2(toPixel.py - fromPixel.py, toPixel.px - fromPixel.px);
    const headLen = 10;
    ctx.beginPath();
    ctx.moveTo(toPixel.px, toPixel.py);
    ctx.lineTo(toPixel.px - headLen * Math.cos(angle - Math.PI / 6), toPixel.py - headLen * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(toPixel.px, toPixel.py);
    ctx.lineTo(toPixel.px - headLen * Math.cos(angle + Math.PI / 6), toPixel.py - headLen * Math.sin(angle + Math.PI / 6));
    ctx.strokeStyle = FACTION_COLORS[char.faction];
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}

// ============ 攻击指示器 ============
export function drawAttackIndicator(charactersParam, currentTime) {
  const ctx = ctxEl;
  if (!ctx) return;
  const chars = charactersParam || [];

  chars.forEach(char => {
    if (!char.alive || !char.currentAction) return;
    const action = char.currentAction;
    if (action.type !== 'attack-slash' && action.type !== 'attack-arrow') return;
    if (action.judged) return;

    const targetPos = action.targetPos;
    if (!targetPos) return;
    const pixel = gridToPixel(targetPos.x, targetPos.y);

    ctx.beginPath();
    ctx.arc(pixel.px, pixel.py, 18, 0, Math.PI * 2);
    ctx.strokeStyle = '#e74c3c';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}

// ============ 箭矢投射物 ============
export function drawProjectiles(projectilesParam, currentTime) {
  const ctx = ctxEl;
  if (!ctx) return;
  const projs = projectilesParam || [];

  projs.forEach(proj => {
    if (proj.landed) return;
    const px = proj.fromX + (proj.toX - proj.fromX) * proj.progress;
    const py = proj.fromY + (proj.toY - proj.fromY) * proj.progress;

    ctx.beginPath();
    ctx.arc(px, py, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#f1c40f';
    ctx.fill();
  });
}

// ============ 脚底倒计时 ============
export function drawCountdown(charactersParam, currentTime) {
  const ctx = ctxEl;
  if (!ctx) return;
  const chars = charactersParam || [];

  chars.forEach(char => {
    if (!char.alive) return;
    if (!char.currentAction) return;

    const action = char.currentAction;
    const pixel = gridToPixel(char.pos.x, char.pos.y);

    const remaining = Math.max(0, action.endT - currentTime);
    if (remaining <= 0) return;

    const ratio = Math.min(1, remaining / 10);
    const radius = 8;
    const cx = pixel.px;
    const cy = pixel.py + 22;

    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2);
    ctx.strokeStyle = ratio > 0.5 ? '#2ecc71' : '#e74c3c';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(Math.ceil(remaining).toString(), cx, cy);
  });
}
