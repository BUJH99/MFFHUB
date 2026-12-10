@echo off
setlocal
cd /d "%~dp0"
start "" /b powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -STA -File "%~dp0scripts\windows\mff-launcher-gui.ps1"
exit /b 0
