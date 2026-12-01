// 현장ON — 일일 안전현황 (모니터 한 화면). 출입 기록은 서버가 J-ONE에서 가져옴(/api/dash), 대장과 맞추기·집계는 여기서.
'use strict';
/* 기준(설정 → 현장 기준 → 안전현황 기준): 고령 elder세 이상, 취약 vuln세 이상 또는 근로자 대장 비고에 kw 단어 */
const dashCfg=()=>({...DEF.dash,...(S.dash||{})});
const DASH={data:null,err:'',timer:0,busy:false,theme:(()=>{try{const t=localStorage.getItem('dashTheme');return t==='dk'||t==='lt'?t:''}catch(e){return ''}})()};
const DASH_POLL_MS=5*60e3;

/* 생년월일 → 'YYMMDD' (맞추기용) 과 만 나이. 8자리(19650101), 6자리(650101), 주민번호 앞자리 모두 받음 */
function dashBirth(v){const d=String(v||'').replace(/\D/g,'');if(d.length<6)return null;
  let y,md;if(d.length===8&&/^(19|20)/.test(d)){y=+d.slice(0,4);md=d.slice(4,8)}else{const yy=+d.slice(0,2),g=d.length>=7?d[6]:'';y=(g==='3'||g==='4'||g==='7'||g==='8')?2000+yy:(g?1900+yy:(yy>+String(new Date().getFullYear()).slice(2)?1900+yy:2000+yy));md=d.slice(2,6)}
  return {key:String(y).slice(2)+md,y,m:+md.slice(0,2),dd:+md.slice(2,4)}}
function dashAge(b,ref=new Date()){if(!b)return null;let a=ref.getFullYear()-b.y;if(ref.getMonth()+1<b.m||(ref.getMonth()+1===b.m&&ref.getDate()<b.dd))a--;return a>=14&&a<100?a:null}
const dashYes=v=>{const s=String(v??'').trim();return !!s&&!/^(x|n|no|아니오|아니요|없음|해당없음|-|0|내국인)$/i.test(s)};
const dashForeign=w=>{const n=String(w.nation||'').trim();if(n)return !/^(한국|대한민국|korea|kor|내국인)$/i.test(n);return dashYes(w.foreign)};
const dashKw=()=>dashCfg().kw.split(',').map(x=>x.trim()).filter(Boolean);
const dashFinding=w=>{const t=String(w.note||'').toLowerCase();return dashKw().some(k=>t.includes(k.toLowerCase()))};

/* 오늘 출입 기록 → 사람별(중복 제거) + 대장 맞추기 */
function dashPeople(rows){
  const byKey=new Map(),byName=new Map();
  for(const w of W){const b=dashBirth(w.birth),nm=norm(w.name);if(b)byKey.set(nm+'|'+b.key,w);(byName.get(nm)||byName.set(nm,[]).get(nm)).push(w)}
  const seen=new Map();
  for(const r of rows||[]){const b=dashBirth(r.b),nm=norm(r.n),k=nm+'|'+(b?b.key:r.co);const p=seen.get(k);if(p){if(r.t&&(!p.t||r.t<p.t))p.t=r.t;continue}
    let w=b&&byKey.get(nm+'|'+b.key);if(!w&&!b){const c=byName.get(nm)||[];if(c.length===1)w=c[0]}
    const wb=w&&dashBirth(w.birth);seen.set(k,{n:r.n,co:r.co||(w&&w.company)||'',t:r.t,w,age:dashAge(wb||b)})}
  return [...seen.values()]}

function dashStats(rows){
  const c=dashCfg(),ps=dashPeople(rows),ours=ps.filter(p=>p.w),ext=ps.length-ours.length;
  const elder=ours.filter(p=>p.age!=null&&p.age>=c.elder).length,find=ours.filter(p=>dashFinding(p.w)).length;
  const vuln=ours.filter(p=>(p.age!=null&&p.age>=c.vuln)||dashFinding(p.w)).length;
  const fr=ours.filter(p=>dashForeign(p.w)),nat={};fr.forEach(p=>{const n=String(p.w.nation||'').trim()||'국적 미입력';nat[n]=(nat[n]||0)+1});
  const band=[0,0,0,0,0];ps.forEach(p=>{if(p.age==null)band[4]++;else band[p.age<40?0:p.age<50?1:p.age<60?2:3]++});
  const co={};ps.forEach(p=>{const k=p.co||'(업체 없음)';co[k]=(co[k]||0)+1});
  const ts=ps.map(p=>String(p.t||'').match(/(\d{1,2}):(\d{2})/)).filter(Boolean).map(m=>+m[1]*60+ +m[2]);
  const hm=m=>`${pad(Math.floor(m/60))}:${pad(Math.round(m%60))}`;
  /* 출근 시간대: ~6:00, 6:00, 6:30 … 8:30, 9:00~ (30분 칸) */
  const arr=Array(8).fill(0);ts.forEach(m=>{arr[m<360?0:m>=540?7:1+Math.floor((m-360)/30)]++});
  return {total:ps.length,ours:ours.length,ext,elder,vuln,find,foreign:fr.length,nat,band,co,cos:Object.keys(co).length,arr,
    avgIn:ts.length?hm(ts.reduce((a,b)=>a+b,0)/ts.length):'-',firstIn:ts.length?hm(Math.min(...ts)):'-'}}

/* 장비: 반입 중(제외 장비 빼고), 오늘 점검(관리자 점검 → 없으면 운전원 점검), 이번 주 월~토, 주간 사진 */
function dashEquip(){
  const t=today(),mon=weekMon(t),days=weekDays(mon);
  const mark=(id,ds)=>eqDayMark(id,ds,'mgr')||eqDayMark(id,ds,'drv');
  const list=eqTargets().map(e=>{const m=mark(e.id,t);
    return {e,m,st:!m?'no':m==='R'?'rest':m==='X'?'bad':m==='P'?'part':'ok',week:days.map(ds=>ds>t?'f':mark(e.id,ds)),
      photo:!!(eqWeekPhoto(e.id,mon,'mgr')||eqWeekPhoto(e.id,mon,'drv'))}});
  const ord={no:0,bad:1,part:2,ok:3,rest:4};list.sort((a,b)=>ord[a.st]-ord[b.st]||String(a.e.type||'').localeCompare(String(b.e.type||'')));
  const ty={};list.forEach(x=>{const k=String(x.e.type||'기타').trim()||'기타';const o=ty[k]||(ty[k]={n:0,ok:0,rest:0,no:0});o.n++;if(x.st==='rest')o.rest++;else if(x.st==='no')o.no++;else o.ok++});
  return {list,ty,n:list.length,ok:list.filter(x=>['ok','part','bad'].includes(x.st)).length,no:list.filter(x=>x.st==='no').length,
    rest:list.filter(x=>x.st==='rest').length,bad:list.filter(x=>x.st==='bad').length,nophoto:list.filter(x=>!x.photo).length}}

/* 그리기 도우미 — 색 규칙: 키컬러 하나(--k)를 카드색과 섞은 단계로만, 경고는 --al 하나, 나머지는 무채색 (CSS .ds 변수) */
const dsN=v=>Number(v||0).toLocaleString('ko-KR');
const dsPct=(v,t)=>t?Math.round(v/t*100):0;
/* 테마: ''(기기 설정 따름) · 'dk' · 'lt' */
const dsThemeNow=()=>DASH.theme==='dk'||DASH.theme==='lt'?DASH.theme:(matchMedia('(prefers-color-scheme: dark)').matches?'dk':'lt');
/* 누르면 관련 화면으로 가는 글자 (권한 없으면 그냥 글자) */
const dsLink=(view,html,cls='')=>VIEW_OK[view]&&VIEW_OK[view]()?`<a href="#" class="ds-ln ${cls}" data-go="${view}">${html}<i aria-hidden="true">›</i></a>`:`<span class="${cls}">${html}</span>`;
/* 진행 줄: 이름 · 값 · % + 막대 (모든 가로 막대 같은 두께·모서리) */
const dsProg=(label,v,t,{view,warn}={})=>`<div class="ds-pg"><div class="ds-pgt">${view?dsLink(view,h(label)):`<span>${h(label)}</span>`}<em>${dsN(v)}명</em><b>${dsPct(v,t)}%</b></div><div class="ds-trk"><i style="width:${Math.min(100,dsPct(v,t))}%"${warn?' class="al"':''}></i></div></div>`;
/* 세로 막대: 칸마다 막대와 이름이 한 열(같은 폭)이라 정렬이 어긋나지 않음. 가장 큰 칸만 키컬러 */
function dsCols(vals,labels){const mx=Math.max(1,...vals),top=vals.indexOf(Math.max(...vals));
  return `<div class="ds-cols" style="--n:${vals.length}">${vals.map((v,i)=>{const on=v&&i===top;
    return `<div class="ds-col${on?' on':''}"><div class="ds-colb"><span class="ds-colv">${on?dsN(v):''}</span><i style="height:${v?Math.max(2,v/mx*100):0}%"></i></div><span class="ds-coll">${h(labels[i])}</span></div>`}).join('')}</div>`}
/* 도넛: 조각 사이 틈 없이, 가운데 숫자·단위 가운데 정렬 */
function dsDonut(parts,mid,unit){const tot=parts.reduce((a,p)=>a+p.v,0);let off=0;
  const segs=tot?parts.filter(p=>p.v).map(p=>{const len=p.v/tot*100,s=`<circle r="18" cx="21" cy="21" fill="none" stroke="${p.c}" stroke-width="5.5" pathLength="100" stroke-dasharray="${len} ${100-len}" stroke-dashoffset="${-off}"/>`;off+=len;return s}).join(''):'';
  return `<div class="ds-do"><svg viewBox="0 0 42 42" aria-hidden="true"><circle r="18" cx="21" cy="21" fill="none" stroke="var(--trk)" stroke-width="5.5"/><g transform="rotate(-90 21 21)">${segs}</g></svg><div class="ds-dom"><b>${mid}</b><span>${unit}</span></div></div>`}
const dsLegend=parts=>{const tot=parts.reduce((a,p)=>a+p.v,0);return `<div class="ds-lg">${parts.map(p=>`<div class="ds-lr"><i style="background:${p.c}"></i><span>${h(p.l)}</span><em>${dsPct(p.v,tot)}%</em><b>${dsN(p.v)}</b></div>`).join('')}</div>`};
/* 키컬러 단계 (카드색과 섞음 → 투명 겹침 없이 단색) */
const DS_STEP=['var(--k)','var(--k62)','var(--k36)','var(--k18)','var(--trk)'];
const dsRow=(label,val,{view,cls}={})=>`<div class="ds-row">${view?dsLink(view,h(label)):`<span>${h(label)}</span>`}<b${cls?` class="${cls}"`:''}>${val}</b></div>`;
const dashTime=ms=>{if(!ms)return '';const d=new Date(ms);return `${pad(d.getHours())}:${pad(d.getMinutes())}`};

/* 폰 홈 화면 요약 */
function dashMini(s,eq,c){
  const k=(l,v,cls,sub)=>`<div class="ds-k"><span>${l}</span><b${cls?` class="${cls}"`:''}>${v}</b>${sub?`<small>${sub}</small>`:''}</div>`;
  return `<div class="ds-mini"><div class="ds-ks">${k('오늘 출역',`${dsN(s.total)}<small>명</small>`,'',`대장 일치 ${s.ours} · 외부 ${s.ext}`)}${k('고령',s.elder)}${k('취약',s.vuln)}</div>
   <div class="ds-ks">${k('장비 점검',`${eq.ok}<small>/${eq.n-eq.rest}대</small>`)}${k('미점검',`${eq.no}<small>대</small>`,eq.no?'al':'')}${k('외국인',s.foreign)}</div></div>`}

/* 안전현황 판 (home=true: 홈 화면 맨 위 · 폰에서는 요약만) */
function dashBoard(home){
  const t=today(),d=DASH.data,att=d&&d.date===t?d:null,s=dashStats(att?att.rows:[]),eq=dashEquip(),c=dashCfg();
  const st=d&&d.status,state=!d?(DASH.err?'출입 기록을 불러오지 못했습니다':'출입 기록 불러오는 중'):st&&!st.pc?'J-ONE 자동 전송 꺼짐':st&&!st.ok&&st.err&&st.tried>(att&&att.at||0)?`J-ONE 오류: ${h(st.err)}`:att&&att.at?`J-ONE ${dashTime(att.at)} 기준`:'오늘 출입 기록 없음';
  const dt=new Date(),ds=`${dt.getMonth()+1}월 ${dt.getDate()}일 ${WD[dt.getDay()]}요일`;
  const ag=[{l:'40세 미만',v:s.band[0]},{l:'40대',v:s.band[1]},{l:'50대',v:s.band[2]},{l:'60세 이상',v:s.band[3]},...(s.band[4]?[{l:'나이 모름',v:s.band[4]}]:[])].map((p,i)=>({...p,c:DS_STEP[i]}));
  const natE=Object.entries(s.nat).sort((a,b)=>(a[0]==='국적 미입력')-(b[0]==='국적 미입력')||b[1]-a[1]);
  const nat=natE.slice(0,4).map(([l,v],i)=>({l,v,c:l==='국적 미입력'?'var(--trk)':DS_STEP[i]}));if(natE.length>4)nat.push({l:'기타',v:natE.slice(4).reduce((a,x)=>a+x[1],0),c:'var(--k18)'});
  const coE=Object.entries(s.co).sort((a,b)=>b[1]-a[1]);
  const at=A.filter(a=>a.date===t&&!a.void&&!a.retestOf),atBad=at.filter(a=>isAlcBad(alcFinal(a))).length,vt=V.filter(v=>v.date===t&&!v.void).length;
  const sch=can('sched.view')&&typeof scDay==='function'?scDay(t):[],plan=sch.filter(x=>!scIsDuty(x)),duty=sch.length?scDutyName(t):'';
  const tyE=Object.entries(eq.ty).sort((a,b)=>b[1].n-a[1].n),target=eq.n-eq.rest;
  const ARR=['~6:00','6:00','6:30','7:00','7:30','8:00','8:30','9:00~'];
  const th=dsThemeNow();
  return `<div class="ds-wrap${home?' ds-home':''}"><div class="ds ${th}" id="ds">
   <header class="ds-top"><div class="ds-ttl"><h2>일일 안전현황</h2><p>${h(S.site||'')}</p></div>
    <div class="ds-meta"><b>${ds}</b><span>${state}</span></div>
    <div class="ds-tools"><button type="button" class="ds-ic" id="dsRe" title="새로 고침" aria-label="새로 고침">↻</button>
     <div class="ds-tg" role="group" aria-label="화면 밝기"><button type="button" data-th="dk" class="${th==='dk'?'on':''}" aria-label="어두운 화면">어둡게</button><button type="button" data-th="lt" class="${th==='lt'?'on':''}" aria-label="밝은 화면">밝게</button></div>
     <button type="button" class="ds-ic" id="dsFs" title="전체 화면" aria-label="전체 화면">⛶</button></div></header>
   ${home?dashMini(s,eq,c):''}
   <div class="ds-g">
    <section class="ds-c ds-a"><h3>오늘 출역</h3>
     <p class="ds-big">${dsN(s.total)}<small>명</small></p>
     <div class="ds-pg ds-pg-hero"><div class="ds-pgt"><span>대장 일치 ${dsN(s.ours)}명</span><em></em><b>${dsPct(s.ours,s.total)}%</b></div><div class="ds-trk"><i style="width:${dsPct(s.ours,s.total)}%"></i></div></div>
     <div class="ds-pair"><div><span>외부인원</span><b>${dsN(s.ext)}<small>명</small></b></div><div><span>평균 출근</span><b>${s.avgIn}</b></div></div></section>
    <section class="ds-c ds-b"><h3>출근 시간대<span>첫 출근 ${s.firstIn}</span></h3>${dsCols(s.arr,ARR)}</section>
    <section class="ds-c ds-e"><h3>${dsLink('eqcheck','장비 점검')}</h3>
     <p class="ds-big">${eq.ok}<small>/ ${target}대</small></p>
     <div class="ds-trk ds-trk-hero"><i style="width:${dsPct(eq.ok,target)}%"></i></div>
     <div class="ds-rows">${dsRow('미점검',`${eq.no}대`,{view:'eqcheck',cls:eq.no?'al':''})}${dsRow('휴무',`${eq.rest}대`)}${dsRow('주간 사진 미제출',`${eq.nophoto}대`,{view:'eqcheck'})}</div>
     <div class="ds-ty">${tyE.slice(0,5).map(([k,v])=>`<div class="ds-pg"><div class="ds-pgt"><span>${h(k)}</span><em></em><b${v.no?' class="al"':''}>${v.ok}<small> / ${v.n-v.rest}대</small></b></div><div class="ds-trk"><i style="width:${dsPct(v.ok,v.n-v.rest)}%"></i></div></div>`).join('')}${tyE.length>5?`<p class="ds-note">외 ${tyE.length-5}종</p>`:''}</div></section>
    <section class="ds-c ds-d"><h3>${dsLink('workers','인원 구성')}<span>대장 일치 ${dsN(s.ours)}명 중</span></h3>
     ${dsProg(`고령 (만 ${c.elder}세 이상)`,s.elder,s.ours)}${dsProg(`취약 (만 ${c.vuln}세 이상·유소견)`,s.vuln,s.ours,{view:'vuln'})}${dsProg('유소견 (대장 비고)',s.find,s.ours)}${dsProg('외국인',s.foreign,s.ours)}</section>
    <section class="ds-c ds-f"><h3>연령대</h3><div class="ds-dl">${dsDonut(ag,dsN(s.total),'명')}${dsLegend(ag)}</div></section>
    <section class="ds-c ds-n"><h3>외국인 국적</h3>${s.foreign?`<div class="ds-dl">${dsDonut(nat,dsN(s.foreign),'명')}${dsLegend(nat)}</div>`:'<p class="ds-empty">오늘 외국인 출역 없음</p>'}</section>
    <section class="ds-c ds-o"><h3>협력사별 출역<span>${s.cos}곳</span></h3><div class="ds-two">${coE.slice(0,6).map(([n,v])=>dsProg(n,v,s.total)).join('')||'<p class="ds-empty">자료 없음</p>'}</div></section>
    <section class="ds-c ds-s"><h3>안전·일정</h3><div class="ds-two ds-rows">
     ${dsRow('음주측정',at.length?(atBad?`적발 ${atBad}명`:`${at.length}명 이상 없음`):'측정 없음',{view:'alcohol',cls:atBad?'al':''})}
     ${dsRow('삼진아웃 (오늘)',vt?`${vt}건`:'없음',{view:'strike',cls:vt?'al':''})}
     ${dsRow('오늘 일정',plan.length?h(plan[0].title)+(plan.length>1?` 외 ${plan.length-1}건`:''):'없음',{view:'schedule'})}
     ${dsRow('오늘 당직',duty?h(duty):'—',{view:'schedule'})}</div></section>
   </div></div>${home?'<button type="button" class="ds-more" id="dsMore">안전현황 전체 보기</button>':''}</div>`}
function dashBind(){
  const v=V$();
  $$('[data-th]',v).forEach(b=>b.onclick=()=>{DASH.theme=b.dataset.th;try{localStorage.setItem('dashTheme',DASH.theme)}catch(e){}
    $('#ds').classList.remove('dk','lt');$('#ds').classList.add(DASH.theme);$$('[data-th]',v).forEach(x=>x.classList.toggle('on',x===b))});
  $$('.ds-wrap [data-go]',v).forEach(a=>a.onclick=e=>{e.preventDefault();go(a.dataset.go)});
  $('#dsFs').onclick=()=>{const el=$('#ds');if(document.fullscreenElement)document.exitFullscreen();else if(el.requestFullscreen)el.requestFullscreen().catch(()=>{})};
  $('#dsRe').onclick=()=>{toast('새로 불러옵니다');dashLoad()};
  if($('#dsMore'))$('#dsMore').onclick=()=>go('dash');
  if(!DASH.data&&!DASH.err)dashLoad();
  clearInterval(DASH.timer);DASH.timer=setInterval(()=>{const on=cur==='dash'||cur==='home';if(!on||document.hidden){if(!on)clearInterval(DASH.timer);return}dashLoad()},DASH_POLL_MS);
}
/* 기기 밝기 설정을 따르는 중이면, 기기 설정이 바뀔 때 다시 그림 */
try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(!DASH.theme&&(cur==='dash'||cur==='home'))(cur==='dash'?R.dash:R.home)()})}catch(e){}
R.dash=()=>{V$().innerHTML=dashBoard(false);dashBind()};
/* 홈 화면: 볼 권한이 있으면 안전현황 판을 맨 위에 (안전현황 타일은 빼고) */
{const f=R.home;R.home=(...a)=>{f(...a);if(!can('dash.view'))return;const v=V$();v.insertAdjacentHTML('afterbegin',dashBoard(true));dashBind()}}
async function dashLoad(){try{DASH.data=await api('dash');DASH.err=''}catch(e){DASH.err=e.message||'오류'}if(cur==='dash')R.dash();else if(cur==='home'&&!NAV.modal)R.home()}

/* 설정 → 데이터·백업 (운영자): 사무실 PC가 J-ONE 출입 기록을 보낼 때 쓰는 전송 키 (tools/jone-pc/설치.cmd 에 붙여 넣음) */
{const f=R.settings;R.settings=(...a)=>{f(...a);if(!SERVER||!isAdmin())return;
  V$().insertAdjacentHTML('beforeend',`<section class="st" data-st="data"><div class="card" id="joneCard"><b>J-ONE 자동 전송 (사무실 PC)</b>
   <div class="small muted" style="margin:4px 0 8px">사무실 모니터 PC가 06:00~18:30 30분마다(+08:20) J-ONE 출입시간을 읽어 안전현황으로 보냅니다. 키는 그 PC 설치 때 한 번 붙여 넣습니다.</div>
   <div id="joneSt" class="small">확인 중…</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn sm" id="joneNew">전송 키 새로 만들기</button><button type="button" class="btn sm ghost" id="joneOff">끄기</button></div></div></section>`);
  const tm=ms=>ms?new Date(ms).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'없음';
  const show=async()=>{try{const r=await api('jone/key');$('#joneSt').innerHTML=r.on?`켜짐 · 키 발급 ${tm(r.at)} · 마지막 전송 ${tm(r.last)}${r.err&&!r.ok?`<br><span style="color:var(--red)">마지막 오류: ${h(r.err)}</span>`:''}`:'꺼짐 — 키를 만들어 사무실 PC에 설치하세요';$('#joneOff').hidden=!r.on}catch(e){$('#joneSt').textContent=e.message}};
  $('#joneNew').onclick=async()=>{if(!confirm('새 키를 만들면 지금 쓰는 키는 바로 멈춥니다. 만들까요?'))return;try{const r=await api('jone/key',{});
    openModal('J-ONE 전송 키',`<p class="small">사무실 PC에서 <b>설치.cmd</b>를 실행하고 물어보면 아래 키를 붙여 넣으세요. <b>이 창을 닫으면 다시 볼 수 없습니다.</b></p>
     <input class="inp" id="joneKey" readonly value="${h(r.key)}" style="font-family:monospace;font-size:13px"><button type="button" class="btn" id="joneCopy" style="margin-top:10px;width:100%">복사</button>`);
    $('#joneCopy').onclick=()=>{const i=$('#joneKey');i.select();try{navigator.clipboard.writeText(i.value).then(()=>toast('복사했습니다'),()=>document.execCommand('copy'))}catch(e){document.execCommand('copy')}};show()}catch(e){toast(e.message)}};
  $('#joneOff').onclick=async()=>{if(!confirm('끄면 사무실 PC가 보내도 받지 않습니다. 끌까요?'))return;try{await api('jone/key',{off:true});toast('껐습니다');show()}catch(e){toast(e.message)}};
  show()}}
