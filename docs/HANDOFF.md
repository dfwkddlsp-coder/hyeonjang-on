# 현장ON — handoff for the next session

Read this with `CLAUDE.md` (the operator's rules) and `README.md` (architecture, commands).
State as of 2026-10-27: APP_VER `2026.10.27-1` (file split, not yet deployed). Next big task: `docs/GENERALIZATION.md`. 시범 운영 is in progress, so
keep changes small and behavior-preserving unless the operator asks for more.

## Save tokens
- Most files are dense (long one-line functions). Don't read whole files: `grep -n` for the function or
  the Korean label shown on screen, then read only those lines (`sed -n A,Bp file | cut -c1-200`).
- Big files: `features/vuln.js`, `features/registers.js`,
  `features/settings.js`, `features/registers.js`, `css/app.css` (49 KB). Use the map below to jump in.
- One task per conversation; batch small UI tweaks into one request, one test run, one deploy.

## Where to change what
| Task | Client (`public/js/…`) | Server (`worker/…`) |
|---|---|---|
| Who may do X | `can('key')` checks in the feature file | `lib/perms.js` (`PERMS` list + defaults), `lib/policy.js` (per-store write/read rules) |
| Settings screen layout, ☰ categories | `app/tabs.js` (`SET_CATS`, `setChrome`) | — |
| A settings card | the feature file appends `<section class="st" data-st="<cat>">` in an `R.settings` wrapper; 현장 기준 cards in `features/settings.js` use `data-sc` | — |
| A new shared setting (synced to everyone) | add the key to `SHARED_KEYS` (`core/server.js`) and a default to `DEF` (`core/store.js`) | add the key to a group in `SETTING_GROUPS` (`lib/perms.js`), or non-operators get 403 when saving |
| Roles / per-person permissions UI | `features/perms.js` (설정 → 권한 table, `userPermsUI` in the user dialog) | `routes/perms.js`, stored in `settings/shared.perms` (+ `perms._users[userId]`) |
| Users, invite QR, 가입 신청 | `features/users.js`, `features/join.js` | `routes/users.js`, `routes/join.js` |
| 임시 출입 QR (guest drivers) | `features/guest.js` | `routes/guest.js` |
| Equipment checks, weekly/daily photos, eq forms | `features/eq-rules.js` (forms, items; **`EQ_TRACK`** = the one table of what differs per track — name, 점검자 호칭, id prefixes mgr `wk-`/`wp-`, driver `wkd-`/`wpd-`, watcher `wkw-`/`wpw-` + daily `wdw-` (`dp` = photos are daily); use `eqTr(tr)`, `eqPhotoOf` / `eqPhotoKey` instead of `tr==='drv'?…` ternaries; prefixes must match `WCH_ID` in `worker/lib/watcher.js`), `eq-setup.js` (quick add, 장비 양식 settings; 기본 양식 `EQF_DEF` in eq-rules.js — a default added later goes in `EQF_NEW` so sites with saved `S.eqForms` get it once; saving settings records it in `eqFormsAdded`, so a deleted one stays deleted), `eq-check.js` (screen), `eq-forms.js` (weekly checklist dialog), `eq-photo.js` (photo dialog, weekly or daily per track; `bindSlotDrop` PC drag-drop), `eq-print.js` (print docs, 사진대지) | `lib/policy.js` (`syncRowFilter`, eqchecks) |
| 문서함 PDFs, 사진대지, 점검표, categories | `features/cat-rules.js`, `cat-records.js`, `cat-config.js`, `cat-plans.js`, `site-config.js`; shared photo picker `core/photo-inputs.js` | `routes/files.js` |
| Excel import/export | `core/excel.js`, `features/registers.js`, `features/vuln.js` | `routes/docs.js` (`import` flag) |
| 일정표 (홈 공지 띠, 월간 달력, 월별 .ics 받기, 빠른 입력, 엑셀 계획서·KOSHA 당직자 명단·당직 달력표) | `features/sched-rules.js` (공통: 조회·일정 한 줄), `sched-banner.js` (`R.home`/`R.eqcheck` 감쌈), `sched-screen.js` (`R.schedule`), `sched-cal.js` (달력·받기), `sched-sub.js` + 서버 `routes/calfeed.js` (휴대폰 달력 구독, 사람별 비밀 주소), `sched-forms.js` (입력 창), `sched-excel.js` (엑셀 넣기); 순수 함수 `core/sched-text.js` · `sched-excel.js` · `sched-ics.js` (`npm run test:sched`) | `lib/policy.js` (`schedule`), 권한 `sched.view` · `sched.add` · `sched.export` |
| 일일 안전현황 (모니터 한 화면·홈 맨 위 판, J-ONE 출입시간 → 대장 맞추기, 장비별 점검) | `core/dash-calc.js` (맞추기·집계·작업허가 고르기·월 일정 주차 순수 함수, `npm run test:dash`), `features/dash-ui.js` (막대·도넛 부품), `features/dash.js` (상태·카드마다 `dashCard*` 함수·판 배치·누름), `features/jone-key.js` (설정 → 데이터·백업 전송 키 카드); 기준 `S.dash`; 모양 `app.css` `.ds` 부분; 이식 안내 `docs/dash-port.md` | `routes/dash.js` (`/api/dash`, `/api/jone/push` 전송 키 → pushErr/pushPermits/pushDay, `/api/jone/key` 운영자), `lib/jone.js` (private store `jone`); 가져오기는 사무실 PC `tools/jone-pc` (작업 스케줄러, Cloudflare→J-ONE은 403으로 막힘); 권한 `dash.view` |
| 위험성평가 (카테고리 유형 `risk`: 순회 평가 + 근로자 설문 QR) | `core/risk-calc.js` (가능성×중대성 점수, 기본 질문·6개 언어 번역, 집계·대장 맞추기, 위험요인 분류 `CLS` 4가지·`clsCheck`(분류마다 위험요인 또는 해당 없음 `na`, 모두 해당 없음은 안 됨)·`legacy`(분류 없는 예전 기록은 검사 안 함), 설문 분류 질문 `c1`~`c4`·기타 의견 `q5`, `upQ`(설정에 저장된 옛 기본 3번이면 새 질문으로 바꿈), `npm run test:risk`), `features/risk.js` (목록·작성·보기·출력, store `risk`), `features/risk-survey.js` (설문 열기·QR·결과·종이 답·출력, 설정 카드 `#rkSet`; stores `survey`·`survresp`), 근로자 화면 `public/survey/` (로그인 없음, 앱 셸·sw.js와 따로); 설정 `S.risk` | `routes/survey.js` (공개 `/api/survey/open/<id>` 내기·같은 폰 한 번·마감, 번역 Workers AI llama→m2m100); 권한 `risk.view`·`risk.add`·`risk.survey` |
| 안전감시단 근무일지 (카테고리 유형 `watch`: 한 사람 하루 한 장, 지적 6건까지, 즉시 시정 = 조치 전·후 사진 / 관리자 보고·작업 중지 = 사진 1장 + 글 5줄, 마감 = 오전·오후 최소 건수) | `features/watch.js` (목록·작성·지적 추가·보기, store `watch`, 설정 `S.watch`), `watch-print.js` (A4 한 장 `docWatch`, 여러 장 출력 `wlPrintDlg` = 월 달력에서 하루·기간 고르기), 마감 = 작성자 서명 필수(폼 맨 아래 sigPad, 손대지 않으면 기존 서명 유지). 출력 로고 = S.watch.logo (''=public/wl-logo.jpg, 'none'=없음, 그림=저장 때 서버가 /api/blob으로 바꿈). 고위험 '기타'는 목록 밖 고정 + highEtc, 옛 '해체'는 wlHigh·wlCfg가 '설치/해체'로 읽음. 지적 시간은 근무시간 안 30분 단위(wlTimes), 동 목록 밖 값 = 부대동(직접 입력), `watch-set.js` (설정 카드 `#wlSet`), 출력 모양 `app.css` `.doc.wl` (나눔고딕) | `lib/policy.js` (`watch`: 새 일지는 본인 uid만, 고치기는 쓴 사람만), 권한 `watch.view`·`watch.add` |
| 감시단 역할 (`watcher`): 근로자는 성명·업체·채용일(출역)만, 장비는 장비명·차량번호·운전원 이름·업체·관리번호·반입·반출일만 (서버가 잘라서 보냄, 연락처 없음), 삼진아웃·음주·위험성평가·일지는 본인 것만, 대장 수정 불가, 삼진아웃은 승인 요청(`req:'wait'`)만 → 관리자(`strike.approve`)가 차수 정해 승인/반려, 승인 전엔 차수에 안 셈(`vOn`), 장비점검은 따로 기록(점검표 `wkw-`, 사진은 감시단만 **매일** `wdw-<장비>-<날짜>` — `eqDaily`·`eqDayPhoto`, 폼은 `eqWeekPhotoForm`의 day 모드)·따로 출력, 음주는 `/api/alc/prev`로 이전 적발·퇴출 여부만 물음 | **서버 고정 규칙은 전부 `worker/lib/watcher.js`** (보내는 칸 KEEP·`redactFor`, `watcherSees` 동기화, `checkWatcherWrite` 쓰기, `WATCHER_NEVER` 잠긴 권한, `pkeyOf`), `policy.js`·`perms.js`는 그걸 부름, `worker/routes/alc.js` (`/api/alc/prev`). 화면: `isWatcher()` 분기 — `registers.js` (`wt`), `eq-check.js` (`wch`), `alcohol.js`, `home.js`; 승인 요청은 `features/strike-approve.js` (`strikeReqOnly`·`strikeWaiting`·`strikeReqBox`·`bindStrikeApprove`) |
| Printing (A4) | `core/print.js` | — |
| Phone push | `features/notify.js` | `lib/push.js`, `routes/push.js` |
| 안내 봇, feedback | `features/guide.js` | `routes/guide.js` (Workers AI) |
| Sync, login, API helper, `ME`, `can`, `canDel` | `core/server.js` (`Sync`, `resyncAll`, `viewChanged`) | `routes/docs.js`, `routes/auth.js`, `lib/policy.js` (`syncStoreFilter`, `syncRowFilter`, `viewSig`) |
| Router, nav, which screens a person sees | `app/nav.js` (`R` view registry, `go`, `VIEW_OK`/`viewOk`) | — |

## Patterns to follow
- **Views:** `R.<view> = (arg) => { V$().innerHTML = … }`. Features extend another file's view by wrapping
  it: `{const f=R.settings;R.settings=(...a)=>{f(...a); …}}`. Load order in `index.html` decides wrap order;
  `app/tabs.js` wraps last.
- **Data:** every record is a JSON doc `{store, id, data}` in D1 `docs`, soft-deleted. Client stores live in
  IndexedDB and go up through the outbox (`save`/`remove` in `core/store.js`). Server stores: `STORES` in
  `lib/policy.js`. Private stores (never synced, never backed up): feedback, aiuse, guestinv, pushkey,
  pushsub, pushpref, joinreq.
- **Permissions:** a new feature gets a new key in `PERMS` (`[key, group, label, defaultRoles, note]`); the
  설정 → 권한 screen picks it up automatically. Check it on the server (`requirePerm` / `P.has`) and in the UI
  (`can`). Fixed in code: operator has everything; only the operator touches operator accounts; nobody raises
  their own permissions.
- **Hard-to-redo records** (photos, signed checklists): save with `saveConfirm` (waits for the server when online,
  throws on rejection so the form stays open) and set `MODAL_GUARD` so back/close asks before losing input.
  Rejected outbox records are never dropped: they go to the device's '저장 실패' box (`kv rejected`, badge) and the
  server logs them in private store `rejectlog` (설정 → 안내 봇·의견·오류, perm `rejects.view`).
- **Settings saves** send the whole shared doc; the server keeps keys the sender didn't include
  (`routes/docs.js`) so older app versions can't wipe newer keys.

## Every change
1. Edit → `npm run check` → `npm test` + `npm run test:push` against local `npm run dev`
   (load `.wrangler/test-admin.env` first; use `set -o pipefail` when piping test output).
2. Bump `APP_VER` (`app/nav.js`). New/renamed file under `public/js` or `public/css` → `index.html`,
   `FILES` in `sw.js`, and bump the cache name `C` in `sw.js`.
3. Ask the operator before deploying. Deploy `npx wrangler deploy`, check APP_VER on the live site
   (can lag ~20 s), then commit and push to `main`.

## Gotchas already hit
- Editing with node string `replace`: `$$` in the replacement turns into `$`. Use `s.replace(a,()=>b)` or
  `split/join`.
- A `//` comment inside a one-line function swallows the rest of the line. Use `/* */` or its own line.
- Sync sends only changed rows, so widening what a role may see does **not** reach devices that already synced (2026-12-23: watcher phones
  never got `plate`/`operator` after `KEEP` grew; sample data and a fresh test user both looked fine). Fix: `/api/sync` returns `view` =
  `viewSig(u, perms)` (`lib/policy.js`: role + permissions + `watcherView()` from `lib/watcher.js`); the client's `viewChanged` then calls
  `resyncAll` and pulls from 0 (`core/server.js`). `KEEP`/`OWN`/`WATCHER_HIDE`/`WCH_ID` and permissions feed it by themselves; any other
  new visibility rule must be added to `viewSig`. Test such changes with a device that holds old copies, not only a fresh login.
  Use `resyncAll()` rather than writing `lastSync` directly.
- A new client store goes in `STORE_NAMES`/`STORE` (core/store.js) **and** in `loadAll` (app/boot.js); `npm run check` compares the counts. 2026-12-24: `WL` (감시단 일지) was missing there, so logs vanished after an app restart and a watcher reopening the day started from an empty log.
- Sync pages hold 300 docs; tests must use the `syncAll` helper.
- The double-tap guard (`core/ui.js`) must ignore `input,select,textarea,label`, or file pickers don't open.
- Printing: don't add new named `@page`s (mixing one with `land` crashed Chrome's print preview). Pages are
  centred by `padding-top` on `#print .pg` (printers can't print the paper edge); iOS Safari gets none (own margins).
  Fit-to-page shrinks with `transform:scale` + widened `width`, never CSS `zoom` (some browsers ignore zoom when
  printing → the bottom of the landscape 점검표 was cut). Measure from `offsetTop` (h1 margin collapses out of `.doc`).
- Camera on Android: `core/camera.js` intercepts every `input[capture]` click and shoots in-app (getUserMedia), then
  puts the File into that input and fires `change` — screens need no camera code. Loaded before `ui.js` so its popstate
  (back = close camera only) runs first. Native camera app on Android got the browser killed (Samsung "메모리가 부족").
- Search boxes that re-render the view must use `bindSearch` (→ `softRender` keeps the input node), or Korean IME breaks.
- Stale `workerd` processes cause `SQLITE_BUSY`: kill only this project's wrangler/workerd and restart dev.
- Browser checks of logged-in screens need the operator to log in (the test password can't be typed by Claude);
  layout can still be checked by injecting markup on the login page.

## Open items
- **감시단 후속 (안 함)**: 감시단 장비점검의 `wkw-` 출력은 출력 권한 있는 사람만 · 감시단 장비점검 알림 문구는 push.js `eqcheck` · 운영자가 감시단에 `print`를 켜면 본인 일지·점검 출력 가능.
  화면 `pkey`(rules.js·util.js `norm`)를 바꾸면 `worker/lib/watcher.js` `pkeyOf`도 같이 바꿀 것 (음주 퇴출 여부 판정).
- **Removed on 2026-11-16: 기기 잠금 PIN** (설정 → 내 정보 → 잠금, 기기마다 숫자 4~6자리, 앱을 열 때 PIN 화면).
  Nobody used it and it switched on by accident (it saved with the 내 정보 save button). It only hid the screen on
  one device, never real security (login is). To bring it back, see commit `fd2a63a`: `lockScreen()` in
  `app/boot.js`, the 잠금 card and `S.pin` in `features/settings.js`, `pin` in `DEF` (`core/store.js`). `.lock` CSS stays (the login and join screens use it).
  `app/boot.js` now deletes an old `S.pin` right after `loadSettings()`.
  If re-added, give it its own save button and hash the PIN.
- Operator account security plan (2FA, re-auth for dangerous actions, login log, per-loginId lockout DoS)
  — agreed to do later; details in Claude's memory `security-plan-operator-account`.
- **Multi-site service / app**: split off on 2026-11-04 into `Documents/hyeonjang-on-app` (own repo, dev Worker
  `hyeonjang-on-staging`). Fixes made here that it also needs are copied there by hand.
