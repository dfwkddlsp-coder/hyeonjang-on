# 현장ON — J-ONE 출입시간을 읽어 현장ON 안전현황으로 보냄 (사무실 PC, 작업 스케줄러가 06:00~18:30 30분마다 + 08:20 실행)
# - J-ONE에는 로그인하고 '출입시간 조회'를 읽기만 함. 저장·수정·승인 같은 요청은 없음.
# - 보내는 칸: 성명, 생년월일, 협력사, 출근, 퇴근. 연락처는 보내지 않음.
# - 계정·전송 키: 같은 폴더 jone.cred (이 PC의 이 Windows 사용자만 풀 수 있게 암호화, DPAPI).
# - 로그인이 거절되면(비밀번호 바뀜 등) 그날은 다시 시도하지 않음 → 계정 잠김 방지. 설치.cmd를 다시 실행하면 재개.
param([switch]$Force)   # -Force: 시간·실패 대기를 무시하고 지금 한 번 (설치 직후 확인용)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Dir = Join-Path $env:LOCALAPPDATA 'HyeonjangOn\jone'   # 설치.cmd가 계정을 저장한 곳 (시험.cmd로 압축 푼 폴더에서 돌려도 같은 계정을 씀)
New-Item -ItemType Directory -Force -Path $Dir | Out-Null
$CredFile = Join-Path $Dir 'jone.cred'
$StateFile = Join-Path $Dir 'state.txt'
$LogFile = Join-Path $Dir 'log.txt'
$Jone = 'https://next.mykosha.com'
$SiteKeys = 'COMPANY_ID','PROJ_CODE','PROJ_NAME','PROJ_DEPT_NO','PROJ_DEPT_NM','PC_CD','P_COMPANY_ID','P_COMPANY_NM','P_PROJ_CODE','P_PROJ_NAME','P_PROJ_DEPT_NO','P_PROJ_DEPT_NM'
$Page = 1000

function Write-Log([string]$m) {
  $line = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '  ' + $m
  Add-Content -Path $LogFile -Value $line -Encoding UTF8
  $all = @(Get-Content -Path $LogFile -Encoding UTF8)
  if ($all.Count -gt 400) { $all | Select-Object -Last 300 | Set-Content -Path $LogFile -Encoding UTF8 }
  Write-Host $line
}
function Read-State {
  $s = @{ failDate = ''; fmt = 'compact' }
  if (Test-Path $StateFile) { foreach ($l in Get-Content $StateFile) { $kv = $l -split '=', 2; if ($kv.Count -eq 2) { $s[$kv[0]] = $kv[1] } } }
  return $s
}
function Save-State($s) { ($s.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) | Set-Content -Path $StateFile -Encoding ASCII }
function Read-Cred {
  $sec = Get-Content -Path $CredFile | ConvertTo-SecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
  try { return ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) | ConvertFrom-Json) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
# JSON 보내고 받은 글을 UTF-8로 읽음 (PowerShell 5.1은 글자 깨짐 방지를 위해 직접 읽어야 함)
function Send-Json([string]$url, $obj, $session, $headers) {
  $p = @{ Uri = $url; Method = 'Post'; Body = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Depth 6 -Compress));
          ContentType = 'application/json; charset=UTF-8'; UseBasicParsing = $true; TimeoutSec = 20 }
  if ($session) { $p.WebSession = $session }
  if ($headers) { $p.Headers = $headers }
  $r = Invoke-WebRequest @p
  $ms = $r.RawContentStream; $ms.Position = 0
  return (New-Object IO.StreamReader($ms, [Text.Encoding]::UTF8)).ReadToEnd()
}
function First($v) { if ($v -is [array]) { if ($v.Count) { return $v[0] } else { return $null } } return $v }
function Push($cred, $body) {
  $txt = Send-Json ($cred.server.TrimEnd('/') + '/api/jone/push') $body $null @{ Authorization = 'Bearer ' + $cred.key }
  return ($txt | ConvertFrom-Json)
}

$st = Read-State
$now = Get-Date
$today = $now.ToString('yyyy-MM-dd')
if (-not $Force) {
  if ($now.Hour -lt 6 -or $now.Hour -ge 19) { exit 0 }
  if ($st.failDate -eq $today) { exit 0 }   # 오늘 로그인이 거절됨 → 내일까지 쉼
}
if (-not (Test-Path $CredFile)) { Write-Log '계정 파일이 없습니다. 설치.cmd를 다시 실행하세요.'; exit 1 }
$cred = Read-Cred

# 1) J-ONE 로그인
Write-Host "J-ONE 로그인 중… (최대 20초)"
$s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
try {
  $lj = (Send-Json "$Jone/common/login.do" @{ wdmScLogin = @{ USER_ID = $cred.id; PASS_ID = $cred.pw } } $s) | ConvertFrom-Json
} catch {
  $m = "J-ONE에 접속하지 못했습니다: $($_.Exception.Message)"
  Write-Log $m; try { Push $cred @{ err = $m } | Out-Null } catch {}
  exit 1
}
$info = First $lj.wdmLogin
if (-not $info) {
  $msg = @($lj.rsMsg, $lj.msg, $lj.message) | Where-Object { $_ } | Select-Object -First 1
  $m = "J-ONE 로그인 거절" + $(if ($msg) { ": $msg" } else { '' }) + " — 오늘은 다시 시도하지 않습니다 (비밀번호가 바뀌었으면 설치.cmd 다시 실행)"
  $st.failDate = $today; Save-State $st
  Write-Log $m; try { Push $cred @{ err = $m } | Out-Null } catch {}
  exit 1
}
$site = @{}; foreach ($k in $SiteKeys) { $v = $info.$k; $site[$k] = $(if ($null -eq $v) { '' } else { $v }) }

# 우리 현장 코드: J-ONE '출입시간 조회' 화면이 보내는 값 그대로 (2026-12-01 운영자가 개발자 도구에서 복사)
#   로그인 응답에는 현장 정보가 없어서 고정값을 씀. 현장이 바뀌면 이 네 줄만 고치면 됨
$Site = [ordered]@{ COMPANY_ID = 312727; PROJ_CODE = 'R0065'; PROJ_NAME = '인천검단AA25BL 공동주택 신축공사'; PROJ_DEPT_NO = 79388;
  PROJ_DEPT_NM = '인천검단AA25BL 공동주택 신축공사'; PC_CD = 'P'; P_COMPANY_ID = ''; P_COMPANY_NM = ''; P_PROJ_CODE = ''; P_PROJ_NAME = ''; P_PROJ_DEPT_NO = ''; P_PROJ_DEPT_NM = '' }
foreach ($k in $SiteKeys) { $v = $info.$k; if ($null -ne $v -and "$v" -ne '') { $Site[$k] = $v } }   # 로그인 응답에 값이 오면 그쪽을 씀
$site = $Site
$projNote = "현장 [$($site.PROJ_NAME)]"

# 2) 하루치 출입시간 (1000줄씩)
function Get-Day([string]$date, [string]$fmt) {
  $d = $(if ($fmt -eq 'compact') { $date -replace '-', '' } else { $date })
  $rows = New-Object System.Collections.ArrayList; $seen = @{}
  for ($idx = 1; $idx -lt 20000; $idx += $Page) {   # J-ONE은 1번째 줄부터 셈
    $q = [ordered]@{}; foreach ($k in $site.Keys) { $q[$k] = $site[$k] }
    $q.LAZY_IDX = $idx; $q.LAZY_LTH = $Page; $q.WORK_BEG_DATE = $d; $q.WORK_END_DATE = $d
    $q.COOP_COMPANY_ID = ''; $q.COOP_COMPANY_NAME = ''; $q.MOBILE_PL_AUTH_STS = 'ALL'; $q.NACDNT_TF = 'ALL'; $q.DLY_WK_TF = 'ALL'; $q.COND_TEXT = ''
    $j = (Send-Json "$Jone/wtlb/rtrvCmgTime/selectMain.do" @{ wdmScAll = $q } $s) | ConvertFrom-Json
    if ($null -eq $j.wdlMain) { throw '출입시간 조회 응답에 목록이 없습니다' }
    $list = @($j.wdlMain)
    foreach ($x in $list) {
      $key = "$($x.WK_NO)|$($x.WK_NAME)|$($x.BD)|$($x.WORK_DATE)|$($x.ATTEND_TIME)"
      if ($seen.ContainsKey($key) -or -not "$($x.WK_NAME)".Trim()) { continue }
      $seen[$key] = 1
      [void]$rows.Add([ordered]@{ n = "$($x.WK_NAME)".Trim(); b = "$($x.BD)".Trim(); co = "$($x.COOP_COMPANY_NAME)".Trim(); t = "$($x.ATTEND_TIME)".Trim(); o = "$($x.LO_TIME)".Trim() })
    }
    if ($list.Count -lt $Page) { break }
  }
  return ,$rows
}

$dates = @($today); if ($now.Hour -lt 7) { $dates = @($now.AddDays(-1).ToString('yyyy-MM-dd'), $today) }
foreach ($date in $dates) {
  $diag = $null
  try {
    Write-Host "$date 출입시간 읽는 중…"
    $alt = $(if ($st.fmt -eq 'compact') { 'dash' } else { 'compact' })
    try { $rows = Get-Day $date $st.fmt }
    catch { $rows = Get-Day $date $alt; $st.fmt = $alt; Save-State $st }
    if (@($rows).Count -eq 0 -and $date -eq $today) {
      # 0명이면 다른 날짜 모양도 해 보고, 그래도 0명이면 원인 확인용 정보(칸 이름·건수, 개인정보 없음)를 현장ON에 남김
      $n2 = 0; try { $r2 = Get-Day $date $alt; $n2 = @($r2).Count; if ($n2 -gt 0) { $rows = $r2; $st.fmt = $alt; Save-State $st } } catch { $n2 = -1 }
      if (@($rows).Count -eq 0) {
        $filled = ($SiteKeys | Where-Object { "$($site[$_])" }) -join ','
        $names = @($info.PSObject.Properties.Name) -join ','
        $diag = "확인용: 오늘 0명 · $projNote · 채운 현장칸[$filled] · 날짜 $($st.fmt)=0 $alt=$n2 · 로그인칸[$names]"
      }
    }
    Write-Host "$date 출입 $(@($rows).Count)명 → 현장ON으로 보내는 중…"
    $r = Push $cred @{ date = $date; rows = @($rows) }
    Write-Log "$date 출입 $($r.n)명 보냄"
    if ($diag) { Write-Log $diag; Push $cred @{ err = $diag } | Out-Null }
  } catch {
    $m = "$date 출입시간을 읽거나 보내지 못했습니다: $($_.Exception.Message)"
    Write-Log $m; try { Push $cred @{ err = $m } | Out-Null } catch {}
  }
}

# 3) 안전작업허가 요청·승인 (조회만. 승인·반려·저장은 안 함)
#    어제~내일에 허가기간이 걸친 건, 대상작업마다 한 줄. 보내는 칸: 상태·기간·업체·대상·장소·내용 (사람 이름·연락처 없음). 반려된 건은 뺌
#    2026-12-04 운영자가 개발자 도구에서 확인: selectSafOpList.do(신청 목록) → selectTgtOpList.do(한 건의 대상작업)
function Fmt-DT([string]$d, [string]$t) {
  $d = "$d".Trim(); if ($d.Length -ne 8) { return '' }
  $r = $d.Substring(0, 4) + '-' + $d.Substring(4, 2) + '-' + $d.Substring(6, 2)
  $t = "$t".Trim(); if ($t.Length -eq 4) { $r += ' ' + $t.Substring(0, 2) + ':' + $t.Substring(2, 2) }
  return $r
}
$PermUrl = "$Jone/sfas/regCompanySafetyOperationPermissionDemandConfirm"
try {
  Write-Host "안전작업허가 읽는 중…"
  $lo = $now.AddDays(-1).ToString('yyyyMMdd'); $hi = $now.AddDays(1).ToString('yyyyMMdd')
  $permits = New-Object System.Collections.ArrayList; $seenDem = @{}
  foreach ($ym in @($now.AddMonths(-1).ToString('yyyyMM'), $now.ToString('yyyyMM'))) {
    $q = [ordered]@{}; foreach ($k in $site.Keys) { if ($k -ne 'COMPANY_ID') { $q[$k] = $site[$k] } }
    $q.OP_YM = $ym; $q.STS_CODE = 'ALL'; $q.PERM_NO = ''; $q.CFMOR_USER_NAME = ''
    $j = (Send-Json "$PermUrl/selectSafOpList.do" @{ wdmScAll = $q } $s) | ConvertFrom-Json
    if ("$($j.rsMsg.statusCode)" -ne 'S') { throw "목록 조회 실패 ($($j.rsMsg.message))" }
    foreach ($x in @($j.wdlSafOp)) {
      if (-not $x) { continue }
      $dem = "$($x.DEM_SN)"; if ($seenDem.ContainsKey($dem)) { continue }
      $b = "$($x.OP_BEG_DATE)".Trim(); $e = "$($x.OP_END_DATE)".Trim(); if (-not $e) { $e = $b }
      if (-not $b -or $b -gt $hi -or $e -lt $lo -or "$($x.REJ_DT)".Trim()) { continue }
      $seenDem[$dem] = 1
      $code = 0; [void][int]::TryParse("$($x.STS_CODE)", [ref]$code)
      $base = [ordered]@{ st = $(if ($code -ge 30) { 'ok' } else { 'req' }); sn = "$($x.STS_NAME)".Trim()
        from = (Fmt-DT $b $x.OP_BEG_TIME); to = (Fmt-DT $e $x.OP_END_TIME); co = "$($x.COOP_COMPANY_NAME)".Trim() }
      $key = [ordered]@{ COMPANY_ID = $x.COMPANY_ID; PROJ_CODE = $x.PROJ_CODE; COOP_COMPANY_ID = $x.COOP_COMPANY_ID; COOP_PROJ_CODE = $x.COOP_PROJ_CODE; DEM_SN = $x.DEM_SN }
      $ops = @()
      try { $tj = (Send-Json "$PermUrl/selectTgtOpList.do" @{ wdmScTgtOp = $key } $s) | ConvertFrom-Json; $ops = @($tj.wdlTgtOp | Where-Object { $_ }) } catch {}
      if (-not $ops.Count) { $ops = @([pscustomobject]@{ OP_NAME = ''; OP_PL = ''; OP_CONT = '' }) }
      foreach ($o in $ops) {
        $one = [ordered]@{}; foreach ($k in $base.Keys) { $one[$k] = $base[$k] }
        $one.target = "$($o.OP_NAME)".Trim(); $one.place = "$($o.OP_PL)".Trim(); $one.work = "$($o.OP_CONT)".Trim()
        [void]$permits.Add($one)
      }
    }
  }
  $r = Push $cred @{ permits = @($permits) }
  Write-Log "작업허가 $($r.n)건 보냄"
} catch {
  Write-Log "작업허가를 읽거나 보내지 못했습니다: $($_.Exception.Message)"   # 출입 기록 상태는 건드리지 않음
}
if ($st.failDate) { $st.failDate = ''; Save-State $st }
