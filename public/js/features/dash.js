// 현장ON — 일일 안전현황 화면 (R.dash, 홈 맨 위). 나눈 파일:
//   core/dash-calc.js   출입 기록 ↔ 대장 맞추기·집계 (순수 함수, 시험 있음)
//   features/dash-ui.js 막대·도넛·줄 같은 그리기 부품
//   features/dash.js    (여기) 상태·불러오기·판 배치·누름 처리
//   features/jone-key.js 설정 → 데이터·백업의 J-ONE 전송 키 카드
// 출입 기록: 사무실 PC(tools/jone-pc) → POST /api/jone/push → GET /api/dash (worker/routes/dash.js)
'use strict';
/* 기준(설정 → 현장 기준 → 안전현황 기준): 고령 elder세 이상, 취약 vuln세 이상 또는 근로자 대장 비고에 kw 단어 */
const dashCfg=()=>({...DEF.dash,...(S.dash||{})});
const DASH_POLL_MS=5*60e3;
const DASH={data:null,err:'',timer:0,
  /* 테마: ''(기기 설정 따름) · 'dk' · 'lt' (이 기기에만 저장) */
  theme:(()=>{try{const t=localStorage.getItem('dashTheme');return t==='dk'||t==='lt'?t:''}catch(e){return ''}})()};
const dashTheme=()=>DASH.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dk':'lt');
const dashTime=ms=>{if(!ms)return '';const d=new Date(ms);return `${pad(d.getHours())}:${pad(d.getMinutes())}`};
const dashOn=()=>cur==='dash'||cur==='home';

/* 장비: 반입 중(제외 장비 빼고), 오늘 점검(관리자 점검 → 없으면 운전원 점검), 주간 사진 (eq-rules.js) */
function dashEquip(){
  const t=today(),mon=weekMon(t);
  const mark=id=>eqDayMark(id,t,'mgr')||eqDayMark(id,t,'drv');
  const ST={R:'rest',X:'bad',P:'part'};
  const list=eqTargets().map(e=>{const m=mark(e.id);
    return {e,st:!m?'no':ST[m]||'ok',photo:!!(eqWeekPhoto(e.id,mon,'mgr')||eqWeekPhoto(e.id,mon,'drv'))}});
  const ty={};list.forEach(x=>{const k=String(x.e.type||'').trim()||'기타';const o=ty[k]||(ty[k]={n:0,ok:0,rest:0,no:0});
    o.n++;if(x.st==='rest')o.rest++;else if(x.st==='no')o.no++;else o.ok++});
  const cnt=f=>list.filter(f).length;
  return {ty,n:list.length,ok:cnt(x=>x.st!=='no'&&x.st!=='rest'),no:cnt(x=>x.st==='no'),rest:cnt(x=>x.st==='rest'),nophoto:cnt(x=>!x.photo)}}

/* 머리줄 상태 글: 불러오는 중 / 꺼짐 / 오류 / 몇 시 기준 */
function dashState(d,att){
  const st=d&&d.status;
  if(!d)return DASH.err?'출입 기록을 불러오지 못했습니다':'출입 기록 불러오는 중';
  if(st&&!st.pc)return 'J-ONE 자동 전송 꺼짐';
  if(st&&!st.ok&&st.err&&st.tried>(att&&att.at||0))return `J-ONE 오류: ${h(st.err)}`;
  return att&&att.at?`J-ONE ${dashTime(att.at)} 기준`:'오늘 출입 기록 없음'}

/* 도넛 조각: 연령대, 국적(4개 + 기타) */
function dashAgeParts(band){
  const L=['40세 미만','40대','50대','60세 이상','나이 모름'];
  return L.map((l,i)=>({l,v:band[i],c:DS_STEP[i]})).filter((p,i)=>i<4||p.v)}
function dashNatParts(nat){
  const E=Object.entries(nat).sort((a,b)=>(a[0]==='국적 미입력')-(b[0]==='국적 미입력')||b[1]-a[1]);
  const p=E.slice(0,4).map(([l,v],i)=>({l,v,c:l==='국적 미입력'?'var(--trk)':DS_STEP[i]}));
  if(E.length>4)p.push({l:'기타',v:E.slice(4).reduce((a,x)=>a+x[1],0),c:'var(--k18)'});
  return p}

/* 폰 홈 화면 요약 */
const dashMini=(s,eq)=>`<div class="ds-mini"><div class="ds-ks">${dsKpi('오늘 출역',`${dsN(s.total)}<small>명</small>`,'',`대장 일치 ${s.ours} · 외부 ${s.ext}`)}${dsKpi('고령',s.elder)}${dsKpi('취약',s.vuln)}</div>
   <div class="ds-ks">${dsKpi('장비 점검',`${eq.ok}<small>/${eq.n-eq.rest}대</small>`)}${dsKpi('미점검',`${eq.no}<small>대</small>`,eq.no?'al':'')}${dsKpi('외국인',s.foreign)}</div></div>`;

/* 오늘 안전·일정 (다른 기능의 자료) */
function dashSafety(t){
  const at=A.filter(a=>a.date===t&&!a.void&&!a.retestOf),bad=at.filter(a=>isAlcBad(alcFinal(a))).length;
  const vt=V.filter(v=>v.date===t&&!v.void).length;
  const sch=can('sched.view')&&typeof scDay==='function'?scDay(t):[],plan=sch.filter(x=>!scIsDuty(x)),duty=sch.length?scDutyName(t):'';
  return `<div class="ds-two ds-rows">
     ${dsRow('음주측정',at.length?(bad?`적발 ${bad}명`:`${at.length}명 이상 없음`):'측정 없음',{view:'alcohol',cls:bad?'al':''})}
     ${dsRow('삼진아웃 (오늘)',vt?`${vt}건`:'없음',{view:'strike',cls:vt?'al':''})}
     ${dsRow('오늘 일정',plan.length?h(plan[0].title)+(plan.length>1?` 외 ${plan.length-1}건`:''):'없음',{view:'schedule'})}
     ${dsRow('오늘 당직',duty?h(duty):'—',{view:'schedule'})}</div>`}

/* 안전현황 판 (home=true: 홈 화면 맨 위 · 폰에서는 요약만) */
function dashBoard(home){
  const t=today(),d=DASH.data,att=d&&d.date===t?d:null,c=dashCfg();
  const s=DASH_CALC.stats(att?att.rows:[],W,c),eq=dashEquip(),target=eq.n-eq.rest;
  const dt=new Date(),th=dashTheme();
  const tyE=Object.entries(eq.ty).sort((a,b)=>b[1].n-a[1].n),coE=Object.entries(s.co).sort((a,b)=>b[1]-a[1]);
  return `<div class="ds-wrap${home?' ds-home':''}"><div class="ds ${th}" id="ds">
   <header class="ds-top"><div class="ds-ttl"><h2>일일 안전현황</h2><p>${h(S.site||'')}</p></div>
    <div class="ds-meta"><b>${dt.getMonth()+1}월 ${dt.getDate()}일 ${WD[dt.getDay()]}요일</b><span>${dashState(d,att)}</span></div>
    <div class="ds-tools"><button type="button" class="ds-ic" id="dsRe" title="새로 고침" aria-label="새로 고침">↻</button>
     <div class="ds-tg" role="group" aria-label="화면 밝기"><button type="button" data-th="dk" class="${th==='dk'?'on':''}" aria-label="어두운 화면">어둡게</button><button type="button" data-th="lt" class="${th==='lt'?'on':''}" aria-label="밝은 화면">밝게</button></div>
     <button type="button" class="ds-ic" id="dsFs" title="전체 화면" aria-label="전체 화면">⛶</button></div></header>
   ${home?dashMini(s,eq):''}
   <div class="ds-g">
    ${dsCard('ds-a','오늘 출역',`<p class="ds-big">${dsN(s.total)}<small>명</small></p>
     <div class="ds-pg ds-pg-hero"><div class="ds-pgt"><span>대장 일치 ${dsN(s.ours)}명</span><em></em><b>${dsPct(s.ours,s.total)}%</b></div><div class="ds-trk"><i style="width:${dsPct(s.ours,s.total)}%"></i></div></div>
     <div class="ds-pair"><div><span>외부인원</span><b>${dsN(s.ext)}<small>명</small></b></div><div><span>평균 출근</span><b>${s.avgIn}</b></div></div>`)}
    ${dsCard('ds-b','출근 시간대',dsCols(s.arr,DASH_CALC.ARR),`첫 출근 ${s.firstIn}`)}
    ${dsCard('ds-e',dsLink('eqcheck','장비 점검'),`<p class="ds-big">${eq.ok}<small>/ ${target}대</small></p>
     <div class="ds-trk ds-trk-hero"><i style="width:${dsPct(eq.ok,target)}%"></i></div>
     <div class="ds-rows">${dsRow('미점검',`${eq.no}대`,{view:'eqcheck',cls:eq.no?'al':''})}${dsRow('휴무',`${eq.rest}대`)}${dsRow('주간 사진 미제출',`${eq.nophoto}대`,{view:'eqcheck'})}</div>
     <div class="ds-ty">${tyE.slice(0,5).map(([k,v])=>dsRatio(k,v.ok,v.n-v.rest,'대',v.no)).join('')}${tyE.length>5?`<p class="ds-note">외 ${tyE.length-5}종</p>`:''}</div>`)}
    ${dsCard('ds-d',dsLink('workers','인원 구성'),dsProg(`고령 (만 ${c.elder}세 이상)`,s.elder,s.ours)+dsProg(`취약 (만 ${c.vuln}세 이상·유소견)`,s.vuln,s.ours,{view:'vuln'})+dsProg('유소견 (대장 비고)',s.find,s.ours)+dsProg('외국인',s.foreign,s.ours),`대장 일치 ${dsN(s.ours)}명 중`)}
    ${dsCard('ds-f','연령대',dsDonutCard(dashAgeParts(s.band),dsN(s.total)))}
    ${dsCard('ds-n','외국인 국적',s.foreign?dsDonutCard(dashNatParts(s.nat),dsN(s.foreign)):'<p class="ds-empty">오늘 외국인 출역 없음</p>')}
    ${dsCard('ds-o','협력사별 출역',`<div class="ds-two">${coE.slice(0,6).map(([n,v])=>dsProg(n,v,s.total)).join('')||'<p class="ds-empty">자료 없음</p>'}</div>`,`${s.cos}곳`)}
    ${dsCard('ds-s','안전·일정',dashSafety(t))}
   </div></div>${home?'<button type="button" class="ds-more" id="dsMore">안전현황 전체 보기</button>':''}</div>`}

/* 다시 그리기: 보고 있는 화면만 (홈에서 창이 떠 있으면 건드리지 않음) */
function dashRedraw(){if(cur==='dash')R.dash();else if(cur==='home'&&!NAV.modal)R.home()}
async function dashLoad(){try{DASH.data=await api('dash');DASH.err=''}catch(e){DASH.err=e.message||'오류'}dashRedraw()}
function dashSetTheme(th){DASH.theme=th;try{localStorage.setItem('dashTheme',th)}catch(e){}
  const el=$('#ds');if(el){el.classList.remove('dk','lt');el.classList.add(th)}
  $$('[data-th]').forEach(x=>x.classList.toggle('on',x.dataset.th===th))}
function dashBind(){
  const v=V$();
  $$('[data-th]',v).forEach(b=>b.onclick=()=>dashSetTheme(b.dataset.th));
  $$('.ds-wrap [data-go]',v).forEach(a=>a.onclick=e=>{e.preventDefault();go(a.dataset.go)});
  $('#dsFs').onclick=()=>{const el=$('#ds');if(document.fullscreenElement)document.exitFullscreen();else if(el.requestFullscreen)el.requestFullscreen().catch(()=>{})};
  $('#dsRe').onclick=()=>{toast('새로 불러옵니다');dashLoad()};
  if($('#dsMore'))$('#dsMore').onclick=()=>go('dash');
  if(!DASH.data&&!DASH.err)dashLoad();
  /* 5분마다 새로 받기: 다른 화면으로 가면 멈춤, 숨긴 탭에서는 건너뜀 */
  clearInterval(DASH.timer);
  DASH.timer=setInterval(()=>{if(!dashOn())return clearInterval(DASH.timer);if(!document.hidden)dashLoad()},DASH_POLL_MS);
}
/* 기기 밝기 설정을 따르는 중이면, 기기 설정이 바뀔 때 다시 그림 */
try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(!DASH.theme&&dashOn())dashRedraw()})}catch(e){}
R.dash=()=>{V$().innerHTML=dashBoard(false);dashBind()};
/* 홈 화면: 볼 권한이 있으면 안전현황 판을 맨 위에 */
{const f=R.home;R.home=(...a)=>{f(...a);if(!can('dash.view'))return;V$().insertAdjacentHTML('afterbegin',dashBoard(true));dashBind()}}
