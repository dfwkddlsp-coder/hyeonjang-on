// 현장ON — 안전감시단 근무일지 출력 (watch.js의 규칙·상수 WL_*·wlCfg 등을 씀)
/* ---------- 출력: A4 한 장. 지적 표 높이 150mm를 건수로 나눔 (4건까지 37.5mm, 6건 25mm). 긴 글이 두 줄이 되어 줄이 높아져도 사진은 칸을 채움 ---------- */
function docWatch(r){
  const it=r.items||[],n=it.length,H=Math.min(38,150/Math.max(n,1)),CAP=5.4,LH=(H-CAP)/WL_LN,hi=new Set(wlHigh(r.high));
  const highs=[...new Set([...wlList('high'),...hi])].filter(x=>x!==WL_ETC).concat(WL_ETC).map(x=>{const t=x===WL_ETC&&hi.has(x)&&r.highEtc?`기타(${r.highEtc})`:x;return `<span class="chk">${hi.has(x)?`<b>■ ${h(t)}</b>`:'□ '+h(t)}</span>`}).join('');
  /* 왼쪽 항목 칸: 업체명 · 장소 · 시간 · 위험요인 항목 */
  const who=(x,pl,k)=>`<td class="kind"><small>${h(x.co||'')}<br>${h(pl)}<br>${h(x.t)}</small>${k?`<b>${h(k)}</b>`:''}</td>`;
  const logo=wlCfg().logo==='none'?'':`<img class="logo" src="${h(wlCfg().logo||new URL('wl-logo.jpg',location.href).href)}" alt="">`;
  const img=(s,tag,k)=>`<div class="img">${s?`<img src="${h(s)}">`:''}${tag?`<i${k?' class="k"':''}>${tag}</i>`:''}</div>`;
  const ln=a=>(a||[]).map(t=>`<div>· ${h(t)}</div>`).join('');
  const rows=it.map((x,i)=>{const no=wlNo(x,i),pl=[x.dong,x.spot].filter(Boolean).join(' ');
    if(x.act==='즉시 시정')return `<tr class="blk">${who(x,pl,x.kind)}<td><div class="cell">${img(x.bp,'조치 전')}<div class="txt">${ln(x.bl)}</div></div></td>
      <td><div class="cell">${img(x.ap,'조치 후',1)}<div class="txt">${ln(x.al)}</div></div></td><td class="act fix">즉시 시정</td></tr>`;
    const L=(x.L||[]).slice(0,WL_LN);while(L.length<WL_LN)L.push({k:'',x:''});
    return `<tr class="blk">${who(x,pl,'')}<td><div class="cell">${img(x.ph,no)}</div></td><td colspan="2" class="subw"><table class="sub"><colgroup><col style="width:16mm"><col style="width:45mm"><col></colgroup>
      <tr class="capr"><td colspan="3"><b>${no}</b> · 지적 내용</td></tr>
      ${L.map(l=>`<tr><td class="k">${h(l.k)}</td><td>${h(l.x)}</td><td class="a${l.x&&x.act==='작업 중지'?' stop':''}">${l.x?h(x.act):''}</td></tr>`).join('')}</table></td></tr>`}).join('');
  return `<div class="doc wl"><style>.doc.wl .T tr.blk>td{height:${H.toFixed(2)}mm}.doc.wl .sub tr td{height:${LH.toFixed(2)}mm}.doc.wl .sub tr.capr td{height:${CAP}mm}</style>
   <div class="head">${logo}<h1>안전감시단 근무일지</h1>
     <table class="appr fr"><tr><th>작성</th><th>확인</th></tr><tr><td>${r.sign?`<img src="${h(r.sign)}">`:''}<span>${h(r.name||'')}</span></td><td></td></tr></table></div>
   <table class="info fr"><colgroup><col style="width:22.2mm"><col style="width:38.7mm"><col style="width:22.2mm"><col style="width:32.9mm"><col style="width:22.2mm"><col></colgroup>
     <tr><th>현장명</th><td colspan="3">${h(S.site||'')}</td><th>일자</th><td class="c">${h((r.date||'').replace(/-/g,'.'))} (${wlDay(r.date)})</td></tr>
     <tr><th>성명</th><td>${h(r.name||'')}</td><th>근무시간</th><td class="c">${h(r.hours||'')}</td><th>날씨</th><td class="c">${h(r.weather||'')}</td></tr>
     <tr><th>고위험 작업</th><td colspan="5">${highs}</td></tr>
     <tr><th class="tall">주요 작업</th><td colspan="5">${nl(r.works||'')}</td></tr></table>
   <div class="sec">지적 및 조치</div>
   <table class="T fr"><colgroup><col style="width:24mm"><col style="width:61mm"><col style="width:61mm"><col></colgroup>
     <thead><tr><th>항목</th><th>조치 전 사진 · 내용</th><th>조치 후 사진 · 내용</th><th>조치</th></tr></thead>
     <tbody>${rows||'<tr><td colspan="4" class="c" style="height:12mm">지적 없음</td></tr>'}</tbody></table>
   <div class="sec">순찰 내용 및 특이사항</div>
   <table class="note fr"><tr><td>${nl(r.note||'')}</td></tr></table>
   ${r.done?'':'<div class="foot"><span></span><span>작성 중</span></div>'}</div>`;
}

/* 여러 장 출력: 달력에서 하루(한 번 누름) 또는 기간(시작일·끝날을 차례로)을 골라, 그 사이 일지를 날짜·이름 순으로 한꺼번에.
   list = 그 사람이 볼 수 있는 일지 (감시단은 본인 것만) */
function wlPrintDlg(list){
  const td=today();let a=td,b=td,mon=td.slice(0,7),pick=0,onlyDone=false;
  const byDay={};list.forEach(r=>{(byDay[r.date]=byDay[r.date]||[]).push(r)});
  const sel=()=>list.filter(r=>r.date>=a&&r.date<=b&&(!onlyDone||r.done)).sort((x,y)=>x.date.localeCompare(y.date)||String(x.name||'').localeCompare(String(y.name||''),'ko'));
  const shift=(ym,k)=>{const d=new Date(ym+'-01T00:00');d.setMonth(d.getMonth()+k);return ymd(d).slice(0,7)};
  openModal('일지 출력',`<div class="row" style="gap:8px"><button type="button" class="btn sm line" id="wpPrev" aria-label="이전 달">‹</button><b class="grow" id="wpMon" style="text-align:center"></b><button type="button" class="btn sm line" id="wpNext" aria-label="다음 달">›</button></div>
   <div class="wl-cal" id="wpCal"></div>
   <div class="small muted" style="margin-top:8px">하루는 한 번, 기간은 시작일과 끝날을 차례로 누르세요. 작은 숫자는 그날 일지 수입니다.</div>
   <div class="chips" style="margin-top:8px"><button type="button" class="chip" data-rg="d">오늘</button><button type="button" class="chip" data-rg="w">이번 주</button><button type="button" class="chip" data-rg="m">이번 달</button></div>
   <label class="row" style="gap:6px;margin-top:12px"><input type="checkbox" id="wpDone"> 마감된 일지만</label>
   <div class="card" id="wpSum" style="margin:12px 0 0"></div>
   <button class="btn" id="wpGo" style="width:100%;margin-top:12px"><i class="i i-print"></i> 출력</button>`,m=>{
    const draw=()=>{const [y,mm]=mon.split('-').map(Number),n=new Date(y,mm,0).getDate(),lead=(new Date(y,mm-1,1).getDay()+6)%7;
      $('#wpMon',m).textContent=`${y}년 ${mm}월`;
      let cells='월화수목금토일'.split('').map(d=>`<span class="h">${d}</span>`).join('')+'<span></span>'.repeat(lead);
      for(let d=1;d<=n;d++){const ds=`${mon}-${pad(d)}`,c=(byDay[ds]||[]).length;
        cells+=`<button type="button" data-d="${ds}" class="${ds>=a&&ds<=b?'on':''}${ds===td?' td':''}" ${ds>td?'disabled':''}>${d}${c?`<small>${c}</small>`:''}</button>`}
      $('#wpCal',m).innerHTML=cells;$('#wpNext',m).disabled=mon>=td.slice(0,7);
      $$('[data-d]',m).forEach(x=>x.onclick=()=>{const d=x.dataset.d;if(pick===0||d<a){a=b=d;pick=1}else{b=d;pick=0}draw()});
      const L=sel(),days=[...new Set(L.map(r=>r.date))];
      $('#wpSum',m).innerHTML=`<b>${a===b?a:a+' ~ '+b}</b> · ${L.length}장${L.length?`<div class="small muted" style="margin-top:4px">${days.map(d=>`${d.slice(5).replace('-','.')} ${L.filter(r=>r.date===d).map(r=>h(r.name||'')+(r.done?'':' (작성 중)')).join(', ')}`).join('<br>')}</div>`:'<div class="small muted" style="margin-top:4px">고른 날짜에 일지가 없습니다</div>'}`;
      $('#wpGo',m).disabled=!L.length};
    $('#wpPrev',m).onclick=()=>{mon=shift(mon,-1);draw()};
    $('#wpNext',m).onclick=()=>{mon=shift(mon,1);draw()};
    $$('[data-rg]',m).forEach(x=>x.onclick=()=>{const k=x.dataset.rg;b=td;a=k==='w'?weekMon(td):k==='m'?td.slice(0,8)+'01':td;mon=td.slice(0,7);pick=0;draw()});
    $('#wpDone',m).onchange=e=>{onlyDone=e.target.checked;draw()};
    $('#wpGo',m).onclick=()=>{const L=sel();if(L.length)printPages(L.map(docWatch))};
    draw()});
}
