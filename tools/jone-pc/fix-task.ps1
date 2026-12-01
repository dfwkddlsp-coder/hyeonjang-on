# 현장ON J-ONE 자동 전송 — 작업 스케줄러 고치기 (작업고침.cmd가 실행)
# run.vbs가 보안 프로그램에 막혀 powershell 오류(0xc0000142)가 날 때: run.vbs 없이 jone-sync.ps1을 바로 실행하게 등록을 바꿈.
# jone-sync.ps1과 저장한 계정은 그대로 둠.
$ErrorActionPreference = 'Stop'
$Dir = Join-Path $env:LOCALAPPDATA 'HyeonjangOn\jone'
$Task = 'HyeonjangOn JONE'
$ps1 = Join-Path $Dir 'jone-sync.ps1'
if (-not (Test-Path $ps1)) { Write-Host '설치가 안 되어 있습니다. 설치.cmd를 먼저 실행하세요.' -ForegroundColor Yellow; exit 1 }
# Windows 11: conhost --headless 로 검은 창 없이 실행. 안 되는 Windows면 창을 최소화해 실행
$headless = [Environment]::OSVersion.Version.Build -ge 22000
if ($headless) {
  $action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$ps1`""
} else {
  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$ps1`""
}
$rep = New-ScheduledTaskTrigger -Once -At 06:00 -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration (New-TimeSpan -Hours 12 -Minutes 31)
$t1 = New-ScheduledTaskTrigger -Daily -At 06:00; $t1.Repetition = $rep.Repetition
$t2 = New-ScheduledTaskTrigger -Daily -At 08:20
$set = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $Task -Action $action -Trigger $t1, $t2 -Settings $set -Description '현장ON: J-ONE 출입시간을 읽어 안전현황으로 보냄 (tools/jone-pc)' -Force | Out-Null
Write-Host "작업 스케줄러 '$Task'를 고쳤습니다 (run.vbs 안 씀$(if ($headless) { ', 창 없이' } else { '' }))." -ForegroundColor Green
Write-Host '작업 스케줄러로 지금 한 번 실행해 봅니다…'
$before = (Get-Item (Join-Path $Dir 'log.txt') -ErrorAction SilentlyContinue).LastWriteTime
Start-ScheduledTask -TaskName $Task
for ($i = 0; $i -lt 45; $i++) {
  Start-Sleep -Seconds 2
  $now = (Get-Item (Join-Path $Dir 'log.txt') -ErrorAction SilentlyContinue).LastWriteTime
  if ($now -and $now -ne $before) { break }
}
Write-Host ''
Write-Host '---- 최근 기록 ----'
Get-Content -Encoding UTF8 -Tail 4 (Join-Path $Dir 'log.txt') -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "  $_" }
Write-Host ''
Write-Host '맨 아래 줄에 방금 시각의 "출입 N명 보냄"이 있으면 끝입니다.' -ForegroundColor Cyan
