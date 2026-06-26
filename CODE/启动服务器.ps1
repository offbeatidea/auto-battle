# 九宫对阵 - 启动本地服务器（PowerShell）
# 双击运行，自动启动服务器并打开浏览器

$port = 8081
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "================================" -ForegroundColor Cyan
Write-Host "   九宫对阵 - 启动本地服务器" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

# 检查端口是否被占用
$existing = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
if ($existing) {
    Write-Host "[警告] 端口 $port 已被占用，尝试关闭..." -ForegroundColor Yellow
    Stop-Process -Id $existing.OwningProcess -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
}

# 优先用 Node.js，否则用 Python
$useNode = Get-Command node -ErrorAction SilentlyContinue
$usePython = Get-Command python -ErrorAction SilentlyContinue

if ($useNode) {
    Write-Host "使用 Node.js 启动服务器，端口 $port..." -ForegroundColor Green
    $serverCode = @"
const http = require('http');
const fs = require('fs');
const path = require('path');
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'};
const s = http.createServer((req, res) => {
  let fp = path.join('.', req.url === '/' ? 'index.html' : req.url);
  try {
    const c = fs.readFileSync(fp);
    res.writeHead(200, {'Content-Type': mime[path.extname(fp)] || 'text/plain'});
    res.end(c);
  } catch(e) { res.writeHead(404); res.end('Not Found'); }
});
s.listen($port, '127.0.0.1', () => console.log('服务器运行中：http://127.0.0.1:$port'));
setInterval(()=>{}, 1e8);
"@
    Start-Process "http://127.0.0.1:$port/index.html"
    Set-Location $root
    node -e $serverCode
} elseif ($usePython) {
    Write-Host "使用 Python 启动服务器，端口 $port..." -ForegroundColor Green
    Start-Process "http://127.0.0.1:$port/index.html"
    Set-Location $root
    python -m http.server $port
} else {
    Write-Host "[错误] 未找到 Node.js 或 Python，请先安装其中之一。" -ForegroundColor Red
    pause
}
