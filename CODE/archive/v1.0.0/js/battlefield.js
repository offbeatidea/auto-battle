// 战场地图渲染 — 九宫对阵

import { BATTLEFIELD_COLS, BATTLEFIELD_ROWS, CELL_SIZE, ATTACKER_ZONE, DEFENDER_ZONE, NEUTRAL_COL } from './config.js';
import { gridToPixel } from './grid.js';

export class Battlefield {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.canvas.width = BATTLEFIELD_COLS * CELL_SIZE;
    this.canvas.height = BATTLEFIELD_ROWS * CELL_SIZE;
  }

  /**
   * 渲染整个战场
   * @param {Array} characters - 所有角色
   * @param {Object} selectedChar - 当前选中的角色（可选，用于高亮）
   */
  render(characters, selectedChar = null) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // 1. 画格子
    for (let col = 1; col <= BATTLEFIELD_COLS; col++) {
      for (let row = 1; row <= BATTLEFIELD_ROWS; row++) {
        this._drawCell(col, row, characters, selectedChar);
      }
    }

    // 2. 画格子线
    this._drawGridLines();
  }

  _drawCell(col, row, characters, selectedChar) {
    const ctx = this.ctx;
    const { px, py } = gridToPixel(col, row);
    const x = (col - 1) * CELL_SIZE;
    const y = (BATTLEFIELD_ROWS - row) * CELL_SIZE;

    // 判断格子类型，决定背景色
    let bgColor = '#fafafa'; // 默认：中立区

    const inAttackerZone = ATTACKER_ZONE.x.includes(col) && ATTACKER_ZONE.y.includes(row);
    const inDefenderZone = DEFENDER_ZONE.x.includes(col) && DEFENDER_ZONE.y.includes(row);

    if (inAttackerZone) {
      bgColor = '#ffeaea'; // 进攻方初始区（淡红）
    } else if (inDefenderZone) {
      bgColor = '#eaf4ff'; // 防守方初始区（淡蓝）
    }

    // 画背景
    ctx.fillStyle = bgColor;
    ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);

    // 画边框
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, CELL_SIZE, CELL_SIZE);

    // 画坐标标签（调试用）
    ctx.fillStyle = '#bbb';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(`${col},${row}`, x + CELL_SIZE - 4, y + 2);
  }

  _drawGridLines() {
    const ctx = this.ctx;
    ctx.strokeStyle = '#ccc';
    ctx.lineWidth = 1;

    // 竖线
    for (let c = 0; c <= BATTLEFIELD_COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * CELL_SIZE, 0);
      ctx.lineTo(c * CELL_SIZE, this.canvas.height);
      ctx.stroke();
    }

    // 横线
    for (let r = 0; r <= BATTLEFIELD_ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * CELL_SIZE);
      ctx.lineTo(this.canvas.width, r * CELL_SIZE);
      ctx.stroke();
    }
  }

  /**
   * 获取点击位置对应的格子坐标
   */
  getGridAtPixel(canvasX, canvasY) {
    return {
      x: Math.floor(canvasX / CELL_SIZE) + 1,
      y: BATTLEFIELD_ROWS - Math.floor(canvasY / CELL_SIZE)
    };
  }
}
