@echo off
rem Re-register the scheduled task to run jone-sync.ps1 directly (without run.vbs)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0fix-task.ps1"
echo.
pause
