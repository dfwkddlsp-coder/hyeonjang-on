# 현장ON J-ONE 자동 전송 — 제거 (제거.cmd가 실행): 작업 스케줄러 등록과 저장한 계정·기록을 지움
$Dir = Join-Path $env:LOCALAPPDATA 'HyeonjangOn\jone'
Unregister-ScheduledTask -TaskName 'HyeonjangOn JONE' -Confirm:$false -ErrorAction SilentlyContinue
Remove-Item -Path $Dir -Recurse -Force -ErrorAction SilentlyContinue
Write-Host '현장ON J-ONE 자동 전송을 지웠습니다. (현장ON 설정 → 데이터·백업에서 전송 키도 끄세요)' -ForegroundColor Green
