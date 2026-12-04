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
  /* 관리감독자·운전원 따로: 휴무 뺀 대상 중 그 사람이 오늘 점검한 대수 */
  const by=tr=>cnt(x=>x.st!=='rest'&&!!eqDayMark(x.e.id,t,tr));
  /* 미제출 사람 수 (이번 주 월요일~오늘 기준, 누르면 명단) */
  const miss=tr=>{const p=dashMissPeople(tr);return {photo:p.filter(x=>x.items.some(i=>i.photo)).length,day:p.filter(x=>x.items.some(i=>i.days.length)).length}};
  return {ty,n:list.length,ok:cnt(x=>x.st!=='no'&&x.st!=='rest'),no:cnt(x=>x.st==='no'),rest:cnt(x=>x.st==='rest'),nophoto:cnt(x=>!x.photo),mgr:by('mgr'),drv:by('drv'),mgrMiss:miss('mgr'),drvMiss:miss('drv')}}

/* 미제출자 명단: 담당자(관리감독자/운전원 이름)마다 장비별로 주간 사진 미제출, 일일 점검표 빠진 요일 (휴무일 뺌).
   이름이 비어 있으면 장비 하나를 한 명으로. 이번 주 전부 휴무인 장비는 뺌 */
function dashMissPeople(tr){
  const t=today(),mon=weekMon(t),days=weekDays(mon).filter(d=>d<=t),by={};
  eqTargets().forEach(e=>{const mk=days.map(d=>eqDayMark(e.id,d,tr));if(days.length&&mk.every(m=>m==='R'))return;
    const miss=days.filter((d,i)=>!mk[i]),photo=!eqWeekPhoto(e.id,mon,tr);if(!photo&&!miss.length)return;
    const name=String((tr==='mgr'?e.manager:e.operator)||'').trim(),k=name||'#'+e.id;
    (by[k]||(by[k]={name,items:[]})).items.push({e,photo,days:miss.map(d=>WD6[weekDays(mon).indexOf(d)]),today:miss.includes(t)})});
  return Object.values(by).sort((a,b)=>(a.name||'힣').localeCompare(b.name||'힣','ko'))}
function dashMissOpen(tr){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  const p=dashMissPeople(tr),eqName=e=>h([e.type,e.no?`${e.no}호`:'',e.plate].filter(Boolean).join(' '));
  openModal(`${tr==='mgr'?'관리감독자':'운전원'} 점검 미제출 (이번 주)`,p.length?`<div class="dsm">${p.map(x=>`<div class="dsm-p"><b>${x.name?h(x.name):'담당자 없음'}</b>
    ${x.items.map(i=>`<div class="dsm-i"><span>${eqName(i.e)}</span><p>${[i.photo?'주간 사진 미제출':'',i.days.length?`일일 점검표 (${i.days.join(', ')} 미제출)`:''].filter(Boolean).join(', ')}</p></div>`).join('')}</div>`).join('')}</div>`
    :'<p class="muted">이번 주 미제출 없음</p>')}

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
  const rows=`${dsRow('음주측정',at.length?(bad?`적발 ${bad}명`:`${at.length}명 이상 없음`):'측정 없음',{view:'alcohol',cls:bad?'al':''})}
     ${dsRow('삼진아웃 (오늘)',vt?`${vt}건`:'없음',{view:'strike',cls:vt?'al':''})}
     ${dsRow('오늘 당직',duty?h(duty):'—',{view:'schedule'})}`;
  if(!can('sched.view')||typeof scDated!=='function')return `<div class="ds-rows">${rows}</div>`;
  return `<div class="ds-rows">${rows}</div>
     <div class="ds-sch"><div class="ds-schh">${dsLink('schedule','일정표')}<span>${Number(t.slice(5,7))}월</span></div>${dashMonth(t)}</div>`}

/* 이번 달 일정표: 주차(월요일 시작)마다 그 주를 닫는 일요일 글은 그 주 중점 테마(맨 위), 나머지 날은 번호 목록. 당직은 뺌 */
function dashMonth(t){
  const ym=t.slice(0,7),y=+ym.slice(0,4),m=+ym.slice(5,7),lead=(new Date(y,m-1,1).getDay()+6)%7,last=new Date(y,m,0).getDate();
  /* 마지막 주가 다음 달 일요일에 끝나면 그 일요일 테마도 가져옴 */
  const tail=(7-(lead+last)%7)%7,s1=new Date(y,m-1,last+tail),sunN=`${s1.getFullYear()}-${String(s1.getMonth()+1).padStart(2,'0')}-${String(s1.getDate()).padStart(2,'0')}`;
  const items=scDated().filter(x=>(x.date.slice(0,7)===ym||(tail&&x.date===sunN))&&!scIsDuty(x)).sort(scSort);
  const wk={};items.forEach(x=>{const d=x.date.slice(0,7)===ym?+x.date.slice(8,10):last+tail,w=Math.floor((lead+d-1)/7)+1,sun=new Date(x.date+'T00:00').getDay()===0;
    const o=wk[w]||(wk[w]={theme:[],days:{}});if(sun)o.theme.push(x.title);else(o.days[d]||(o.days[d]=[])).push(x.title)});
  const td=+t.slice(8,10),tw=Math.floor((lead+td-1)/7)+1;
  const ws=Object.keys(wk).map(Number).sort((a,b)=>a-b);
  if(!ws.length)return '<p class="ds-empty">이번 달 일정 없음</p>';
  return `<div class="ds-schl" id="dsSch">${ws.map(w=>{const o=wk[w];
    return `<div class="ds-wk${w<tw?' past':''}"${w===tw?' data-cur':''}><p class="ds-wkt"><b>${w}주차</b>${o.theme.length?` ${h(o.theme.join(' · '))}`:''}</p>
      ${Object.keys(o.days).map(Number).sort((a,b)=>a-b).map(d=>`<div class="ds-dy${d===td?' on':d<td?' past':''}"><span>${d}일</span><ol>${o.days[d].map(s=>`<li>${h(s)}</li>`).join('')}</ol></div>`).join('')}</div>`}).join('')}</div>`}

/* 안전현황 판 (home=true: 홈 화면 맨 위 · 폰에서는 요약만) */
/* 작업허가서: J-ONE 안전작업허가 요청·승인 중 오늘이 허가기간에 걸리는 건 (승인요청 먼저).
   자료 d.permits=[{st:'req'|'ok',sn 상태 이름,from,to('YYYY-MM-DD HH:MM'),co 업체,target 작업허가대상,place 작업장소,work 작업내용}], d.permitsAt 받은 시각(ms)
   — 사무실 PC가 보내기 전에는 없음. 표는 카드 높이만큼(5줄) 보이고 나머지는 안에서 내려 봄 */
function dashPermit(d,t){const L=d&&d.permits;
  if(!Array.isArray(L))return {body:'<p class="ds-empty">J-ONE 연동 준비 중</p>'};
  const day=v=>String(v||'').slice(0,10),hm=v=>String(v||'').slice(11,16),md=v=>day(v).slice(5).replace('-','.');
  const per=p=>{const a=p.from,b=p.to||p.from;return day(a)===day(b)?`${md(a)} ${hm(a)}${hm(b)?'~'+hm(b):''}`:`${md(a)}~${md(b)}`};
  const on=L.filter(p=>day(p.from)<=t&&t<=day(p.to||p.from)).sort((a,b)=>(a.st==='ok')-(b.st==='ok')||String(a.from).localeCompare(String(b.from)));
  const nq=on.filter(p=>p.st!=='ok').length,c=x=>`<td title="${h(x||'')}">${h(x||'')}</td>`;
  return {right:`승인요청 ${nq} · 승인완료 ${on.length-nq}${d.permitsAt?` · J-ONE ${new Date(d.permitsAt).toTimeString().slice(0,5)} 기준`:''}`,
    body:on.length?`<div class="ds-pt"><table><thead><tr><th>상태</th><th>작업허가대상</th><th>업체명</th><th>작업장소</th><th>작업내용</th><th>허가기간</th></tr></thead><tbody>${on.map(p=>`<tr><td><span class="ds-st${p.st==='ok'?'':' q'}"${p.sn?` title="${h(p.sn)}"`:''}>${p.st==='ok'?'승인완료':'승인요청'}</span></td>${c(p.target)}${c(p.co)}${c(p.place)}${c(p.work)}<td>${h(per(p))}</td><td class="m">${h([p.co,p.place,p.work].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table></div>`
      :'<p class="ds-empty">오늘 작업허가 없음</p>'}}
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
    ${dsCard('ds-e',dsLink('eqcheck','장비 점검'),`<div class="ds-eq"><div class="ds-eql"><p class="ds-big">${eq.ok}<small>/ ${target}대</small></p>
     <div class="ds-trk ds-trk-hero"><i style="width:${dsPct(eq.ok,target)}%"></i></div>
     <div class="ds-rows">${dsRow('미점검',`${eq.no}대`,{view:'eqcheck',cls:eq.no?'al':''})}${dsRow('휴무',`${eq.rest}대`)}${dsRow('주간 사진 미제출',`${eq.nophoto}대`,{view:'eqcheck'})}</div>
     ${dsDone('관리감독자 점검',eq.mgr,target,eq.mgrMiss,'mgr')}</div>
     <div class="ds-eqr"><div class="ds-ty">${tyE.slice(0,3).map(([k,v])=>dsRatio(k,v.ok,v.n-v.rest,'대',v.no)).join('')}${tyE.length>3?`<p class="ds-note">외 ${tyE.length-3}종</p>`:''}</div>
     ${dsDone('운전원 점검',eq.drv,target,eq.drvMiss,'drv')}</div></div>`)}
    ${dsCard('ds-s','안전·일정',dashSafety(t))}
    ${dsCard('ds-d',dsLink('workers','인원 구성'),dsProg(`고령 (만 ${c.elder}세 이상)`,s.elder,s.ours)+dsProg(`취약 (만 ${c.vuln}세 이상·유소견)`,s.vuln,s.ours,{view:'vuln'})+dsProg('유소견 (대장 비고)',s.find,s.ours)+dsProg('외국인',s.foreign,s.ours),`대장 일치 ${dsN(s.ours)}명 중`)}
    ${dsCard('ds-f','연령대',dsDonutCard(dashAgeParts(s.band),dsN(s.total)))}
    ${dsCard('ds-n','외국인 국적',s.foreign?dsDonutCard(dashNatParts(s.nat),dsN(s.foreign)):'<p class="ds-empty">오늘 외국인 출역 없음</p>')}
    ${dsCard('ds-o','협력사별 출역',`<div class="ds-two">${coE.slice(0,6).map(([n,v])=>dsProg(n,v,s.total)).join('')||'<p class="ds-empty">자료 없음</p>'}</div>`,`${s.cos}곳`)}
    ${(p=>dsCard('ds-p','작업허가서',p.body,p.right))(dashPermit(d,t))}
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
  $$('.ds-wrap [data-miss]',v).forEach(b=>b.onclick=()=>dashMissOpen(b.dataset.miss));
  /* 일정표는 이번 주가 맨 위에 보이게 (지난 주는 위로 올려 둠) */
  const sl=$('#dsSch'),cw=sl&&sl.querySelector('[data-cur]');if(cw)sl.scrollTop=cw.offsetTop-sl.offsetTop;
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
