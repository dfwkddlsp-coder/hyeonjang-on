// 현장ON — 일일 안전현황 계산 (화면·저장소를 모르는 순수 함수, tests/dash-calc.test.mjs 로 시험)
// 들어오는 것: J-ONE 출입 행 [{n 성명, b 생년월일, co 협력사, t 출근, o 퇴근}], 근로자 대장 W, 기준 cfg {elder, vuln, kw, staff},
//             J-ONE 작업허가 목록, 이번 달 일정
// 쓰는 공용 함수: norm, pad (core/util.js)
'use strict';
const DASH_CALC=(()=>{
  /* 생년월일 → {key:'YYMMDD', y, m, dd}. 8자리(19650101), 6자리(650101), 주민번호 앞 7자리(650101-1) 모두 받음 */
  function birth(v,now=new Date()){
    const d=String(v||'').replace(/\D/g,'');if(d.length<6)return null;
    let y,md;
    if(d.length===8&&/^(19|20)/.test(d)){y=+d.slice(0,4);md=d.slice(4,8)}
    else{const yy=+d.slice(0,2),g=d.length>=7?d[6]:'';md=d.slice(2,6);
      if('3478'.includes(g)&&g)y=2000+yy;else if(g)y=1900+yy;
      else y=yy>now.getFullYear()%100?1900+yy:2000+yy}
    const m=+md.slice(0,2),dd=+md.slice(2,4);if(m<1||m>12||dd<1||dd>31)return null;
    return {key:String(y).slice(2)+md,y,m,dd}}
  /* 만 나이 (14~99세가 아니면 잘못 적힌 것으로 보고 null) */
  function age(b,ref=new Date()){if(!b)return null;
    let a=ref.getFullYear()-b.y;const m=ref.getMonth()+1;if(m<b.m||(m===b.m&&ref.getDate()<b.dd))a--;
    return a>=14&&a<100?a:null}
  const NO=/^(x|n|no|아니오|아니요|없음|해당없음|-|0|내국인)$/i,KOR=/^(한국|대한민국|korea|kor|내국인)$/i;
  const yes=v=>{const s=String(v??'').trim();return !!s&&!NO.test(s)};
  /* 국적 칸이 있으면 그것으로, 없으면 '외국인' 칸으로 */
  const isForeign=w=>{const n=String(w.nation||'').trim();return n?!KOR.test(n):yes(w.foreign)};
  const kwList=cfg=>String(cfg.kw||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  const hasFinding=(w,kws)=>{const t=String(w.note||'').toLowerCase();return kws.some(k=>t.includes(k))};
  const toMin=t=>{const m=String(t||'').match(/(\d{1,2}):(\d{2})/);return m?+m[1]*60+ +m[2]:null};
  const hm=min=>{const r=Math.round(min);return `${pad(Math.floor(r/60))}:${pad(r%60)}`};

  /* 출입 행 → 사람별 한 명(같은 이름+생년월일은 한 번, 출근은 가장 이른 시각) + 대장 맞추기
     대장 맞추기: 이름+생년월일이 같으면 그 사람. 출입 행에 생년월일이 없으면 대장에 같은 이름이 한 명일 때만. */
  function people(rows,workers,now=new Date()){
    const byKey=new Map(),byName=new Map();
    for(const w of workers||[]){const b=birth(w.birth,now),nm=norm(w.name);if(b)byKey.set(nm+'|'+b.key,w);
      if(!byName.has(nm))byName.set(nm,[]);byName.get(nm).push(w)}
    const seen=new Map();
    for(const r of rows||[]){
      const b=birth(r.b,now),nm=norm(r.n),k=nm+'|'+(b?b.key:r.co);
      const p=seen.get(k);if(p){if(r.t&&(!p.t||r.t<p.t))p.t=r.t;continue}
      let w=b&&byKey.get(nm+'|'+b.key);
      if(!w&&!b){const c=byName.get(nm)||[];if(c.length===1)w=c[0]}
      seen.set(k,{n:r.n,co:r.co||(w&&w.company)||'',t:r.t,w:w||null,age:age((w&&birth(w.birth,now))||b,now)})}
    return [...seen.values()]}

  /* 집계 (ARR: 출근 시간대 칸 이름, arr 와 같은 순서) */
  const ARR=['~6:00','6:00','6:30','7:00','7:30','8:00','8:30','9:00~'];
  const arrBin=m=>m<360?0:m>=540?7:1+Math.floor((m-360)/30);
  const ageBand=a=>a==null?4:a<40?0:a<50?1:a<60?2:3;
  function stats(rows,workers,cfg,now=new Date()){
    const ps=people(rows,workers,now),ours=ps.filter(p=>p.w),kws=kwList(cfg);
    /* 관리자: 대장에 없고 이름이 사용자·운영자 계정(cfg.staff)과 같은 사람 */
    const stf=new Set((cfg.staff||[]).map(norm).filter(Boolean)),staff=ps.filter(p=>!p.w&&stf.has(norm(p.n))).length;
    const find=new Set(ours.filter(p=>hasFinding(p.w,kws)));
    const fr=ours.filter(p=>isForeign(p.w)),nat={},band=[0,0,0,0,0],co={},arr=Array(ARR.length).fill(0);
    fr.forEach(p=>{const n=String(p.w.nation||'').trim()||'국적 미입력';nat[n]=(nat[n]||0)+1});
    ps.forEach(p=>{band[ageBand(p.age)]++;const k=p.co||'(업체 없음)';co[k]=(co[k]||0)+1});
    const ts=ps.map(p=>toMin(p.t)).filter(m=>m!=null);ts.forEach(m=>arr[arrBin(m)]++);
    return {total:ps.length,ours:ours.length,staff,ext:ps.length-ours.length-staff,
      elder:ours.filter(p=>p.age!=null&&p.age>=cfg.elder).length,
      vuln:ours.filter(p=>(p.age!=null&&p.age>=cfg.vuln)||find.has(p)).length,
      find:find.size,foreign:fr.length,nat,band,co,cos:Object.keys(co).length,arr,
      avgIn:ts.length?hm(ts.reduce((a,b)=>a+b,0)/ts.length):'-',firstIn:ts.length?hm(Math.min(...ts)):'-'}}

  /* 작업허가: 오늘(t)이 허가기간에 걸리는 건만, 승인요청 먼저 → 시작 시각 순. nq = 승인요청 수
     p = {st 'req'|'ok', from, to 'YYYY-MM-DD HH:MM'} (to 없으면 from 하루) */
  const day=v=>String(v||'').slice(0,10),hmOf=v=>String(v||'').slice(11,16),md=v=>day(v).slice(5).replace('-','.');
  function permitsOn(list,t){
    const on=(list||[]).filter(p=>day(p.from)<=t&&t<=day(p.to||p.from))
      .sort((a,b)=>(a.st==='ok')-(b.st==='ok')||String(a.from).localeCompare(String(b.from)));
    return {on,nq:on.filter(p=>p.st!=='ok').length}}
  /* 허가기간 글: 하루면 '12.04 08:00~17:00', 여러 날이면 '12.04~12.06' */
  function permitPeriod(p){const a=p.from,b=p.to||p.from;
    return day(a)===day(b)?`${md(a)} ${hmOf(a)}${hmOf(b)?'~'+hmOf(b):''}`:`${md(a)}~${md(b)}`}
  /* 이번 달 일정을 주차(월요일 시작)로 묶음. items=[{date,title}] (당직 빼고 정렬된 것)
     일요일 글은 그 주 테마, 마지막 주가 다음 달 일요일에 끝나면 그 일요일 테마도 가져옴.
     → {weeks:[{w, theme:[글], days:[{d, items:[글]}]}], tw 오늘 주차, td 오늘 날짜} */
  function monthWeeks(t,items){
    const y=+t.slice(0,4),m=+t.slice(5,7),ym=t.slice(0,7),lead=(new Date(y,m-1,1).getDay()+6)%7,last=new Date(y,m,0).getDate();
    const tail=(7-(lead+last)%7)%7,s1=new Date(y,m-1,last+tail),sunN=`${s1.getFullYear()}-${pad(s1.getMonth()+1)}-${pad(s1.getDate())}`;
    const wkOf=d=>Math.floor((lead+d-1)/7)+1,wk={};
    (items||[]).forEach(x=>{const inM=x.date.slice(0,7)===ym;if(!inM&&!(tail&&x.date===sunN))return;
      const d=inM?+x.date.slice(8,10):last+tail,o=wk[wkOf(d)]||(wk[wkOf(d)]={theme:[],days:{}});
      if(new Date(x.date+'T00:00').getDay()===0)o.theme.push(x.title);else(o.days[d]||(o.days[d]=[])).push(x.title)});
    const td=+t.slice(8,10),num=(a,b)=>a-b;
    return {td,tw:wkOf(td),weeks:Object.keys(wk).map(Number).sort(num).map(w=>({w,theme:wk[w].theme,
      days:Object.keys(wk[w].days).map(Number).sort(num).map(d=>({d,items:wk[w].days[d]}))}))}}

  return {birth,age,yes,isForeign,people,stats,hm,ARR,permitsOn,permitPeriod,monthWeeks};
})();
