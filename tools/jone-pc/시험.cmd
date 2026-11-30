@echo off
rem Run one J-ONE sync now and show the result (run install first)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0jone-sync.ps1" -Force
echo.
echo ---- log.txt (last 15 lines) ----
powershell.exe -NoProfile -Command "Get-Content -Encoding UTF8 -Tail 15 (Join-Path $env:LOCALAPPDATA 'HyeonjangOn\jone\log.txt') -ErrorAction SilentlyContinue"
echo.
pause
