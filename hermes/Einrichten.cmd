@echo off
chcp 65001 >nul
setlocal
set "NODE_OPTIONS="
set "NODE_PATH="
"%~dp0tabellen\node.exe" "%~dp0install.cjs"
echo.
echo Bitte drücken Sie eine Taste, um dieses Fenster zu schließen.
pause >nul
