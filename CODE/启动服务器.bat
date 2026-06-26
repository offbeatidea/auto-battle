@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ================================
echo   JiuGong DuiZhen - Start Server
echo ================================
echo.

REM Try Node.js first
where node >nul 2>&1
if %errorlevel% == 0 (
  echo [OK] Found Node.js, starting server on port 8081...
  start "" "http://127.0.0.1:8081/index.html"
  node server.js
  goto :end
)

REM Try Python
where python >nul 2>&1
if %errorlevel% == 0 (
  echo [OK] Found Python, starting server on port 8081...
  start "" "http://127.0.0.1:8081/index.html"
  python -m http.server 8081
  goto :end
)

echo.
echo [ERROR] Node.js or Python not found.
echo Please install Node.js or Python, then try again.
echo.
pause

:end
