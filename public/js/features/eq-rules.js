// 현장ON — 장비 점검 (장비전담제)
'use strict';
/* ---------- 장비 점검 (장비전담제) ----------
   주간 점검표: 「장비 전담 관리자 점검표」 일일점검표 시트처럼 한 장(한 화면)에 월~토를 한꺼번에 체크
   점검 항목: 「장비전담제 장비점검방법」 10~16쪽 (설정 → 현장 기준에서 운영자가 수정)
   주간 사진: 장비당 주 1회 — [점검사진(관리자+장비)] + 항목별 1장
   사진대지: 「사진대지 양식」 — 한 장에 2건, 건마다 사진 4장 + 일시·내용 */
const WD6='월화수목금토';
const parseItems=src=>String(src).split('\n').map(l=>l.trim()).filter(Boolean).map(l=>l.replace(/^\d+\s*[.)]?\s*/,'')).filter(Boolean).map(l=>{const i=l.indexOf('|');return i<0?{t:l,d:''}:{t:l.slice(0,i).trim(),d:l.slice(i+1).trim()}});
/* 주간 점검표 항목 (엑셀 일일점검표) */
function eqItems(){return parseItems(S.eqCheckItems||DEF.eqCheckItems)}
/* ---------- 장비 종류별 주간 점검표 양식 ----------
   장비명에 키워드가 들어 있으면 그 양식 (장비에서 직접 고른 양식이 우선). 어느 것에도 안 맞으면 기본 양식(굴착기 등).
   항목은 "점검항목|점검방법" 한 줄씩. 출처: 건설장비 안전점검표(40종) */
const EQF_DEF=[
 {k:'crane',name:'크레인',match:'크레인',items:'과부하 방지장치|정격하중 초과시 경보음과 함께 작동이 정지될 것\n권과 방지장치|훅이 최상부에 도달하기 전에 경보음과 함께 작동이 정지될 것\n훅 및 시브|훅 해지장치는 탈락 등의 이상이 없고 훅, 시브(도르래)는 원활하게 회전할 것\n와이어로프|와이어로프는 소선파단 등의 이상이 없고 단말처리가 양호할 것\n아웃트리거|수평 유지하여 최대확장을 하고 지반이상 및 받침목 2단 초과 사용을 금지할 것\n카운터 웨이트|임의개조가 없으며 제원표와 무게가 일치하고 견고하게 고정될 것\n와이어로프 이탈방지핀|시브(도르래)에 와이어로프 이탈 방지핀이 설치되어 있을 것\n유압장치 및 실린더|유압모터·실린더·배관 등에 누유 및 손상, 마모 등이 없을 것\n각종 등화류|전조·후미·안개·경광등의 기능은 정상작동 될 것\n브레이크 및 클러치|브레이크, 클러치 및 조정장치 등은 기능이 정상일 것'},
 {k:'forklift',name:'지게차',match:'지게차',items:'후방 감시카메라|후방 감시카메라는 상시 전원이 켜져있고 모니터 등 작동에 문제가 없을 것\n조종장치 제동장치|조종장치, 클러치, 브레이크 등은 정상작동되고 좌석안전띠가 부착될 것\n후사경 후진경보기|후사경은 정상 부착되고 후진 경보장치는 정상적으로 작동될 것\n유압장치 및 실린더|유압모터·실린더·배관 등에 누유 및 손상, 마모 등이 없을 것\n트랙, 차륜(타이어)|트랙 궤도 또는 차륜(타이어)의 균열 및 변형이 없고, 체결상태가 양호할 것\n카운터 웨이트|추가설치 등 임의개조가 없으며 견고하게 고정될 것\n포크(하역장치)|변형 및 균열이 없고, 고정핀은 견고하게 체결되어 있을 것\n각종 등화류|전조·후미·방향지시·경보등의 기능은 정상작동 될 것\n헤드가드 백레스트|헤드가드와 백레스트는 정상적으로 설치되고 변형 등의 이상이 없을 것\n기타 안전시설|승강용 발판, 헤드가드, 협착 방지봉 등의 설치상태가 양호할 것'},
 {k:'aerial',name:'고소작업차',match:'고소작업차,스카이',items:'과부하 방지장치|정격하중 초과시 경보음과 함께 작동이 정지될 것\n비상 정지장치|버튼을 누르면 동력이 차단되고 버튼은 적색의 수동복귀형일 것\n비상 하강장치|조작 설명서가 부착되고 동력이 차단된 경우라도 조작하면 작업대가 하강할 것\n아웃트리거|수평 유지하여 최대확장을 하고 지반이상 및 받침목 2단 초과 사용을 금지할 것\n와이어로프|와이어로프는 소선파단 등의 이상이 없고 단말처리가 양호할 것\n선회장치 및 작업대|고정볼트는 풀림 등 이상이 없고 작업대 낙하물 및 추락방지조치가 있을 것\n외관상태|용접부 등 주요부에 균열, 변형이 없고 유압장치는 누유 등의 이상이 없을 것\n브레이크 및 클러치|브레이크, 클러치, 운전장치 등은 기능이 정상일 것\n모니터|모니터(인디게이터)는 정상적으로 작동할 것\n모멘트 감지장치|전도모멘트가 발생할 경우 경보음과 함께 전도모멘트가 가중되는 작동이 정지될 것'},
 {k:'pile',name:'항타기·항발기',match:'항타,항발',items:'권과 방지장치|훅, 햄머 등을 최대높이 상승전에 경보음과 함께 작동이 정지될 것\n와이어로프|와이어로프는 소선파단 등의 이상이 없고 단말처리가 양호할 것\n리더 및 햄머|높이, 수직도, 무게는 제원표 이내이고 볼트의 풀림, 변형 등 이상이 없을 것\n트랙|트랙은 균열, 손상 및 변형 등의 이상이 없고 긴장상태가 적정할 것\n아웃트리거 및 철판|이동시 침하방지용 철판을 사용하고 작업시 프론트잭, 아웃트리거를 사용할 것\n발전기|발전기의 고정(용접, 볼트체결)상태는 양호하고 충전부의 노출이 없을 것\n카운터 웨이트|임의개조가 없으며 제원표와 무게가 일치하고 견고하게 고정될 것\n역회전 방지장치|역회전방지장치 및 브레이크는 정상작동되고 이상없이 양호할 것\n주요구조부|턴테이블, 백스테이 등 주요 구조부의 조립부 및 작동부에 이상이 없을 것\n기타 안전시설|리더부 수직사다리에 수직생명줄을 설치할 것'},
 {k:'dozer',name:'도저',match:'도저',items:'비상 정지장치|버튼을 누르면 모든 작동이 중단 될 것, 버튼은 수동 복귀형일 것\n후방 감시카메라|후방 감시카메라는 상시 전원이 켜져있고 모니터 등 작동에 문제가 없을 것\n조종장치 제동장치|조종장치, 클러치, 브레이크 등은 정상작동되고 좌석안전띠가 부착될 것\n후사경 후진경보기|후사경은 정상 부착되고 후진 경보장치는 정상적으로 작동될 것\n유압장치 및 실린더|유압모터·실린더·배관 등에 누유 및 손상, 마모 등이 없을 것\n트랙|트랙은 균열, 손상 및 변형 등의 이상이 없고 긴장상태가 적정할 것\n주요구조부|주요 구조부의 변형, 손상 및 조립부, 작동부에 이상이 없을 것\n각종 등화류|전조·후미·안개·경광등의 기능은 정상작동 될 것'},
 {k:'drill',name:'천공기·어스드릴',match:'천공기,어스드릴,유압드릴,크롤러드릴,점보드릴,오거',items:'리더 및 오거|높이, 수직도, 무게는 제원표 이내이고 볼트의 풀림, 변형 등 이상이 없을 것\n트랙 및 철판|트랙 손상, 변형 여부 및 이동시 지반상태를 확인하고 필요시 철판을 사용할 것\n와이어로프|와이어로프는 소선파단 등의 이상이 없고 단말처리가 양호할 것\n유압장치 및 실린더|유압모터·실린더·배관 등에 누유 및 손상, 마모 등이 없을 것\n주요구조부|주요 구조부의 변형, 손상 및 조립부, 작동부에 이상이 없을 것\n기타|브레이크, 클러치, 운전장치 등은 기능이 정상일 것'},
 {k:'pump',name:'콘크리트 펌프카',match:'펌프카,콘크리트펌프',items:'실명제 카드 게시|장비실명제 카드(허가증)가 잘 보이는 곳에 게시되고 해당 운전원이 실제 운전할 것\n아웃트리거 및 받침판|아웃트리거를 끝까지 펴서 고정하고 받침판(깔판)을 받쳤으며 침하·들뜸이 없을 것\n붐 하부 접근금지 현수막 게시|붐 하부에 접근금지 현수막·표지가 잘 보이게 게시될 것\n엔드호스 고정|엔드호스가 단단히 결속되고 추락방지 체인(와이어)이 걸려 있을 것\n비상정지 리모컨|리모컨의 비상정지 버튼을 누르면 붐·펌프 작동이 멈출 것\n붐대 주변 고압선 또는 장애물과 이격|붐이 닿는 범위의 고압선·구조물·장애물과 이격거리를 확보하고, 고압선이 가까우면 감시인을 둘 것\n작업반경 통제 및 신호수 배치|붐·호스 작업반경의 출입을 라바콘 등으로 통제하고 신호수를 배치할 것\n유압 누유 및 붐 외관 상태|유압 호스·실린더에 누유가 없고 붐에 눈에 보이는 균열·변형이나 핀 빠짐이 없을 것',photos:'아웃트리거 및 받침판|네 귀 중 한 곳, 받침판이 보이게\n붐 하부 접근금지 현수막|현수막·표지가 보이게\n엔드호스 고정|결속과 추락방지 체인\n비상정지 리모컨|버튼이 보이게\n작업반경 통제 및 신호수|라바콘·표지·신호수'}
];
const EQ_EXCLUDE_DEF='살수차';
/* 나중에 더한 기본 양식: 설정에 양식 목록을 저장해 둔 현장에도 한 번은 보이게 덧붙임. 설정을 저장하면 eqFormsAdded에 남아서, 그 뒤 지운 양식은 다시 생기지 않음 */
const EQF_NEW=['pump'];
const eqForms=()=>{if(!Array.isArray(S.eqForms))return EQF_DEF;const seen=Array.isArray(S.eqFormsAdded)?S.eqFormsAdded:[];
  return [...S.eqForms,...EQF_DEF.filter(f=>EQF_NEW.includes(f.k)&&!seen.includes(f.k)&&!S.eqForms.some(x=>x.k===f.k))]};
const kwList=s=>String(s||'').split(',').map(x=>x.replace(/\s/g,'')).filter(Boolean);
function eqFormOf(e){if(!e)return null;const fs=eqForms();
  if(e.formK){if(e.formK==='base')return null;const f=fs.find(x=>x.k===e.formK);if(f)return f}
  const ty=String(e.type||'').replace(/\s/g,'');return fs.find(f=>kwList(f.match).some(k=>ty.includes(k)))||null}
function eqItemsFor(e){const f=eqFormOf(e);return f?parseItems(f.items):eqItems()}
const eqFormName=e=>{const f=eqFormOf(e);return f?f.name:'기본 (굴착기 등)'};
const eqExcluded=e=>!e.formK&&kwList(S.eqExclude===undefined?EQ_EXCLUDE_DEF:S.eqExclude).some(k=>String(e.type||'').replace(/\s/g,'').includes(k));
const eqTargets=()=>E.filter(e=>!e.outDate&&!eqExcluded(e));
/* 주차별 장비점검 화면의 장비: 반입중 전부 + 반출 장비는 반출한 주 이전까지. 반출한 주 이후라도 그 주에 기록이 있으면 보임 (기록이 화면에서 사라지지 않게) */
const eqHasWeek=(eid,mon)=>{const end=addDays(mon,6);return EC.some(c=>c.equipId===eid&&!c.void&&(c.week===mon||(!c.kind&&c.date>=mon&&c.date<=end)))};
const eqWeekTargets=mon=>E.filter(e=>{if(eqExcluded(e))return false;if(!e.outDate)return true;const d=parseDate(e.outDate);return (d&&mon<weekMon(ymd(d)))||eqHasWeek(e.id,mon)});
/* 저장된 주간 기록은 그때의 항목으로 출력 (양식을 나중에 바꿔도 지난 점검표는 그대로) */
const eqWeekItems=(e,w)=>{const ks=w&&(Array.isArray(w.itemList)&&w.itemList.length?w.itemList:w.marks&&Object.keys(w.marks).length?Object.keys(w.marks):null);return ks?ks.map(t=>{const cur=eqItemsFor(e).find(i=>i.t===t);return {t,d:cur?cur.d:''}}):eqItemsFor(e)};


/* 주간 사진 항목: 장비 양식마다 (설정 → 장비 종류별 양식의 '주간 사진 항목'). 비우면 그 양식의 점검 항목,
   기본(굴착기 등) 양식은 장비점검방법 PPT 항목(S.eqItems) */
const parseLines=t=>String(t||'').split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{const i=l.indexOf('|');return i<0?{t:l,d:''}:{t:l.slice(0,i).trim(),d:l.slice(i+1).trim()}});
function eqPhotoItems(e){const f=eqFormOf(e);return parseLines(f?(String(f.photos||'').trim()?f.photos:f.items):(S.eqItems||DEF.eqItems))}
function eqSlots(e){return [{t:'점검사진',d:'점검자와 장비가 함께 나온 사진'},...eqPhotoItems(e).map((it,i)=>({t:`${i+1}. ${it.t}`,d:it.d}))]}
const eqName=e=>`${e.type||'장비'}${e.plate?`(${e.plate})`:''}`;
const isMine=e=>!!S.inspector&&norm(e.manager)===norm(S.inspector);
/* 점검은 둘로 따로: 관리자 점검(mgr — 운영자·관리자·사용자)과 운전원 점검(drv — 장비운전원·임시 운전원).
   기록이 따로라 한쪽이 체크한 것이 다른 쪽 점검표에 뜨지 않음. tr을 안 주면 내 쪽 */
/* 감시단 점검(wch)은 셋째 쪽: 관리자·운전원 점검과 따로 기록하고, 출력도 따로 (보통 출력에는 안 나옴) */
const myTrack=()=>can('eq.mgr')?'mgr':can('eq.drv')?'drv':can('eq.wch')?'wch':'mgr'; // 관리자 점검을 못 하면 운전원 → 감시단 쪽
/* 점검 쪽마다 다른 것은 이 표 한 곳에서: n 이름 · who 점검자 호칭 · ph 사진 보기 제목 · wk/wp 주간 점검표·사진 id 앞글자 · dp 있으면 사진은 매일(일간) id 앞글자.
   앞글자를 바꾸면 서버 감시단 규칙(worker/lib/watcher.js WCH_ID)도 같이 */
const EQ_TRACK={
  mgr:{n:'관리자 점검',who:'전담관리자',ph:'주간',wk:'wk',wp:'wp'},
  drv:{n:'운전원 점검',who:'운전원',ph:'운전원',wk:'wkd',wp:'wpd'},
  wch:{n:'감시단 점검',who:'감시단',ph:'감시단',wk:'wkw',wp:'wpw',dp:'wdw'}};
const eqTr=tr=>EQ_TRACK[tr||myTrack()]||EQ_TRACK.mgr;
const EQ_TR_N=Object.fromEntries(Object.entries(EQ_TRACK).map(([k,v])=>[k,v.n]));
const eqCanCheck=()=>can('eq.mgr')||can('eq.drv')||can('eq.wch'); // 둘 다 없으면 점검표·사진은 보기만 (저장해도 서버가 거절하므로 버튼을 안 보임)
const weekRecId=(eid,mon,tr)=>`${eqTr(tr).wk}-${eid}-${mon}`;
const weekPhotoId=(eid,mon,tr)=>`${eqTr(tr).wp}-${eid}-${mon}`;
const eqWeekRec=(eid,mon,tr)=>EC.find(c=>c.id===weekRecId(eid,mon,tr)&&!c.void);
const eqWeekPhoto=(eid,mon,tr)=>EC.find(c=>c.id===weekPhotoId(eid,mon,tr)&&!c.void);
/* 감시단 사진은 주 1회가 아니라 매일: 장비·날짜마다 한 기록 (wdw-<장비>-<날짜>) */
const eqDaily=tr=>!!eqTr(tr).dp;
const dayPhotoId=(eid,ds,tr='wch')=>`${eqTr(tr).dp}-${eid}-${ds}`;
const eqDayPhoto=(eid,ds,tr='wch')=>EC.find(c=>c.id===dayPhotoId(eid,ds,tr)&&!c.void);
/** 그 주의 일간 사진 기록들 (날짜순) */
const eqDayPhotos=(eid,mon,tr='wch')=>weekDays(mon).map(d=>eqDayPhoto(eid,d,tr)).filter(Boolean);
/** 사진 기록 하나 — 일간 쪽이면 그 날(day), 아니면 그 주(mon). 화면·출력은 이것으로 주기를 몰라도 됨 */
const eqPhotoOf=(eid,mon,tr,day)=>eqDaily(tr)?eqDayPhoto(eid,day,tr||myTrack()):eqWeekPhoto(eid,mon,tr);
/** 저장할 사진 기록의 id·종류·날짜 칸 */
const eqPhotoKey=(eid,mon,tr,day)=>eqDaily(tr)?{id:dayPhotoId(eid,day,tr),kind:'dayPhoto',date:day}:{id:weekPhotoId(eid,mon,tr),kind:'weekPhoto'};
/* 예전 방식(하루 1건) 기록도 같이 읽음 */
const eqLegacyDay=(eid,ds)=>EC.filter(c=>!c.kind&&c.equipId===eid&&c.date===ds&&!c.void).sort((a,b)=>(b.created||'').localeCompare(a.created||''))[0];
/* 특정 날짜 칸의 표시: 'O' 양호 · 'X' 불량 있음 · 'P' 일부만 체크 · 'R' 휴무(전부 해당없음) · '' 미점검 */
function eqDayMark(eid,ds,tr){
  const mon=weekMon(ds),i=weekDays(mon).indexOf(ds),w=eqWeekRec(eid,mon,tr);
  if(w){const vals=Object.values(w.marks||{}).map(a=>a[i]||'');if(vals.some(v=>v)){if(vals.every(v=>v==='N'))return 'R';if(vals.includes('X'))return 'X';return vals.every(v=>v)?'O':'P'}}
  const c=(tr||myTrack())==='mgr'&&eqLegacyDay(eid,ds);if(c)return c.items.some(x=>x.v==='X')?'X':'O';
  return '';
}
const eqCheckOf=(eid,ds)=>eqDayMark(eid,ds)||undefined;
/* 체크 값: O 적합 · X 부적합 · N 해당없음 · E 기타의견 (X·E는 비고 필수) */
const MARK_SYM={O:'○',X:'×',N:'-',E:'△','':''};
const MARK_TXT={O:'적합',X:'부적합',N:'해당없음',E:'기타의견'};
/* 월~토 모든 칸이 채워지면 '완료' */
function eqWeekComplete(eid,mon,tr){const w=eqWeekRec(eid,mon,tr);if(!w)return false;const items=eqWeekItems(E.find(x=>x.id===eid),w);return items.length>0&&items.every(it=>{const a=(w.marks||{})[it.t];return a&&a.length>=6&&a.slice(0,6).every(Boolean)})}
const stampHtml=(cls='')=>`<span class="stamp ${cls}">완료</span>`;
