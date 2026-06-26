// 战斗日志模块 — 九宫对阵 v1.0.0

const logEntries = [];
const MAX_LOG = 200;

const logEl = () => document.getElementById('log-entries');

/**
 * 添加日志
 * @param {string} category - '系统' | 'AI' | '战斗'
 * @param {string} text
 */
export function addLog(category, text) {
  const entry = {
    t: Date.now(),
    category,
    text
  };
  logEntries.push(entry);
  if (logEntries.length > MAX_LOG) logEntries.shift();
  renderLog();
}

/**
 * 清空日志
 */
export function clearLog() {
  logEntries.length = 0;
  renderLog();
}

/**
 * 渲染日志到 DOM
 */
function renderLog() {
  const el = logEl();
  if (!el) return;

  // 只显示最近 50 条
  const recent = logEntries.slice(-50);

  // 用 DocumentFragment 减少重绘
  const frag = document.createDocumentFragment();

  recent.forEach(entry => {
    const div = document.createElement('div');
    div.classList.add('log-entry', `log-${entry.category}`);

    const catSpan = document.createElement('span');
    catSpan.classList.add('log-cat');
    catSpan.textContent = entry.category;

    const textSpan = document.createElement('span');
    textSpan.classList.add('log-text');
    textSpan.textContent = entry.text;

    div.appendChild(catSpan);
    div.appendChild(textSpan);
    frag.appendChild(div);
  });

  el.innerHTML = '';
  el.appendChild(frag);

  // 自动滚动到底部
  el.scrollTop = el.scrollHeight;
}

/**
 * 获取所有日志（供调试用）
 */
export function getLogs() {
  return [...logEntries];
}
