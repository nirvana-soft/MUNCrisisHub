@echo off
setlocal
cd /d "%~dp0"
node tools\set-password.mjs %*
pause
