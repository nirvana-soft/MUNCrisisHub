@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22.5 or newer is required. Install it from https://nodejs.org/ and try again.
  pause
  exit /b 1
)
if "%PORT%"=="" set PORT=5180
echo Starting MUN Crisis Hub
echo   Type "restart" (or "rs") and press Enter to restart the server.
echo   Type "quit" or press Ctrl+C to stop.
node tools\run-server.mjs
pause
