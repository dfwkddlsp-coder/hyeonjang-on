// 현장ON — 안전감시단 근무일지 출력 (watch.js의 규칙·상수 WL_*·wlCfg 등을 씀)
/* ---------- 출력: A4 한 장. 지적 표 높이 150mm를 건수로 나눔 (4건까지 37.5mm, 6건 25mm). 긴 글이 두 줄이 되어 줄이 높아져도 사진은 칸을 채움 ---------- */
function docWatch(r){
  const it=r.items||[],n=it.length,H=Math.min(38,150/Math.max(n,1)),CAP=5.4,LH=(H-CAP)/WL_LN,hi=new Set(r.high||[]);
  const highs=[...new Set([...wlList('high'),...hi])].map(x=>`<span class="chk">${hi.has(x)?`<b>■ ${h(x)}</b>`:'□ '+h(x)}</span>`).join('');
  const img=(s,tag,k)=>`<div class="img">${s?`<img src="${h(s)}">`:''}${tag?`<i${k?' class="k"':''}>${tag}</i>`:''}</div>`;
  const ln=a=>(a||[]).map(t=>`<div>· ${h(t)}</div>`).join('');
  const rows=it.map((x,i)=>{const no=wlNo(x,i),pl=[x.dong,x.spot].filter(Boolean).join(' ');
    if(x.act==='즉시 시정')return `<tr class="blk"><td><div class="cell">${img(x.bp,'조치 전')}<div class="txt">${ln(x.bl)}</div></div></td>
      <td class="kind"><span class="am">${no}</span><b>${h(x.kind||'')}</b><small>${h(x.t)}<br>${h(pl)}<br>${h(x.co||'')}</small></td>
      <td><div class="cell">${img(x.ap,'조치 후',1)}<div class="txt">${ln(x.al)}</div></div></td><td class="act fix">즉시 시정</td></tr>`;
    const L=(x.L||[]).slice(0,WL_LN);while(L.length<WL_LN)L.push({k:'',x:''});
    return `<tr class="blk"><td><div class="cell">${img(x.ph,no)}</div></td><td colspan="3" class="subw"><table class="sub"><colgroup><col style="width:18.9mm"><col style="width:68.5mm"><col></colgroup>
      <tr class="capr"><td colspan="3"><b>${no}</b> · ${h(x.t)} · ${h(pl)} · ${h(x.co||'')}</td></tr>
      ${L.map(l=>`<tr><td class="k">${h(l.k)}</td><td>${h(l.x)}</td><td class="a${l.x&&x.act==='작업 중지'?' stop':''}">${l.x?h(x.act):''}</td></tr>`).join('')}</table></td></tr>`}).join('');
  return `<div class="doc wl"><style>.doc.wl .T tr.blk>td{height:${H.toFixed(2)}mm}.doc.wl .sub tr td{height:${LH.toFixed(2)}mm}.doc.wl .sub tr.capr td{height:${CAP}mm}</style>
   <div class="head"><h1>안전감시단 근무일지</h1>
     <table class="appr fr"><tr><th>작성</th><th>확인</th></tr><tr><td>${r.sign?`<img src="${h(r.sign)}">`:''}<span>${h(r.name||'')}</span></td><td></td></tr></table></div>
   <table class="info fr"><colgroup><col style="width:22.2mm"><col style="width:38.7mm"><col style="width:22.2mm"><col style="width:32.9mm"><col style="width:22.2mm"><col></colgroup>
     <tr><th>현장명</th><td colspan="3">${h(S.site||'')}</td><th>일자</th><td class="c">${h((r.date||'').replace(/-/g,'.'))} (${wlDay(r.date)})</td></tr>
     <tr><th>성명</th><td>${h(r.name||'')}</td><th>근무시간</th><td class="c">${h(r.hours||'')}</td><th>날씨</th><td class="c">${h(r.weather||'')}</td></tr>
     <tr><th>고위험 작업</th><td colspan="5">${highs}</td></tr>
     <tr><th class="tall">주요 작업</th><td colspan="5">${nl(r.works||'')}</td></tr></table>
   <div class="sec">지적 및 조치</div>
   <table class="T fr"><colgroup><col style="width:63.4mm"><col style="width:18.9mm"><col style="width:68.5mm"><col></colgroup>
     <thead><tr><th>조치 전 사진 · 내용</th><th>항목</th><th>조치 후 사진 · 내용 / 지적 내용</th><th>조치</th></tr></thead>
     <tbody>${rows||'<tr><td colspan="4" class="c" style="height:12mm">지적 없음</td></tr>'}</tbody></table>
   <div class="sec">순찰 내용 및 특이사항</div>
   <table class="note fr"><tr><td>${nl(r.note||'')}</td></tr></table>
   <div class="foot"><span>현장ON · 안전감시단 근무일지</span><span>${r.done?'':'작성 중'}</span></div></div>`;
}
