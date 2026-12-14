@echo off
chcp 65001 >nul
setlocal
set "NODE_OPTIONS="
set "NODE_PATH="
"%~dp0tabellen\node.exe" "%~dp0install.cjs"
pause
