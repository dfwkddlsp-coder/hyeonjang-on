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

/* 그리기 도우미 — 색은 청록·파랑·슬레이트 한 계열 + 경고 빨강 하나 (CSS 변수 --ds-*) */
const DS_PAL=['var(--ds-ac)','var(--ds-ac2)','var(--ds-s1)','var(--ds-s2)','var(--ds-s3)','var(--ds-s4)'];
const dsN=v=>Number(v||0).toLocaleString('ko-KR');
const dsPct=(v,t)=>t?Math.round(v/t*100):0;
function dsSmooth(p){if(p.length<2)return '';let d=`M${p[0][0]},${p[0][1]}`;
  for(let i=0;i<p.length-1;i++){const a=p[i-1]||p[i],b=p[i],c=p[i+1],e=p[i+2]||c;
    d+=` C${(b[0]+(c[0]-a[0])/6).toFixed(1)},${(b[1]+(c[1]-a[1])/6).toFixed(1)} ${(c[0]-(e[0]-b[0])/6).toFixed(1)},${(c[1]-(e[1]-b[1])/6).toFixed(1)} ${c[0]},${c[1]}`}
  return d}
/* 두꺼운 도넛 + 가운데 숫자 */
function dsDonut(parts,mid,sub){const tot=parts.reduce((a,p)=>a+p.v,0);let off=0;const gap=tot&&parts.filter(p=>p.v).length>1?1.2:0;
  const segs=tot?parts.filter(p=>p.v).map(p=>{const len=p.v/tot*100,s=`<circle r="15.9" cx="21" cy="21" fill="none" stroke="${p.c}" stroke-width="5.4" pathLength="100" stroke-dasharray="${Math.max(.1,len-gap)} ${100-len+gap}" stroke-dashoffset="${-off}"/>`;off+=len;return s}).join(''):'';
  return `<div class="ds-do"><svg viewBox="0 0 42 42"><g transform="rotate(-90 21 21)"><circle r="15.9" cx="21" cy="21" fill="none" stroke="var(--ds-track)" stroke-width="5.4"/>${segs}</g></svg>
   <div class="ds-dom"><b>${mid}</b>${sub?`<span>${sub}</span>`:''}</div></div>`}
/* 범례 줄: 점 · 이름 · % · 값 */
const dsLegend=(parts)=>{const tot=parts.reduce((a,p)=>a+p.v,0);return `<div class="ds-lg">${parts.map(p=>`<div class="ds-lr"><i style="background:${p.c}"></i><span>${h(p.l)}</span><em>${dsPct(p.v,tot)}%</em><b>${dsN(p.v)}</b></div>`).join('')}</div>`};
/* 진행 줄: 이름 · 값/전체 · % + 얇은 막대 */
const dsProg=(l,v,t,warn)=>`<div class="ds-pg"><div class="ds-pgt"><span>${h(l)}</span><em>${dsN(v)}명</em><b>${dsPct(v,t)}%</b></div><div class="ds-pgb"><i style="width:${Math.min(100,dsPct(v,t))}%${warn?';background:var(--ds-no)':''}"></i></div></div>`;
/* 세로 막대 (가장 큰 칸 강조) + 아래 칸 이름 */
function dsBars(vals,labels){const mx=Math.max(1,...vals),top=vals.indexOf(Math.max(...vals)),n=vals.length,W=300,H=110,bw=Math.min(18,W/n*.46);
  const grid=[0,1,2,3].map(i=>`<line x1="0" x2="${W}" y1="${10+i*30}" y2="${10+i*30}" class="ds-gl"/>`).join('');
  const bars=vals.map((v,i)=>{const x=(i+.5)*W/n-bw/2,hh=v?Math.max(3,v/mx*90):0,y=100-hh,hi=v&&i===top;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${hh.toFixed(1)}" rx="${(bw/3.2).toFixed(1)}" fill="${hi?'url(#dsHi)':'var(--ds-bar)'}"/>${hi?`<text x="${(x+bw/2).toFixed(1)}" y="${(y-4).toFixed(1)}" class="ds-bv">${dsN(v)}</text>`:''}`}).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="ds-bars"><defs><linearGradient id="dsHi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--ds-ac)"/><stop offset="1" stop-color="var(--ds-ac2)"/></linearGradient></defs>${grid}${bars}</svg>
   <div class="ds-xl" style="--n:${n}">${labels.map((l,i)=>`<span class="${vals[i]&&i===top?'on':''}">${h(l)}</span>`).join('')}</div>`}
/* 레이더 (협력사 상위 6곳) */
function dsRadar(items){const n=items.length,cx=60,cy=56,R=40,mx=Math.max(1,...items.map(x=>x[1]));
  const pt=(i,r)=>{const a=-Math.PI/2+i*2*Math.PI/n;return [cx+r*Math.cos(a),cy+r*Math.sin(a)]};
  const ring=k=>items.map((_,i)=>pt(i,R*k).map(v=>v.toFixed(1)).join(',')).join(' ');
  const poly=items.map((x,i)=>pt(i,R*Math.max(.08,x[1]/mx)).map(v=>v.toFixed(1)).join(',')).join(' ');
  const lab=items.map((x,i)=>{const [lx,ly]=pt(i,R+9),an=Math.abs(lx-cx)<4?'middle':lx>cx?'start':'end';return `<text x="${lx.toFixed(1)}" y="${(ly+2).toFixed(1)}" text-anchor="${an}" class="ds-rl">${h(String(x[0]).slice(0,6))}</text>`}).join('');
  return `<svg viewBox="0 0 120 112" class="ds-radar">${[1,.66,.33].map(k=>`<polygon points="${ring(k)}" class="ds-rg"/>`).join('')}
   ${items.map((_,i)=>{const [x,y]=pt(i,R);return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="ds-rg"/>`}).join('')}
   <polygon points="${poly}" class="ds-rp"/>${items.map((x,i)=>{const [px,py]=pt(i,R*Math.max(.08,x[1]/mx));return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="1.8" class="ds-rd"/>`}).join('')}${lab}</svg>`}
/* 최근 7일 출역 곡선 (오늘 점 강조) */
function dsTrend(hist,date){const days=[...Array(7)].map((_,i)=>addDays(date,i-6)),m=new Map((hist||[]).map(x=>[x.d,x.n])),v=days.map(d=>m.get(d)||0),mx=Math.max(1,...v);
  const p=v.map((n,i)=>[+(8+i*184/6).toFixed(1),+(52-n/mx*40).toFixed(1)]),d=dsSmooth(p);
  return `<svg viewBox="0 0 200 64" class="ds-trend"><defs><linearGradient id="dsAr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--ds-ac)" stop-opacity=".35"/><stop offset="1" stop-color="var(--ds-ac)" stop-opacity="0"/></linearGradient></defs>
   <path d="${d} L${p[6][0]},62 L${p[0][0]},62 Z" fill="url(#dsAr)"/><path d="${d}" fill="none" stroke="var(--ds-ac)" stroke-width="1.6"/>
   ${p.map((q,i)=>i>=4?`<line x1="${q[0]}" x2="${q[0]}" y1="${q[1]}" y2="62" class="ds-drop"/><circle cx="${q[0]}" cy="${q[1]}" r="${i===6?3:2.2}" class="ds-mk${i===6?' on':''}"/>`:'').join('')}</svg>
   <div class="ds-tx">${days.map((d,i)=>`<span class="${i===6?'on':''}">${i===6?'오늘':WD[new Date(d+'T00:00').getDay()]}</span>`).join('')}</div>`}
/* 링 게이지 (대장 일치율) */
const dsRing=(p)=>`<div class="ds-ring"><svg viewBox="0 0 42 42"><circle r="17" cx="21" cy="21" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="3"/><circle r="17" cx="21" cy="21" fill="none" stroke="var(--ds-ac)" stroke-width="3" stroke-linecap="round" pathLength="100" stroke-dasharray="${p} 100" transform="rotate(-90 21 21)"/></svg><b>${p}%</b></div>`;
const dsRow=(l,v,cls)=>`<div class="ds-row"><span>${h(l)}</span><b${cls?` class="${cls}"`:''}>${v}</b></div>`;
const dashTime=ms=>{if(!ms)return '';const d=new Date(ms);return `${pad(d.getHours())}:${pad(d.getMinutes())}`};

/* 폰 홈 화면 요약: 숫자 몇 개 + 미점검 장비 이름만 */
function dashMini(s,eq,c){const miss=eq.list.filter(x=>x.st==='no'||x.st==='bad'),MAX=6;
  const k=(l,v,cls,sub)=>`<div class="ds-k"><span>${l}</span><b${cls?` class="${cls}"`:''}>${v}</b>${sub?`<small>${sub}</small>`:''}</div>`;
  return `<div class="ds-mini"><div class="ds-ks">${k('오늘 출역',dsN(s.total),'',`우리 ${s.ours}, 외부 ${s.ext}`)}${k("고령",s.elder)}${k('취약',s.vuln)}${k('외국인',s.foreign)}</div>
   <div class="ds-ks">${k('장비 점검',`${eq.ok}<small>/${eq.n-eq.rest}</small>`,'ac')}${k('미점검',eq.no,eq.no?'no':'')}${k('사진 미제출',eq.nophoto)}</div>
   ${miss.length?`<div class="ds-miss">${miss.slice(0,MAX).map(x=>`<span>${h(x.e.type||'장비')}${x.e.no?' '+h(x.e.no):''}, ${h(x.e.operator||'운전원 미등록')}</span>`).join('')}${miss.length>MAX?`<span class="more">외 ${miss.length-MAX}대</span>`:''}</div>`:''}</div>`}

/* 안전현황 판 (home=true: 홈 화면 맨 위 · 폰에서는 요약만) */
function dashBoard(home){
  const t=today(),d=DASH.data,att=d&&d.date===t?d:null,s=dashStats(att?att.rows:[]),eq=dashEquip(),c=dashCfg();
  const st=d&&d.status,state=!d?(DASH.err?'출입 기록을 불러오지 못했습니다':'출입 기록 불러오는 중'):st&&!st.pc?'J-ONE 자동 전송이 꺼져 있습니다 (설정 → 데이터·백업)':st&&!st.ok&&st.err&&st.tried>(att&&att.at||0)?`J-ONE: ${h(st.err)}`:att&&att.at?`J-ONE 출입시간 ${dashTime(att.at)} 기준`:'오늘 출입 기록이 아직 없습니다';
  const dt=new Date(),ds=`${dt.getMonth()+1}월 ${dt.getDate()}일 ${WD[dt.getDay()]}요일`;
  const ag=[{l:'40세 미만',v:s.band[0],c:DS_PAL[3]},{l:'40대',v:s.band[1],c:DS_PAL[1]},{l:'50대',v:s.band[2],c:DS_PAL[0]},{l:'60세 이상',v:s.band[3],c:'var(--ds-s5)'},...(s.band[4]?[{l:'나이 모름',v:s.band[4],c:'var(--ds-track)'}]:[])];
  const natE=Object.entries(s.nat).sort((a,b)=>(a[0]==='국적 미입력')-(b[0]==='국적 미입력')||b[1]-a[1]);
  const nat=natE.slice(0,5).map(([l,v],i)=>({l,v,c:l==='국적 미입력'?'var(--ds-track)':DS_PAL[i]}));if(natE.length>5)nat.push({l:'기타',v:natE.slice(5).reduce((a,x)=>a+x[1],0),c:DS_PAL[5]});
  const coE=Object.entries(s.co).sort((a,b)=>b[1]-a[1]);
  const at=A.filter(a=>a.date===t&&!a.void&&!a.retestOf),atBad=at.filter(a=>isAlcBad(alcFinal(a))).length,vt=V.filter(v=>v.date===t&&!v.void).length;
  const sch=can('sched.view')&&typeof scDay==='function'?scDay(t):[],plan=sch.filter(x=>!scIsDuty(x)),duty=sch.length?scDutyName(t):'';
  const tyE=Object.entries(eq.ty).sort((a,b)=>b[1].n-a[1].n),tyTop=tyE.slice(0,8);
  if(tyE.length>8){const r=tyE.slice(8).reduce((o,[,v])=>({n:o.n+v.n,ok:o.ok+v.ok,rest:o.rest+v.rest,no:o.no+v.no}),{n:0,ok:0,rest:0,no:0});tyTop.push(['기타',r])}
  const miss=eq.list.filter(x=>x.st==='no'||x.st==='bad'),target=eq.n-eq.rest;
  const ARR=['~6:00','6:00','6:30','7:00','7:30','8:00','8:30','9:00~'];
  /* 장비: 종류별 두 막대 (점검 대상 = 슬레이트, 점검 완료 = 청록) */
  const eqChart=(()=>{const n=Math.max(1,tyTop.length),W=420,H=120,mx=Math.max(1,...tyTop.map(([,v])=>v.n-v.rest)),bw=Math.min(14,W/n*.22);
    const grid=[0,1,2,3].map(i=>`<line x1="0" x2="${W}" y1="${10+i*30}" y2="${10+i*30}" class="ds-gl"/>`).join('');
    const bars=tyTop.map(([,v],i)=>{const cx=(i+.5)*W/n,tg=v.n-v.rest,h1=tg?Math.max(3,tg/mx*90):0,h2=v.ok?Math.max(3,v.ok/mx*90):0;
      return `<rect x="${(cx-bw-1.5).toFixed(1)}" y="${(100-h1).toFixed(1)}" width="${bw.toFixed(1)}" height="${h1.toFixed(1)}" rx="${(bw/3.2).toFixed(1)}" fill="var(--ds-bar)"/>
       <rect x="${(cx+1.5).toFixed(1)}" y="${(100-h2).toFixed(1)}" width="${bw.toFixed(1)}" height="${h2.toFixed(1)}" rx="${(bw/3.2).toFixed(1)}" fill="url(#dsHi)"/>`}).join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="ds-bars ds-eqbars">${grid}${bars}</svg>
     <div class="ds-xl ds-eqx" style="--n:${n}">${tyTop.map(([k,v])=>`<span class="${v.no?'no':''}"><b>${h(k)}</b><em>${v.ok}/${v.n-v.rest}</em></span>`).join('')}</div>`})();
  return `<div class="ds-wrap${home?' ds-home':''}"><div class="ds ${h(DASH.theme)}" id="ds">
   <div class="ds-top"><div class="ds-ttl"><b>일일 안전현황</b><span>${h(S.site||'')}</span></div>
    <div class="ds-seg"><span class="on">${ds}</span><span>${state}</span></div>
    <div class="ds-r"><button type="button" class="ds-ic" id="dsRe" title="새로 고침" aria-label="새로 고침">↻</button>
     <button type="button" class="ds-ic${DASH.theme===''?' on':''}" data-th="" title="어두운 화면" aria-label="어두운 화면">☾</button><button type="button" class="ds-ic${DASH.theme==='mid'?' on':''}" data-th="mid" title="중간 화면" aria-label="중간 화면">◐</button><button type="button" class="ds-ic${DASH.theme==='lt'?' on':''}" data-th="lt" title="밝은 화면" aria-label="밝은 화면">☀</button>
     <button type="button" class="ds-ic" id="dsFs" title="전체 화면" aria-label="전체 화면">⛶</button></div></div>
   ${home?dashMini(s,eq,c):''}
   <div class="ds-g">
    <section class="ds-c ds-hero"><div class="ds-hh"><div><span>오늘 출역</span><b class="ds-big">${dsN(s.total)}<small>명</small></b></div>${dsRing(dsPct(s.ours,s.total))}</div>
     <div class="ds-split"><div><b>${dsN(s.ours)}</b><span>대장 일치</span></div><div><b>${dsN(s.ext)}</b><span>외부인원</span></div><div><b>${s.avgIn}</b><span>평균 출근</span></div></div>
     ${dsTrend(att?att.hist:d&&d.hist,t)}</section>
    <section class="ds-c ds-arr"><div class="ds-h"><b>출근 시간대</b><span>첫 출근 ${s.firstIn}</span><em>${dsN(s.total)}명</em></div>${dsBars(s.arr,ARR)}</section>
    <section class="ds-c ds-nat"><div class="ds-h"><b>외국인 국적별</b></div>${dsDonut(nat,dsN(s.foreign),'명')}${natE.length?dsLegend(nat):'<p class="ds-empty">외국인 출역 없음</p>'}</section>
    <section class="ds-c ds-mix"><div class="ds-h"><b>인원 구성</b><em>${dsN(s.ours)}명 중</em></div>
     ${dsProg(`고령 (만 ${c.elder}세 이상)`,s.elder,s.ours,true)}${dsProg(`취약 (만 ${c.vuln}세 이상, 유소견)`,s.vuln,s.ours)}${dsProg('유소견 (대장 비고)',s.find,s.ours)}${dsProg('외국인',s.foreign,s.ours)}</section>
    <section class="ds-c ds-age"><div class="ds-h"><b>연령대</b></div><div class="ds-ag">${dsDonut(ag,dsN(s.total),'명')}${dsLegend(ag)}</div></section>
    <section class="ds-c ds-coop"><div class="ds-h"><b>협력사별 출역</b><em>${s.cos}곳</em></div>${coE.length>=3?dsRadar(coE.slice(0,6)):`<div class="ds-lg">${coE.map(([n,v])=>`<div class="ds-lr"><i style="background:var(--ds-ac)"></i><span>${h(n)}</span><em></em><b>${v}</b></div>`).join('')||'<p class="ds-empty">자료 없음</p>'}</div>`}</section>
    <section class="ds-c ds-eq"><div class="ds-h"><b>장비 현황</b><span class="ds-key"><i class="k1"></i>점검 대상 <i class="k2"></i>오늘 점검</span><em>${eq.ok} / ${target}대 점검</em></div>
     <div class="ds-eqg"><div class="ds-eqc">${tyTop.length?eqChart:'<p class="ds-empty">반입 중인 장비가 없습니다</p>'}</div>
      <div class="ds-eql"><div class="ds-eqs"><div><b class="${eq.no?'no':''}">${eq.no}</b><span>미점검</span></div><div><b>${eq.rest}</b><span>휴무</span></div><div><b>${eq.nophoto}</b><span>주간 사진 미제출</span></div></div>
       <div class="ds-ml">${miss.slice(0,6).map(x=>`<div class="ds-mr"><i></i><span>${h(x.e.type||'장비')}${x.e.no?' '+h(x.e.no):''}</span><em>${h(x.e.operator||'운전원 미등록')}</em><small>${h(x.e.company||'')}</small></div>`).join('')||'<p class="ds-ok">오늘 점검 대상 장비를 모두 점검했습니다</p>'}${miss.length>6?`<p class="ds-more2">외 ${miss.length-6}대 미점검</p>`:''}</div></div></div></section>
    <section class="ds-c ds-safe"><div class="ds-h"><b>안전·일정</b></div>
     ${dsRow('음주측정',at.length?(atBad?`적발 ${atBad}명`:`${at.length}명 이상 없음`):'측정 없음',atBad?'no':'')}
     ${dsRow('삼진아웃 (오늘)',vt?`${vt}건`:'없음',vt?'no':'')}
     ${dsRow('오늘 일정',plan.length?h(plan[0].title)+(plan.length>1?` 외 ${plan.length-1}건`:''):'없음')}
     ${duty?dsRow('오늘 당직',h(duty)):''}</section>
   </div></div>${home?'<button type="button" class="ds-more" id="dsMore">안전현황 전체 보기</button>':''}</div>`}
function dashBind(){
  $$('[data-th]',V$()).forEach(b=>b.onclick=()=>{DASH.theme=b.dataset.th;try{localStorage.setItem('dashTheme',DASH.theme)}catch(e){}$('#ds').className='ds '+DASH.theme;$$('[data-th]',V$()).forEach(x=>x.classList.toggle('on',x===b))});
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
function dashFit(){for(const el of $$('.ds-eqx b,.ds-mr span,.ds-mr em,.ds-lr span,.ds-pgt span',V$())){el.style.fontSize='';const f0=parseFloat(getComputedStyle(el).fontSize);let f=f0;while(el.scrollWidth>el.clientWidth+1&&f>f0*.65){f-=f0*.05;el.style.fontSize=f+'px'}}}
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
