@echo off
rem Step-by-step check: PowerShell, install, server and J-ONE connection, recent log (changes nothing)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0check.ps1"
echo.
pause
