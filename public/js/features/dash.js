// 현장ON — 일일 안전현황 (모니터 한 화면). 출입 기록은 서버가 J-ONE에서 가져옴(/api/dash), 대장과 맞추기·집계는 여기서.
'use strict';
/* 기준(설정 → 현장 기준 → 안전현황 기준): 고령 elder세 이상, 취약 vuln세 이상 또는 근로자 대장 비고에 kw 단어 */
const dashCfg=()=>({...DEF.dash,...(S.dash||{})});
const DASH={data:null,err:'',timer:0,busy:false,theme:(()=>{try{return localStorage.getItem('dashTheme')||''}catch(e){return ''}})()};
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
  return {total:ps.length,ours:ours.length,ext,elder,vuln,find,foreign:fr.length,nat,band,co,cos:Object.keys(co).length,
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

/* 그리기 도우미 */
const DASH_COL=['#2dd4bf','#60a5fa','#fbbf24','#f87171','#a78bfa','#34d399','#fb923c','#94a3b8'];
function dashDonut(parts){const tot=parts.reduce((a,p)=>a+p.v,0);if(!tot)return '<div class="ds-empty">자료 없음</div>';let off=0;
  return `<svg viewBox="0 0 42 42" class="ds-donut">${parts.filter(p=>p.v).map(p=>{const len=p.v/tot*100,s=`<circle r="15.9" cx="21" cy="21" fill="none" stroke="${p.c}" stroke-width="6" pathLength="100" stroke-dasharray="${len} ${100-len}" stroke-dashoffset="${-off}"/>`;off+=len;return s}).join('')}</svg>
   <div class="ds-lg">${parts.map(p=>`<span style="--k:${p.c}">${h(p.l)} <b>${p.v}</b></span>`).join('')}</div>`}
function dashSpark(hist,date){const days=[...Array(7)].map((_,i)=>addDays(date,i-6)),m=new Map((hist||[]).map(x=>[x.d,x.n])),v=days.map(d=>m.get(d)||0),mx=Math.max(1,...v);
  const pts=v.map((n,i)=>`${i*100/6},${28-n/mx*24}`).join(' ');
  return `<svg viewBox="0 0 100 30" preserveAspectRatio="none" class="ds-spark"><polyline fill="none" stroke="var(--ds-ac)" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${pts}"/></svg>`}
const dashBar=(l,v,max,c)=>`<div class="ds-br"><span>${h(l)}</span><b>${v}</b></div><div class="ds-bar"><i style="width:${max?Math.min(100,v/max*100):0}%;background:${c}"></i></div>`;
const dashRow=(l,v,c)=>`<div class="ds-row"><span>${h(l)}</span><b${c?` style="color:${c}"`:''}>${v}</b></div>`;
const dashTime=ms=>{if(!ms)return '';const d=new Date(ms);return `${pad(d.getHours())}:${pad(d.getMinutes())}`};

/* 폰 홈 화면 요약: 숫자 몇 개 + 미점검 장비 이름만 */
function dashMini(s,eq,c){const miss=eq.list.filter(x=>x.st==='no'||x.st==='bad'),MAX=6;
  const k=(l,v,cl,sub)=>`<div class="ds-k"><span>${l}</span><b${cl?` style="color:${cl}"`:''}>${v}</b>${sub?`<small>${sub}</small>`:''}</div>`;
  return `<div class="ds-mini"><div class="ds-ks">${k('오늘 출역',s.total,'',`우리 ${s.ours} · 외부 ${s.ext}`)}${k(`고령 ${c.elder}+`,s.elder,'var(--ds-no)')}${k('취약',s.vuln,'var(--ds-wa)')}${k('외국인',s.foreign,'#a78bfa')}</div>
   <div class="ds-ks">${k('장비 점검',`${eq.ok}<small>/${eq.n-eq.rest}</small>`,'var(--ds-ok)')}${k('미점검',eq.no,eq.no?'var(--ds-no)':'')}${k('사진 미제출',eq.nophoto,eq.nophoto?'var(--ds-wa)':'')}</div>
   ${miss.length?`<div class="ds-miss">${miss.slice(0,MAX).map(x=>`<span>${h(x.e.type||'장비')}${x.e.no?' '+h(x.e.no):''} · ${h(x.e.operator||'운전원 미등록')}</span>`).join('')}${miss.length>MAX?`<span class="more">외 ${miss.length-MAX}대</span>`:''}</div>`:''}</div>`}
/* 안전현황 판 (home=true: 홈 화면 맨 위에 넣는 판 · 폰에서는 요약만) */
function dashBoard(home){
  const t=today(),d=DASH.data,att=d&&d.date===t?d:null,s=dashStats(att?att.rows:[]),eq=dashEquip(),c=dashCfg();
  const st=d&&d.status,joneTxt=!d?(DASH.err?'출입 기록을 불러오지 못했습니다':'출입 기록 불러오는 중…'):st&&!st.pc?'J-ONE 자동 전송이 꺼져 있습니다 (설정 → 데이터·백업)':st&&!st.ok&&st.err&&st.tried>(att&&att.at||0)?`J-ONE 가져오기 실패 (${h(st.err)})`:att&&att.at?`출입시간 기준 · ${dashTime(att.at)} 사무실 PC 전송`:'오늘 출입 기록이 아직 없습니다';
  const dt=new Date(),ds=`${dt.getFullYear()}.${pad(dt.getMonth()+1)}.${pad(dt.getDate())} (${WD[dt.getDay()]})`;
  const ag=[{l:'40세 미만',v:s.band[0],c:DASH_COL[1]},{l:'40대',v:s.band[1],c:DASH_COL[0]},{l:'50대',v:s.band[2],c:DASH_COL[2]},{l:'60세 이상',v:s.band[3],c:DASH_COL[3]},...(s.band[4]?[{l:'나이 모름',v:s.band[4],c:'var(--ds-mu)'}]:[])];
  const natE=Object.entries(s.nat).sort((a,b)=>(a[0]==='국적 미입력')-(b[0]==='국적 미입력')||b[1]-a[1]);
  const nat=natE.slice(0,5).map(([l,v],i)=>({l,v,c:l==='국적 미입력'?'var(--ds-mu)':DASH_COL[[4,0,1,2,6][i]]}));if(natE.length>5)nat.push({l:'기타',v:natE.slice(5).reduce((a,x)=>a+x[1],0),c:DASH_COL[7]});
  const coE=Object.entries(s.co).sort((a,b)=>b[1]-a[1]),coMax=coE.length?coE[0][1]:1;
  const at=A.filter(a=>a.date===t&&!a.void&&!a.retestOf),atBad=at.filter(a=>isAlcBad(alcFinal(a))).length,vt=V.filter(v=>v.date===t&&!v.void).length;
  const sch=can('sched.view')&&typeof scDay==='function'?scDay(t):[],plan=sch.filter(x=>!scIsDuty(x)),duty=sch.length?scDutyName(t):'';
  const tyE=Object.entries(eq.ty).sort((a,b)=>b[1].n-a[1].n);
  const MK={O:'var(--ds-ok)',P:'var(--ds-wa)',X:'var(--ds-no)',R:'var(--ds-mu)','':'var(--ds-no)',f:'var(--ds-ln)'};
  const ST={no:['● 미점검','var(--ds-no)'],bad:['× 불량','var(--ds-no)'],part:['△ 일부','var(--ds-wa)'],ok:['✓ 점검','var(--ds-ok)'],rest:['휴무','var(--ds-mu)']};
  const eqCols=eq.n>24?8:6;
  return `<div class="ds-wrap${home?' ds-home':''}"><div class="ds ${h(DASH.theme)}" id="ds">
   <div class="ds-top"><b>일일 안전현황</b><span class="ds-sub">${h(S.site||'')} · ${ds}</span>
    <div class="ds-r"><span class="ds-sub">${joneTxt}</span>
     <button type="button" class="ds-btn" id="dsRe" title="새로 고침">↻</button>
     <button type="button" class="ds-btn" data-th="">☾</button><button type="button" class="ds-btn" data-th="mid">◐</button><button type="button" class="ds-btn" data-th="lt">☀</button>
     <button type="button" class="ds-btn" id="dsFs" title="전체 화면">⛶</button></div></div>
   ${home?dashMini(s,eq,c,joneTxt):''}
   <div class="ds-g">
    <div class="ds-c ds-hero"><div class="ds-h">오늘 출역</div>
     <div class="ds-big">${s.total}<small>명</small></div>
     <div class="ds-split"><div>우리 인원 <b style="color:var(--ds-ac)">${s.ours}</b></div><div>외부인원 <b style="color:var(--ds-wa)">${s.ext}</b></div></div>
     ${dashSpark(att?att.hist:d&&d.hist,t)}<div class="ds-note">최근 7일 출역 · 외부인원 = 근로자 대장에 없는 사람 (분리발주 등)</div>
     ${dashRow('평균 출근',s.avgIn)}${dashRow('첫 출근',s.firstIn)}${dashRow('협력사',s.cos+'곳')}</div>
    <div class="ds-c"><div class="ds-h">연령대</div><div class="ds-dn">${dashDonut(ag)}</div></div>
    <div class="ds-c"><div class="ds-h">외국인 국적별<b>${s.foreign}명</b></div><div class="ds-dn">${dashDonut(nat)}</div></div>
    <div class="ds-c"><div class="ds-h">안전·일정</div>
     ${dashRow('음주측정',at.length?(atBad?`적발 ${atBad}명`:`${at.length}명 이상 없음`):'측정 없음',atBad?'var(--ds-no)':at.length?'var(--ds-ok)':'')}
     ${dashRow('삼진아웃 오늘',vt?`${vt}건`:'없음',vt?'var(--ds-wa)':'')}
     ${dashRow('오늘 일정',plan.length?h(plan[0].title)+(plan.length>1?` 외 ${plan.length-1}`:''):'없음')}
     ${duty?dashRow('오늘 당직',h(duty)):''}</div>
    <div class="ds-c ds-mix"><div class="ds-h">인원 구성<b>우리 인원 ${s.ours}명 중</b></div>
     ${dashBar(`고령 (만${c.elder}세 이상)`,s.elder,s.ours,'var(--ds-no)')}${dashBar(`취약 (만${c.vuln}세 이상·유소견)`,s.vuln,s.ours,'var(--ds-wa)')}
     ${dashBar('유소견 (비고)',s.find,s.ours,'#60a5fa')}${dashBar('외국인',s.foreign,s.ours,'#a78bfa')}</div>
    <div class="ds-c ds-eq"><div class="ds-h">장비 현황<b>반입 ${eq.n}대</b></div>
     <div class="ds-eqs"><div><b>${eq.n}</b><span>반입 중</span></div><div><b style="color:var(--ds-ok)">${eq.ok}</b><span>오늘 점검</span></div>
      <div><b style="color:var(--ds-no)">${eq.no}</b><span>오늘 미점검</span></div><div><b style="color:var(--ds-mu)">${eq.rest}</b><span>휴무</span></div>
      <div><b style="color:var(--ds-wa)">${eq.nophoto}</b><span>주간 사진 미제출</span></div></div>
     <div class="ds-cap">종류별 대수 <span>(점검/대수 · 빨간 테두리 = 미점검 있음)</span></div>
     <div class="ds-ty">${tyE.map(([k,v])=>`<div class="ds-tc${v.no?' bad':''}"><span>${h(k)}</span><b>${v.n}<small style="color:${v.no?'var(--ds-no)':'var(--ds-ok)'}">${v.ok}/${v.n-v.rest}</small></b></div>`).join('')}</div>
     <div class="ds-eg" style="--cols:${eqCols};--rows:${Math.max(4,Math.ceil(eq.n/eqCols))}">${eq.list.map(x=>`<div class="ds-et ds-${x.st}" style="--k:${ST[x.st][1]}">
       <div class="ds-l1"><b>${h(x.e.type||'장비')}${x.e.no?' '+h(x.e.no):''}</b></div>
       <div class="ds-l2">${h(x.e.operator||'운전원 미등록')} · ${h(x.e.company||'')}</div>
       <div class="ds-l3"><span style="color:var(--k)">${ST[x.st][0]}</span><span class="ds-pill${x.photo?'':' no'}">사진 ${x.photo?'○':'✕'}</span></div>
       <div class="ds-dots">${x.week.map(m=>`<i style="background:${MK[m]}"></i>`).join('')}</div></div>`).join('')||'<div class="ds-empty">반입 중인 장비가 없습니다</div>'}</div>
     <div class="ds-cap ds-leg"><span>미점검 먼저</span><span>막대 = 이번 주 월~토</span><span style="color:var(--ds-ok)">■ 점검</span><span style="color:var(--ds-no)">■ 빠짐·불량</span><span>■ 휴무·남은 날</span></div></div>
    <div class="ds-c ds-co"><div class="ds-h">협력사별 출역<b>${coE.length>8?'상위 8곳':coE.length+'곳'}</b></div>
     <div class="ds-cog">${coE.slice(0,8).map(([n,v])=>dashBar(n,v,coMax,'var(--ds-ac)')).join('')||'<div class="ds-empty">자료 없음</div>'}</div></div>
   </div></div>${home?'<button type="button" class="ds-more" id="dsMore">안전현황 전체 보기 ›</button>':''}</div>`}
function dashBind(){
  $$('[data-th]',V$()).forEach(b=>b.onclick=()=>{DASH.theme=b.dataset.th;try{localStorage.setItem('dashTheme',DASH.theme)}catch(e){}$('#ds').className='ds '+DASH.theme});
  $('#dsFs').onclick=()=>{const el=$('#ds');if(document.fullscreenElement)document.exitFullscreen();else if(el.requestFullscreen)el.requestFullscreen().catch(()=>{})};
  $('#dsRe').onclick=()=>{toast('새로 불러옵니다');dashLoad()};
  dashFit();if(!DASH.fitBound){DASH.fitBound=1;addEventListener('resize',()=>{if(cur==='dash'||cur==='home')dashFit()});document.addEventListener('fullscreenchange',()=>setTimeout(dashFit,100))}
  if($('#dsMore'))$('#dsMore').onclick=()=>go('dash');
  if(!DASH.data&&!DASH.err)dashLoad();
  clearInterval(DASH.timer);DASH.timer=setInterval(()=>{const on=cur==='dash'||cur==='home';if(!on||document.hidden){if(!on)clearInterval(DASH.timer);return}dashLoad()},DASH_POLL_MS);
}
R.dash=()=>{V$().innerHTML=dashBoard(false);dashBind()};
/* 홈 화면: 볼 권한이 있으면 안전현황 판을 맨 위에 (안전현황 타일은 빼고) */
{const f=R.home;R.home=(...a)=>{f(...a);if(!can('dash.view'))return;const v=V$();v.insertAdjacentHTML('afterbegin',dashBoard(true));dashBind()}}
/* 장비 카드·종류 칸: 줄바꿈 없이 들어가게 글자를 넘치는 만큼 줄임 (최소 65%, 그래도 넘치면 … ) */
function dashFit(){for(const el of $$('.ds-et>div,.ds-tc>span',V$())){el.style.fontSize='';const f0=parseFloat(getComputedStyle(el).fontSize);let f=f0;while(el.scrollWidth>el.clientWidth+1&&f>f0*.65){f-=f0*.05;el.style.fontSize=f+'px'}}}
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
