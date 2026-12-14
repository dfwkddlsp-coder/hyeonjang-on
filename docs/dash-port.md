# 일일 안전현황 · J-ONE 연동 — 새 코드로 옮기기

이 기능을 다른 코드(예: `Documents/hyeonjang-on-app`)나 새 대화에서 다시 시작할 때 보는 문서.
2026-12-14 기준 (앱 2026.12.14-1).

## 1. 구조 한눈에

```
사무실 PC (Windows 작업 스케줄러, 06:00~18:30 30분마다 + 08:20)
  tools/jone-pc/jone-sync.ps1 ── J-ONE 로그인 → 출입시간 조회 (읽기만)
        │  POST /api/jone/push   Authorization: Bearer <전송 키 48자>
        ▼
Worker  worker/routes/dash.js ── worker/lib/jone.js (D1 docs store 'jone', 동기화·백업 안 됨)
        │  GET /api/dash  (권한 dash.view)
        ▼
앱      core/dash-calc.js  출입 행 ↔ 근로자 대장 맞추기·집계 (순수 함수)
        features/dash-ui.js 그리기 부품 (막대·도넛·줄)
        features/dash.js    상태·5분 새로 받기·판 배치 (R.dash, 홈 맨 위)
        features/jone-key.js 설정 → 데이터·백업: 전송 키 발급·끄기 (운영자)
        css/app.css         '/* ---------- 일일 안전현황' ~ '/* ---------- 메뉴 서랍' 사이
```

Cloudflare 서버에서 J-ONE으로 바로 접속하면 403으로 막힌다. 그래서 사무실 PC가 가져와 보낸다.
막힘을 우회하는 방법(UA 위장, 지역 경유)은 쓰지 않는다. 쓰려면 J-ONE의 허락이 먼저 있어야 한다.

## 2. 복사할 파일

| 파일 | 그대로? | 고칠 곳 |
|---|---|---|
| `public/js/core/dash-calc.js` | 그대로 | 없음 (`norm`, `pad`만 씀) |
| `public/js/features/dash-ui.js` | 그대로 | `VIEW_OK`, `h()` 필요 |
| `public/js/features/dash.js` | 거의 | 다른 기능 자료: `W` 대장, `A` 음주, `V` 삼진, `eqTargets/eqDayMark/eqWeekPhoto`, `scDay` |
| `public/js/features/jone-key.js` | 그대로 | `api`, `openModal`, `isAdmin` |
| css `.ds` 부분 + `.i-dash` 아이콘 | 그대로 | 없음 |
| `worker/lib/jone.js`, `worker/routes/dash.js` | 거의 | 여러 현장이면 store id에 현장 구분을 넣어야 함 (아래 4) |
| `tests/dash-calc.test.mjs` | 그대로 | `package.json`에 `"test:dash"` |
| `tools/jone-pc/*` | 고침 | `jone-sync.ps1`의 `$Site` (현장 코드) |

함께 맞출 곳:
- `worker/lib/perms.js`: `dash.view` (기본 관리자 이상) 추가. `SETTING_GROUPS`의 `set.site`에 `'dash'`를 넣는다.
- `worker/lib/policy.js`의 `PRIVATE`와 `worker/lib/storage.js` 백업 제외 목록에 `'jone'`을 넣는다.
- 기본값 `DEF.dash = {elder:65, vuln:60, kw:'혈압,당뇨,호흡기,C1,C2,D1,D2'}`은 `store.js`에 둔다. `server.js`의 `SHARED_KEYS`에 `dash`를 넣는다. 설정 화면의 '안전현황 기준' 카드는 `settings.js`의 `#sDe` `#sDv` `#sDk`다.
- 근로자 대장 엑셀의 `국적` 칸은 `excel.js`의 `WORKER_FIELDS.nation`이다.
- `index.html`과 `sw.js`의 `FILES`에 위 js 4개를 넣는다. 순서는 dash-calc → dash-ui → dash → jone-key이고, settings.js 뒤에 와야 한다.
- 홈의 ☰ 메뉴 서랍(`#drawer`)은 안전현황과 따로 움직인다.

## 3. 자료 모양

- J-ONE 조회: `POST https://next.mykosha.com/wtlb/rtrvCmgTime/selectMain.do`
  - 보내는 값: `{wdmScAll:{COMPANY_ID, PROJ_CODE, PROJ_NAME, PROJ_DEPT_NO, PROJ_DEPT_NM, PC_CD:'P', LAZY_IDX:1, LAZY_LTH:1000, WORK_BEG_DATE:'YYYYMMDD', WORK_END_DATE, MOBILE_PL_AUTH_STS:'ALL', NACDNT_TF:'ALL', DLY_WK_TF:'ALL', …}}`
  - 받는 값: `wdlMain[]`의 `WK_NAME`, `BD`, `COOP_COMPANY_NAME`, `ATTEND_TIME`, `LO_TIME`. 연락처(`MOBILE_NO`)는 PC에서 버린다.
- push 본문 세 가지 (routes/dash.js 의 pushDay · pushPermits · pushErr): `{date:'YYYY-MM-DD', rows:[{n,b,co,t,o}]}` (7일 전 ~ 내일만), `{permits:[{st,sn,from,to,co,target,place,work}]}` (작업허가, 통째로 바꿈), 실패는 `{err}`.
- 저장: `jone/YYYY-MM-DD` → `{at, rows}`는 14일 지나면 지운다. `jone/status` → `{at, ok, err, n, date, tried}`. `jone/key` → `{h: sha256, at, last}`.
- `/api/dash` 응답: `{date, at, rows, staff 사용자·운영자 이름, status:{ok, at, tried, err, pc}, permits?, permitsAt?}`. 저장 `jone/permits` → `{at, list}`.

## 4. 여러 현장 서비스로 옮길 때 (hyeonjang-on-app)

- 저장 id를 `현장ID/YYYY-MM-DD`처럼 현장별로 나누고, 전송 키도 현장마다 하나씩 둔다. push가 키로 현장을 찾게 한다.
- `$Site`(J-ONE 현장 코드)는 PC 설치 때 입력받거나 설정에서 내려받게 한다. 지금은 jone-sync.ps1에 고정돼 있다.
- 크론은 무료 플랜에서 계정당 5개다. 지금은 백업 하나만 쓴다.

## 5. 사무실 PC 주의 (에스원VP)

- 새 스크립트나 내용이 바뀐 스크립트는 격리된다. "파일 해시 예외 처리 후 실행"은 사용자가 직접 한다. 보안 프로그램을 끄거나 우회하지 않는다.
- run.vbs를 쓰면 0xc0000142 오류가 난다. 그래서 작업은 `conhost.exe --headless powershell.exe … -File jone-sync.ps1`로 바로 실행한다(`작업고침.cmd`).
- J-ONE 계정은 그 PC의 DPAPI(`%LOCALAPPDATA%\HyeonjangOn\jone\jone.cred`)에만 있다. 코드, 대화, 로그 어디에도 남기지 않는다.
- 오늘 0명이 오면 PC는 상태에 "확인용: 오늘 0명 …"을 보낸다. 먼저 J-ONE 화면에 실제로 사람이 있는지 본다(2026-12-03은 J-ONE 쪽 장애였다).

## 6. 시험

- `npm run test:dash`: 맞추기와 집계(생년월일 세기, 만 나이, 동명이인, 시간대, 평균 출근, 관리자), 작업허가 고르기, 월 일정 주차
- `npm test`: API와 권한. 로컬 `npm run dev`에서 운영자 계정으로 돌린다.
- `npm run check`: 파일 등록과 문법

## 7. 새 대화에 붙여 넣을 글

```
현장ON(Documents\hyeonjang-on)의 '일일 안전현황 · J-ONE 연동'을 이어서 한다.
먼저 docs/dash-port.md 와 docs/HANDOFF.md 의 안전현황 줄을 읽어라. 파일 전체를 읽지 말고 필요한 곳만 찾아 읽어라.
지켜야 할 것: 한국어로 답하기 · 로컬 npm run dev 에서만 시험 · 화면을 바꾸면 배포 전에 시안 먼저 보여 주기 ·
"배포해"라고 할 때만 배포 · J-ONE은 읽기만 하고 막힘 우회 금지 · J-ONE 계정, 연락처, 실제 현장 자료는 보지도 남기지도 않기 ·
에스원 예외 처리는 내가 직접 함.
디자인 규칙: 다크/라이트 2테마, 무채색 + 키컬러 #0A7CFF(다크 #2E90FF) 하나, 경고 빨강 최소, 그라디언트·테두리·그림자 없음,
Pretendard, 8단위 여백, 막대 두께와 모서리 통일, 큰 숫자 ExtraBold 자간 -3%, 카드 제목은 단위보다 크고 굵게.
이번에 할 일: (여기에 적기)
```
