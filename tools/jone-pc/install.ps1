# 현장ON J-ONE 자동 전송 — 설치 (설치.cmd가 실행). 관리자 권한 필요 없음.
# 하는 일: ① 프로그램을 %LOCALAPPDATA%\HyeonjangOn\jone 에 복사 ② J-ONE 계정·전송 키를 이 사용자만 풀 수 있게 암호화해 저장
#          ③ 작업 스케줄러에 'HyeonjangOn JONE' 등록 (매일 06:00부터 30분마다 18:30까지 + 08:20, 꺼져 있다 켜지면 한 번)
#          ④ 지금 한 번 실행해 결과를 보여 줌
$ErrorActionPreference = 'Stop'
$Src = Split-Path -Parent $MyInvocation.MyCommand.Path
$Dir = Join-Path $env:LOCALAPPDATA 'HyeonjangOn\jone'
$Server = 'https://hyeonjang-on.lj2.workers.dev'
$Task = 'HyeonjangOn JONE'

Write-Host ''
Write-Host '=== 현장ON J-ONE 자동 전송 설치 ===' -ForegroundColor Cyan
Write-Host '사무실 PC가 J-ONE 출입시간을 읽어 현장ON 안전현황으로 보냅니다. (읽기만, 연락처 제외)'
Write-Host ''
New-Item -ItemType Directory -Force -Path $Dir | Out-Null
Copy-Item -Path (Join-Path $Src 'jone-sync.ps1'), (Join-Path $Src 'run.vbs') -Destination $Dir -Force

$id = (Read-Host 'J-ONE 아이디').Trim()
$pwS = Read-Host 'J-ONE 비밀번호 (입력해도 화면에 안 보임)' -AsSecureString
do {
  $key = (Read-Host '현장ON 전송 키 (현장ON 설정 → 데이터·백업 → 전송 키 새로 만들기)').Trim()
  if ($key -notmatch '^[a-f0-9]{48}$') { Write-Host '키 모양이 아닙니다. 복사한 48자리를 그대로 붙여 넣으세요.' -ForegroundColor Yellow }
} while ($key -notmatch '^[a-f0-9]{48}$')

$b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($pwS)
try { $pw = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
$cfg = @{ id = $id; pw = $pw; key = $key; server = $Server } | ConvertTo-Json -Compress
ConvertTo-SecureString $cfg -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -Path (Join-Path $Dir 'jone.cred') -Encoding ASCII
$pw = $null; $cfg = $null
Remove-Item -Path (Join-Path $Dir 'state.txt') -ErrorAction SilentlyContinue

# run.vbs는 보안 프로그램(에스원 앱 격리)에 막혀 0xc0000142 오류가 나서, jone-sync.ps1을 바로 실행 (Windows 11은 창 없이)
$ps1 = Join-Path $Dir 'jone-sync.ps1'
if ([Environment]::OSVersion.Version.Build -ge 22000) { $action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$ps1`"" }
else { $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$ps1`"" }
$rep = New-ScheduledTaskTrigger -Once -At 06:00 -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration (New-TimeSpan -Hours 12 -Minutes 31)
$t1 = New-ScheduledTaskTrigger -Daily -At 06:00; $t1.Repetition = $rep.Repetition
$t2 = New-ScheduledTaskTrigger -Daily -At 08:20
$set = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $Task -Action $action -Trigger $t1, $t2 -Settings $set -Description '현장ON: J-ONE 출입시간을 읽어 안전현황으로 보냄 (tools/jone-pc)' -Force | Out-Null
Write-Host ''
Write-Host "작업 스케줄러에 '$Task' 등록됨." -ForegroundColor Green
Write-Host '지금 한 번 실행해 봅니다…'
Write-Host ''
$ErrorActionPreference = 'Continue'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Dir 'jone-sync.ps1') -Force 2>&1 | ForEach-Object { Write-Host $_ }
Write-Host "(끝난 코드: $LASTEXITCODE)"
Write-Host ''
Write-Host "기록 파일: $Dir\log.txt"
Write-Host '위에 "출입 N명 보냄"이 나오면 끝입니다. 현장ON 안전현황 화면에 숫자가 나옵니다.' -ForegroundColor Cyan
