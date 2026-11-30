# 현장ON J-ONE 자동 전송 — 점검 (점검.cmd가 실행): 어디서 막히는지 한 단계씩 보여 줌. 아무것도 바꾸지 않음
$ErrorActionPreference = 'Continue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Dir = Join-Path $env:LOCALAPPDATA 'HyeonjangOn\jone'
function Step($n, $t) { Write-Host ''; Write-Host "[$n] $t" -ForegroundColor Cyan }
function Probe($url) {
  try { $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 15; Write-Host "  응답 $($r.StatusCode) — 접속됨" -ForegroundColor Green }
  catch {
    $c = $null; try { $c = [int]$_.Exception.Response.StatusCode } catch {}
    if ($c) { Write-Host "  응답 $c — 접속은 됨" -ForegroundColor Green } else { Write-Host "  접속 안 됨: $($_.Exception.Message)" -ForegroundColor Red }
  }
}
Step 1 'PowerShell'
Write-Host "  버전 $($PSVersionTable.PSVersion) · 실행 정책 $(Get-ExecutionPolicy) · 사용자 $env:USERNAME"
Step 2 '설치 상태'
Write-Host "  계정 파일: $(if (Test-Path (Join-Path $Dir 'jone.cred')) { '있음' } else { '없음 (설치.cmd 먼저)' })"
Write-Host "  작업 스케줄러: $(if (Get-ScheduledTask -TaskName 'HyeonjangOn JONE' -ErrorAction SilentlyContinue) { '등록됨' } else { '없음' })"
try { $sec = Get-Content (Join-Path $Dir 'jone.cred') -ErrorAction Stop | ConvertTo-SecureString; Write-Host '  계정 파일 풀기: 됨' -ForegroundColor Green } catch { Write-Host "  계정 파일 풀기 실패: $($_.Exception.Message)" -ForegroundColor Red }
Step 3 '현장ON 서버 접속'
Probe 'https://hyeonjang-on.lj2.workers.dev/api/dash'
Step 4 'J-ONE 접속'
Probe 'https://next.mykosha.com/'
Step 5 '최근 기록 (log.txt)'
Get-Content -Encoding UTF8 -Tail 10 (Join-Path $Dir 'log.txt') -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "  $_" }
Write-Host ''
Write-Host '이 화면을 찍어서 보내 주세요.' -ForegroundColor Yellow
